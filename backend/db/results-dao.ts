import Database from 'better-sqlite3';
import crypto from 'crypto';
import { getDatabase } from './database';

/**
 * ResultImage 数据访问对象
 * 处理结果图库的 CRUD 操作
 */
class ResultsDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 创建新结果图
     * @param result 结果图数据（不含 id, createdAt）
     * @returns 创建的结果图对象
     */
    createResult(result: Omit<ResultImage, 'id' | 'createdAt'>): ResultImage {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO results (id, file_path, thumbnail_path, prompt_id, job_id, prompt_snapshot, reference_image_ids, reference_snapshots, tags, ratio, width, height, model, quality, remote_url, created_at, duration_ms, attempt_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            result.filePath,
            result.thumbnailPath,
            result.promptId,
            result.jobId,
            result.promptSnapshot,
            JSON.stringify(result.referenceImageIds || []),
            JSON.stringify(result.referenceSnapshots || []),
            JSON.stringify(result.tags || []),
            result.ratio,
            result.width,
            result.height,
            result.model,
            result.quality,
            result.remoteUrl,
            now,
            result.durationMs,
            result.attemptCount || 1
        );
        
        return this.getResultById(id)!;
    }

    /**
     * 获取结果图列表（支持过滤）
     * @param filter 过滤条件
     * @returns 结果图数组
     */
    getResults(filter?: ResultFilter): ResultImage[] {
        let query = `SELECT * FROM results WHERE 1=1`;
        const params: any[] = [];
        
        if (filter) {
            if (filter.promptId) {
                query += ` AND prompt_id = ?`;
                params.push(filter.promptId);
            }
            if (filter.tags && filter.tags.length >0) {
                const tagConditions = filter.tags.map(() => `tags LIKE ?`);
                query += ` AND (${tagConditions.join(' OR ')})`;
                filter.tags.forEach(tag => {
                    params.push(`%"${tag}"%`);
                });
            }
            if (filter.search) {
                query += ` AND (prompt_snapshot LIKE ?)`;
                params.push(`%${filter.search}%`);
            }
        }
        
        query += ` ORDER BY created_at DESC`;
        
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];
        
        return rows.map(row => this.mapRowToResult(row));
    }

    /**
     * 根据 ID 获取结果图
     * @param id 结果图 ID
     * @returns 结果图对象或 undefined
     */
    getResultById(id: string): ResultImage | undefined {
        const stmt = this.db.prepare(`SELECT * FROM results WHERE id = ?`);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToResult(row) : undefined;
    }

    /**
     * 更新结果图
     * @param id 结果图 ID
     * @param updates 要更新的字段
     */
    updateResult(id: string, updates: Partial<ResultImage>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.filePath !== undefined) {
            setClauses.push('file_path = ?');
            params.push(updates.filePath);
        }
        if (updates.thumbnailPath !== undefined) {
            setClauses.push('thumbnail_path = ?');
            params.push(updates.thumbnailPath);
        }
        if (updates.promptId !== undefined) {
            setClauses.push('prompt_id = ?');
            params.push(updates.promptId);
        }
        if (updates.jobId !== undefined) {
            setClauses.push('job_id = ?');
            params.push(updates.jobId);
        }
        if (updates.promptSnapshot !== undefined) {
            setClauses.push('prompt_snapshot = ?');
            params.push(updates.promptSnapshot);
        }
        if (updates.referenceImageIds !== undefined) {
            setClauses.push('reference_image_ids = ?');
            params.push(JSON.stringify(updates.referenceImageIds));
        }
        if (updates.referenceSnapshots !== undefined) {
            setClauses.push('reference_snapshots = ?');
            params.push(JSON.stringify(updates.referenceSnapshots));
        }
        if (updates.tags !== undefined) {
            setClauses.push('tags = ?');
            params.push(JSON.stringify(updates.tags));
        }
        if (updates.ratio !== undefined) {
            setClauses.push('ratio = ?');
            params.push(updates.ratio);
        }
        if (updates.width !== undefined) {
            setClauses.push('width = ?');
            params.push(updates.width);
        }
        if (updates.height !== undefined) {
            setClauses.push('height = ?');
            params.push(updates.height);
        }
        if (updates.model !== undefined) {
            setClauses.push('model = ?');
            params.push(updates.model);
        }
        if (updates.quality !== undefined) {
            setClauses.push('quality = ?');
            params.push(updates.quality);
        }
        if (updates.remoteUrl !== undefined) {
            setClauses.push('remote_url = ?');
            params.push(updates.remoteUrl);
        }
        if (updates.durationMs !== undefined) {
            setClauses.push('duration_ms = ?');
            params.push(updates.durationMs);
        }
        if (updates.attemptCount !== undefined) {
            setClauses.push('attempt_count = ?');
            params.push(updates.attemptCount);
        }
        
        if (setClauses.length === 0) {
            return;
        }
        
        params.push(id);
        
        const stmt = this.db.prepare(`
            UPDATE results 
            SET ${setClauses.join(', ')}
            WHERE id = ?
        `);
        
        stmt.run(...params);
    }

    /**
     * 删除结果图（硬删除，因为结果图不支持软删除）
     * @param id 结果图 ID
     */
    deleteResult(id: string): void {
        const stmt = this.db.prepare(`DELETE FROM results WHERE id = ?`);
        stmt.run(id);
    }

    /**
     * 添加标签
     * @param id 结果图 ID
     * @param tags 要添加的标签数组
     */
    addTags(id: string, tags: string[]): void {
        const result = this.getResultById(id);
        if (!result) {
            return;
        }
        
        const existingTags = result.tags || [];
        const newTags = [...new Set([...existingTags, ...tags])]; // 去重
        
        this.updateResult(id, { tags: newTags });
    }

    /**
     * 移除标签
     * @param id 结果图 ID
     * @param tags 要移除的标签数组
     */
    removeTags(id: string, tags: string[]): void {
        const result = this.getResultById(id);
        if (!result) {
            return;
        }
        
        const existingTags = result.tags || [];
        const newTags = existingTags.filter(tag =>!tags.includes(tag));
        
        this.updateResult(id, { tags: newTags });
    }

    /**
     * 将数据库行映射为 ResultImage 对象
     * @param row 数据库行
     * @returns ResultImage 对象
     */
    private mapRowToResult(row: any): ResultImage {
        return {
            id: row.id,
            filePath: row.file_path,
            thumbnailPath: row.thumbnail_path,
            promptId: row.prompt_id,
            jobId: row.job_id,
            promptSnapshot: row.prompt_snapshot,
            referenceImageIds: JSON.parse(row.reference_image_ids || '[]'),
            referenceSnapshots: JSON.parse(row.reference_snapshots || '[]'),
            tags: JSON.parse(row.tags || '[]'),
            ratio: row.ratio,
            width: row.width,
            height: row.height,
            model: row.model,
            quality: row.quality,
            remoteUrl: row.remote_url,
            createdAt: row.created_at,
            durationMs: row.duration_ms,
            attemptCount: row.attempt_count
        };
    }
}

export default ResultsDAO;
