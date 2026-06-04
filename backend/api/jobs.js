const express = require('express');
const { jobsDao } = require('../db/jobs-dao');

module.exports = function(db, queueManager, appDataPath) {
    const router = express.Router();
    const jobs = jobsDao(db);
    const crypto = require('crypto');

    function getRunOptions({ ratio, quality, maxRetries }) {
        const settingsRow = db.prepare("SELECT value FROM settings WHERE key = 'defaultRatio'").get();
        const defaultRatio = settingsRow ? JSON.parse(settingsRow.value) : '16:9';
        const finalRatio = ratio || defaultRatio;
        const sizeMap = { '16:9': '3840x2160', '9:16': '2160x3840', '1:1': '2880x2880' };
        const size = sizeMap[finalRatio] || '3840x2160';
        const apiServicesRow = db.prepare("SELECT value FROM settings WHERE key = 'apiServices'").get();
        const apiServices = apiServicesRow ? JSON.parse(apiServicesRow.value) : [{ model: 'gpt-image-2', quality: 'medium' }];
        const apiConfig = apiServices[0] || { model: 'gpt-image-2', quality: 'medium' };
        const retryRow = db.prepare("SELECT value FROM settings WHERE key = 'defaultMaxRetries'").get();
        const defaultRetries = retryRow ? JSON.parse(retryRow.value) : 1;
        return {
            ratio: finalRatio,
            size,
            model: apiConfig.model || 'gpt-image-2',
            quality: quality || apiConfig.quality || 'medium',
            maxRetries: maxRetries ?? defaultRetries
        };
    }

    function validateReferences(referenceImageIds) {
        if (!Array.isArray(referenceImageIds)) return 'referenceImageIds 必须是数组';
        const maxRefsRow = db.prepare("SELECT value FROM settings WHERE key = 'maxReferenceImages'").get();
        const maxRefs = maxRefsRow ? JSON.parse(maxRefsRow.value) : 4;
        if (referenceImageIds.length > maxRefs) return `参考图最多 ${maxRefs} 张`;
        return null;
    }

    // 获取所有任务（支持过滤）
    router.get('/', (req, res) => {
        try {
            const { status, promptId, dateFrom, dateTo, includeArchived } = req.query;
            const filter = {};
            if (status) filter.status = status.split(',');
            if (promptId) filter.promptId = promptId;
            if (dateFrom) filter.dateFrom = dateFrom;
            if (dateTo) filter.dateTo = dateTo;
            filter.includeArchived = includeArchived === '1';
            const result = jobs.getJobs(filter);
            res.json({ success: true, data: result, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 获取队列状态
    router.get('/queue-status', (req, res) => {
        try {
            const status = queueManager.getStatus();
            res.json({ success: true, data: status, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 批量创建任务
    router.post('/batch-create', express.json(), (req, res) => {
        try {
            const { promptIds, referenceImageIds = [], ratio, quality, maxRetries, repeatCount = 1 } = req.body;
            if (!promptIds || !Array.isArray(promptIds) || promptIds.length === 0) {
                return res.status(400).json({ success: false, data: null, message: 'promptIds 不能为空' });
            }
            const referenceError = validateReferences(referenceImageIds);
            if (referenceError) return res.status(400).json({ success: false, data: null, message: referenceError });
            const repeats = Math.max(1, Math.min(100, parseInt(repeatCount, 10) || 1));
            const options = getRunOptions({ ratio, quality, maxRetries });

            const jobRequests = [];
            for (const promptId of promptIds) {
                // 读取提示词内容作为快照
                const promptRow = db.prepare('SELECT * FROM prompts WHERE id = ? AND deleted_at IS NULL').get(promptId);
                if (!promptRow) continue;
                for (let i = 0; i < repeats; i++) {
                    jobRequests.push({
                        promptId,
                        promptSnapshot: promptRow.content,
                        promptTitleSnapshot: promptRow.title,
                        referenceImageIds,
                        ...options,
                        sourceType: 'library'
                    });
                }
            }

            if (jobRequests.length === 0) {
                return res.status(400).json({ success: false, data: null, message: '没有有效的提示词' });
            }

            const result = jobs.createJobsBatch(jobRequests);
            res.json({ success: true, data: result, message: `已创建 ${result.length} 个任务` });

            // 触发队列调度
            setTimeout(() => queueManager.start(), 100);
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/quick-create', express.json(), (req, res) => {
        try {
            const { batchTitle, promptSnapshot, referenceImageIds = [], ratio, quality, maxRetries, repeatCount = 1 } = req.body;
            if (!String(promptSnapshot || '').trim()) {
                return res.status(400).json({ success: false, data: null, message: '提示词内容不能为空' });
            }
            const referenceError = validateReferences(referenceImageIds);
            if (referenceError) return res.status(400).json({ success: false, data: null, message: referenceError });
            const repeats = Math.max(1, Math.min(100, parseInt(repeatCount, 10) || 1));
            const options = getRunOptions({ ratio, quality, maxRetries });
            const normalizedPrompt = String(promptSnapshot).trim();
            const title = String(batchTitle || '').trim() || normalizedPrompt.replace(/\s+/g, ' ').slice(0, 32);
            const quickBatchId = 'quick-' + crypto.randomBytes(6).toString('hex');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO quick_batches (id, title, prompt_snapshot, reference_image_ids, ratio, size, quality, repeat_count, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(quickBatchId, title, normalizedPrompt, JSON.stringify(referenceImageIds), options.ratio, options.size, options.quality, repeats, now);
            const requests = Array.from({ length: repeats }, () => ({
                promptId: null,
                promptSnapshot: normalizedPrompt,
                promptTitleSnapshot: title,
                referenceImageIds,
                ...options,
                sourceType: 'quick',
                quickBatchId
            }));
            const data = jobs.createJobsBatch(requests);
            res.json({ success: true, data: { batchId: quickBatchId, title, jobs: data }, message: `已创建 ${data.length} 个快速任务` });
            setTimeout(() => queueManager.start(), 100);
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 获取单个任务
    router.get('/:id', (req, res) => {
        try {
            const result = jobs.getJobById(req.params.id);
            if (!result) return res.status(404).json({ success: false, data: null, message: '任务不存在' });
            res.json({ success: true, data: result, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 暂停队列
    router.post('/pause', (req, res) => {
        try {
            queueManager.pause();
            db.prepare("INSERT OR REPLACE INTO logs (id, job_id, level, source, message, created_at) VALUES (?, NULL, 'info', 'queue', '队列已暂停', ?)")
                .run('log-' + require('crypto').randomBytes(6).toString('hex'), new Date().toISOString());
            res.json({ success: true, data: null, message: '队列已暂停' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 继续队列
    router.post('/resume', (req, res) => {
        try {
            queueManager.start();
            res.json({ success: true, data: null, message: '队列已启动' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 取消未开始任务（只取消 queued 状态）
    router.post('/cancel', express.json(), (req, res) => {
        try {
            const { jobIds } = req.body;
            if (!jobIds || !Array.isArray(jobIds)) {
                return res.status(400).json({ success: false, data: null, message: 'jobIds 不能为空' });
            }
            const count = queueManager.cancelQueuedJobs(jobIds);
            res.json({ success: true, data: { canceled: count }, message: `已取消 ${count} 个任务` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 重试失败任务
    router.post('/retry', express.json(), (req, res) => {
        try {
            const { jobIds } = req.body;
            if (!jobIds || !Array.isArray(jobIds)) {
                return res.status(400).json({ success: false, data: null, message: 'jobIds 不能为空' });
            }
            const count = queueManager.retryFailedJobs(jobIds);
            res.json({ success: true, data: { retried: count }, message: `已重新入队 ${count} 个任务` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/archive-completed', express.json(), (req, res) => {
        try {
            const ids = Array.isArray(req.body?.jobIds) ? req.body.jobIds : undefined;
            const count = jobs.archiveCompletedJobs(ids);
            res.json({ success: true, data: { archived: count }, message: `已归档 ${count} 个任务记录` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
