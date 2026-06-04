/**
 * 队列调度器（完整实现）
 * 核心功能：多 Key 并发、排队、暂停、取消、失败重试
 */
const { jobsDao } = require('../db/jobs-dao');
const { keysDao } = require('../db/keys-dao');
const { logsDao } = require('../db/logs-dao');
const { ApiClient } = require('./api-client');
const { mapRow } = require('../db/field-mapper');
const fs = require('fs');
const path = require('path');

function initQueueManager(db, appDataPath) {
    const jobs = jobsDao(db);
    const keys = keysDao(db);
    const logs = logsDao(db);

    function getApiConfig() {
        const settings = db.prepare('SELECT value FROM settings WHERE key = ?').get('apiServices');
        const services = settings ? JSON.parse(settings.value) : [];
        return services.find(service => service.enabled !== false) || services[0] || {
            apiBase: 'https://ai.t8star.cn',
            model: 'gpt-image-2',
            quality: 'medium',
            maxConcurrency: 10
        };
    }

    const state = {
        isPaused: true,
        activeJobs: new Map(), // keyId -> jobId
        keyStatus: new Map(), // keyId -> { busy: boolean, lastUsed: number }
        recoveredInterruptedJobs: false
    };

    /**
     * 启动队列（恢复中断的任务，重新开始调度）
     */
    function start() {
        state.isPaused = false;
        if (!state.recoveredInterruptedJobs) {
            // 仅在本进程第一次启动队列时恢复上次崩溃遗留的运行中任务
            const running = db.prepare("SELECT id FROM jobs WHERE status IN ('running', 'retrying')").all();
            for (const job of running) {
                db.prepare("UPDATE jobs SET status = 'interrupted', completed_at = ? WHERE id = ?")
                    .run(new Date().toISOString(), job.id);
                logs.addLog({ jobId: job.id, level: 'warn', source: 'queue', message: '任务重启恢复为 interrupted' });
            }
            state.recoveredInterruptedJobs = true;
        }
        logs.addLog({ level: 'info', source: 'queue', message: '队列调度器已启动' });
        schedule();
    }

    /**
     * 暂停队列（不影响正在运行的任务）
     */
    function pause() {
        state.isPaused = true;
        logs.addLog({ level: 'info', source: 'queue', message: '队列已暂停' });
    }

    /**
     * 核心调度循环
     * 必须先标记 running，再分配 Key（防止多 Key 抢同一任务）
     */
    function schedule() {
        if (state.isPaused) return;

        const apiConfig = getApiConfig();
        const enabledKeys = keys.getEnabledKeys().slice(0, Math.max(1, apiConfig.maxConcurrency || 10));
        let scheduled = 0;

        for (const key of enabledKeys) {
            if (state.keyStatus.get(key.id)?.busy) continue; // Key 忙

            const queuedJobs = jobs.getQueuedJobs();
            if (queuedJobs.length === 0) break;

            const job = queuedJobs[0];
            // 先标记 running，防止其他 Key 抢任务
            const now = new Date().toISOString();
            db.prepare('UPDATE jobs SET status = ?, key_id = ?, started_at = ?, attempt = attempt + 1 WHERE id = ?')
                .run('running', key.id, now, job.id);

            state.keyStatus.set(key.id, { busy: true, lastUsed: Date.now() });
            state.activeJobs.set(key.id, job.id);

            scheduled++;
            logs.addLog({ jobId: job.id, level: 'info', source: 'queue', message: `分配 Key ${key.name}，开始执行任务` });

            // 异步执行，不阻塞调度
            runJobAsync(job.id, key).catch(err => {
                console.error('runJobAsync error:', err);
            });
        }

        if (scheduled > 0) {
            logs.addLog({ level: 'info', source: 'queue', message: `本轮调度了 ${scheduled} 个任务` });
        }
    }

    /**
     * 异步执行单个任务
     */
    async function runJobAsync(jobId, key) {
        const job = jobs.getJobById(jobId);
        if (!job) { releaseKey(key.id); return; }

        try {
            logs.addLog({ jobId, level: 'info', source: 'api', message: `开始请求 API，模型：${job.model}，尺寸：${job.size}` });

            const prompt = job.promptSnapshot;
            const size = job.size;
            const model = job.model || 'gpt-image-2';
            const quality = job.quality || 'medium';
            const apiConfig = getApiConfig();
            const apiClient = new ApiClient(apiConfig.apiBase, model, quality);

            // 获取参考图路径（直接 DB 查询返回 snake_case，需 mapRow）
            let referenceImagePaths = [];
            if (job.referenceImageIds && job.referenceImageIds.length > 0) {
                for (const refId of job.referenceImageIds) {
                    const rawRef = db.prepare('SELECT id, name, file_path FROM "references" WHERE id = ? AND deleted_at IS NULL').get(refId);
                    if (!rawRef) {
                        throw new Error(`参考图不存在或已删除：${refId}`);
                    }
                    const ref = mapRow(rawRef);
                    if (!fs.existsSync(ref.filePath)) {
                        throw new Error(`参考图文件不存在：${ref.name || refId}`);
                    }
                    referenceImagePaths.push(ref.filePath);
                }
            }

            let result;
            if (referenceImagePaths.length > 0) {
                // 带参考图
                result = await apiClient.generateWithReferences({ prompt, referenceImagePaths, size, quality, apiKey: key.keyValue });
            } else {
                // 无参考图
                result = await apiClient.generateWithoutReferences({ prompt, size, quality, apiKey: key.keyValue });
            }

            await handleSuccess(job, key, result);
        } catch (error) {
            await handleFailure(job, key, error);
        } finally {
            releaseKey(key.id);
            // 继续调度
            schedule();
        }
    }

    /**
     * 处理成功结果
     */
    async function handleSuccess(job, key, result) {
        try {
            // 保存图片到本地
            const resultId = 'result-' + require('crypto').randomBytes(6).toString('hex');
            const ext = '.png';
            const resultPath = path.join(appDataPath, 'results', `${resultId}${ext}`);
            const thumbPath = path.join(appDataPath, 'thumbnails', `${resultId}.jpg`);

            fs.mkdirSync(path.dirname(resultPath), { recursive: true });
            fs.mkdirSync(path.dirname(thumbPath), { recursive: true });
            fs.writeFileSync(resultPath, result.imageBuffer);

            // 生成缩略图（使用 sharp 如果可用，否则跳过）
            try {
                const sharp = require('sharp');
                await sharp(result.imageBuffer).resize(400, 400, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(thumbPath);
            } catch (e) {
                // sharp 可能未安装，保留原图副本，避免阻断结果入库
                fs.writeFileSync(thumbPath, result.imageBuffer);
            }

            // 获取图片尺寸
            let width = 0, height = 0;
            try {
                const sharp = require('sharp');
                const metadata = await sharp(result.imageBuffer).metadata();
                width = metadata.width || 0;
                height = metadata.height || 0;
            } catch (e) {}

            // 保存结果记录
            const now = new Date().toISOString();
            const startTime = new Date(job.startedAt || now).getTime();
            const durationMs = Date.now() - startTime;

            // 获取参考图快照（直接 DB 查询返回 snake_case，需 mapRow）
            let referenceSnapshots = [];
            if (job.referenceImageIds && job.referenceImageIds.length > 0) {
                for (const refId of job.referenceImageIds) {
                    const rawRef = db.prepare('SELECT id, name, thumbnail_path FROM "references" WHERE id = ?').get(refId);
                    if (rawRef) {
                        const ref = mapRow(rawRef);
                        referenceSnapshots.push({ id: ref.id, name: ref.name, thumbnail: ref.thumbnailPath });
                    }
                }
            }

            db.prepare(`
                INSERT INTO results (id, file_path, thumbnail_path, prompt_id, job_id, prompt_snapshot, prompt_title_snapshot, reference_image_ids, reference_snapshots, tags, folder_id, ratio, width, height, model, quality, remote_url, created_at, duration_ms, attempt_count, favorite, note, source_type, quick_batch_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?)
            `).run(
                resultId, resultPath, thumbPath, job.promptId, job.id, job.promptSnapshot, job.promptTitleSnapshot || '',
                JSON.stringify(job.referenceImageIds), JSON.stringify(referenceSnapshots),
                JSON.stringify([]), null, job.ratio, width, height, job.model, job.quality,
                result.remoteUrl || null, now, durationMs, job.attempt, job.sourceType || 'library', job.quickBatchId || null
            );

            // 更新任务状态为成功
            db.prepare("UPDATE jobs SET status = 'succeeded', completed_at = ?, duration_ms = ?, result_image_id = ? WHERE id = ?")
                .run(now, durationMs, resultId, job.id);

            keys.updateKeyLastUsed(key.id);
            logs.addLog({ jobId: job.id, level: 'info', source: 'api', message: `任务成功完成，耗时 ${durationMs}ms，图片尺寸：${width}x${height}` });

        } catch (error) {
            logs.addLog({ jobId: job.id, level: 'error', source: 'system', message: `保存结果失败：${error.message}` });
            await handleFailure(job, key, error);
        }
    }

    /**
     * 处理失败
     */
    async function handleFailure(job, key, error) {
        const errorMsg = error.message || String(error);
        const now = new Date().toISOString();

        logs.addLog({ jobId: job.id, level: 'error', source: 'api', message: `任务失败：${errorMsg}` });
        keys.updateKeyLastUsed(key.id, errorMsg);

        if (job.attempt <= job.maxRetries) {
            // 重试：重新入队
            db.prepare("UPDATE jobs SET status = 'queued', error = ?, key_id = NULL WHERE id = ?")
                .run(errorMsg, job.id);
            logs.addLog({ jobId: job.id, level: 'warn', source: 'queue', message: `任务将重试（${job.attempt}/${job.maxRetries}）` });
        } else {
            // 最终失败
            db.prepare("UPDATE jobs SET status = 'failed', error = ?, completed_at = ? WHERE id = ?")
                .run(errorMsg, now, job.id);
            logs.addLog({ jobId: job.id, level: 'error', source: 'queue', message: `任务最终失败：${errorMsg}` });
        }
    }

    /**
     * 释放 Key
     */
    function releaseKey(keyId) {
        state.keyStatus.set(keyId, { busy: false, lastUsed: Date.now() });
        state.activeJobs.delete(keyId);
    }

    /**
     * 取消未开始任务（只能取消 queued 状态）
     */
    function cancelQueuedJobs(jobIds) {
        let count = 0;
        for (const id of jobIds) {
            const job = jobs.getJobById(id);
            if (job && job.status === 'queued') {
                db.prepare("UPDATE jobs SET status = 'canceled' WHERE id = ?").run(id);
                count++;
            }
        }
        logs.addLog({ level: 'info', source: 'queue', message: `取消了 ${count} 个未开始任务` });
        return count;
    }

    /**
     * 重试失败任务
     */
    function retryFailedJobs(jobIds) {
        let count = 0;
        for (const id of jobIds) {
            const job = jobs.getJobById(id);
            if (job && job.status === 'failed') {
                db.prepare("UPDATE jobs SET status = 'queued', error = NULL, attempt = 0 WHERE id = ?").run(id);
                count++;
            }
        }
        logs.addLog({ level: 'info', source: 'queue', message: `重新入队 ${count} 个失败任务` });
        if (count > 0) schedule();
        return count;
    }

    /**
     * 获取队列状态
     */
    function getStatus() {
        const queued = db.prepare("SELECT COUNT(*) as cnt FROM jobs WHERE status = 'queued'").get().cnt;
        const running = db.prepare("SELECT COUNT(*) as cnt FROM jobs WHERE status = 'running'").get().cnt;
        const failed = db.prepare("SELECT COUNT(*) as cnt FROM jobs WHERE status = 'failed'").get().cnt;
        return {
            isPaused: state.isPaused,
            queued,
            running,
            failed,
            activeJobs: Array.from(state.activeJobs.entries())
        };
    }

    return {
        start,
        pause,
        schedule,
        cancelQueuedJobs,
        retryFailedJobs,
        getStatus
    };
}

module.exports = { initQueueManager };
