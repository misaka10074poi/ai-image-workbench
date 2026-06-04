import Database from 'better-sqlite3';
import crypto from 'crypto';
import { getDatabase } from './database';

/**
 * Job 数据访问对象
 * 处理跑图任务的 CRUD 操作
 */
class JobsDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 创建新任务
     * @param job 任务数据（不含 id, createdAt）
     * @returns 创建的任务对象
     */
    createJob(job: Omit<Job, 'id' | 'createdAt'>): Job {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO jobs (id, prompt_id, prompt_snapshot, reference_image_ids, ratio, size, model, quality, status, attempt, max_retries, key_id, created_at, started_at, completed_at, duration_ms, error, result_image_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            job.promptId,
            job.promptSnapshot,
            JSON.stringify(job.referenceImageIds || []),
            job.ratio,
            job.size,
            job.model || 'gpt-image-2',
            job.quality || 'medium',
            job.status || 'queued',
            job.attempt || 0,
            job.maxRetries || 1,
            job.keyId,
            now,
            job.startedAt,
            job.completedAt,
            job.durationMs,
            job.error,
            job.resultImageId
        );
        
        return this.getJobById(id)!;
    }

    /**
     * 批量创建任务
     * @param jobs 任务数据数组
     * @returns 创建的任务对象数组
     */
    createJobsBatch(jobs: Omit<Job, 'id' | 'createdAt'>[]): Job[] {
        const createdJobs: Job[] = [];
        
        // 使用事务确保原子性
        const transaction = this.db.transaction((jobsData) => {
            for (const jobData of jobsData) {
                const job = this.createJob(jobData);
                createdJobs.push(job);
            }
        });
        
        transaction(jobs);
        
        return createdJobs;
    }

    /**
     * 获取任务列表（支持过滤）
     * @param filter 过滤条件
     * @returns 任务数组
     */
    getJobs(filter?: JobFilter): Job[] {
        let query = `SELECT * FROM jobs WHERE 1=1`;
        const params: any[] = [];
        
        if (filter) {
            if (filter.status && filter.status.length >0) {
                const statusPlaceholders = filter.status.map(() => '?').join(', ');
                query += ` AND status IN (${statusPlaceholders})`;
                params.push(...filter.status);
            }
            if (filter.promptId) {
                query += ` AND prompt_id = ?`;
                params.push(filter.promptId);
            }
            if (filter.referenceImageId) {
                query += ` AND reference_image_ids LIKE ?`;
                params.push(`%"${filter.referenceImageId}"%`);
            }
            if (filter.dateFrom) {
                query += ` AND created_at >= ?`;
                params.push(filter.dateFrom);
            }
            if (filter.dateTo) {
                query += ` AND created_at <= ?`;
                params.push(filter.dateTo);
            }
        }
        
        query += ` ORDER BY created_at DESC`;
        
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];
        
        return rows.map(row => this.mapRowToJob(row));
    }

    /**
     * 根据 ID 获取任务
     * @param id 任务 ID
     * @returns 任务对象或 undefined
     */
    getJobById(id: string): Job | undefined {
        const stmt = this.db.prepare(`SELECT * FROM jobs WHERE id = ?`);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToJob(row) : undefined;
    }

    /**
     * 更新任务
     * @param id 任务 ID
     * @param updates 要更新的字段
     */
    updateJob(id: string, updates: Partial<Job>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.promptId !== undefined) {
            setClauses.push('prompt_id = ?');
            params.push(updates.promptId);
        }
        if (updates.promptSnapshot !== undefined) {
            setClauses.push('prompt_snapshot = ?');
            params.push(updates.promptSnapshot);
        }
        if (updates.referenceImageIds !== undefined) {
            setClauses.push('reference_image_ids = ?');
            params.push(JSON.stringify(updates.referenceImageIds));
        }
        if (updates.ratio !== undefined) {
            setClauses.push('ratio = ?');
            params.push(updates.ratio);
        }
        if (updates.size !== undefined) {
            setClauses.push('size = ?');
            params.push(updates.size);
        }
        if (updates.model !== undefined) {
            setClauses.push('model = ?');
            params.push(updates.model);
        }
        if (updates.quality !== undefined) {
            setClauses.push('quality = ?');
            params.push(updates.quality);
        }
        if (updates.status !== undefined) {
            setClauses.push('status = ?');
            params.push(updates.status);
        }
        if (updates.attempt !== undefined) {
            setClauses.push('attempt = ?');
            params.push(updates.attempt);
        }
        if (updates.maxRetries !== undefined) {
            setClauses.push('max_retries = ?');
            params.push(updates.maxRetries);
        }
        if (updates.keyId !== undefined) {
            setClauses.push('key_id = ?');
            params.push(updates.keyId);
        }
        if (updates.startedAt !== undefined) {
            setClauses.push('started_at = ?');
            params.push(updates.startedAt);
        }
        if (updates.completedAt !== undefined) {
            setClauses.push('completed_at = ?');
            params.push(updates.completedAt);
        }
        if (updates.durationMs !== undefined) {
            setClauses.push('duration_ms = ?');
            params.push(updates.durationMs);
        }
        if (updates.error !== undefined) {
            setClauses.push('error = ?');
            params.push(updates.error);
        }
        if (updates.resultImageId !== undefined) {
            setClauses.push('result_image_id = ?');
            params.push(updates.resultImageId);
        }
        
        params.push(id);
        
        if (setClauses.length === 0) {
            return;
        }
        
        const stmt = this.db.prepare(`
            UPDATE jobs 
            SET ${setClauses.join(', ')}
            WHERE id = ?
        `);
        
        stmt.run(...params);
    }

    /**
     * 获取队列中等待执行的任务
     * @returns 队列中的任务数组
     */
    getQueuedJobs(): Job[] {
        const stmt = this.db.prepare(`
            SELECT * FROM jobs 
            WHERE status = 'queued'
            ORDER BY created_at ASC
        `);
        const rows = stmt.all() as any[];
        
        return rows.map(row => this.mapRowToJob(row));
    }

    /**
     * 获取正在运行的任务
     * @returns 运行中的任务数组
     */
    getRunningJobs(): Job[] {
        const stmt = this.db.prepare(`
            SELECT * FROM jobs 
            WHERE status IN ('running', 'retrying')
            ORDER BY started_at ASC
        `);
        const rows = stmt.all() as any[];
        
        return rows.map(row => this.mapRowToJob(row));
    }

    /**
     * 更新任务状态（便捷方法）
     * @param id 任务 ID
     * @param status 新状态
     * @param additionalUpdates 额外要更新的字段
     */
    updateJobStatus(id: string, status: JobStatus, additionalUpdates?: Partial<Job>): void {
        const updates: Partial<Job> = { ...additionalUpdates, status };
        
        // 根据状态自动设置时间戳
        const now = new Date().toISOString();
        if (status === 'running' &&!additionalUpdates?.startedAt) {
            updates.startedAt = now;
        }
        if ((status === 'succeeded' || status === 'failed' || status === 'canceled') &&!additionalUpdates?.completedAt) {
            updates.completedAt = now;
        }
        
        this.updateJob(id, updates);
    }

    /**
     * 将数据库行映射为 Job 对象
     * @param row 数据库行
     * @returns Job 对象
     */
    private mapRowToJob(row: any): Job {
        return {
            id: row.id,
            promptId: row.prompt_id,
            promptSnapshot: row.prompt_snapshot,
            referenceImageIds: JSON.parse(row.reference_image_ids || '[]'),
            ratio: row.ratio,
            size: row.size,
            model: row.model,
            quality: row.quality,
            status: row.status as JobStatus,
            attempt: row.attempt,
            maxRetries: row.max_retries,
            keyId: row.key_id,
            createdAt: row.created_at,
            startedAt: row.started_at,
            completedAt: row.completed_at,
            durationMs: row.duration_ms,
            error: row.error,
            resultImageId: row.result_image_id
        };
    }
}

export default JobsDAO;
