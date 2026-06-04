import Database from 'better-sqlite3';
import crypto from 'crypto';
import { getDatabase } from './database';

/**
 * AppLog 数据访问对象
 * 处理任务日志的 CRUD 操作
 */
class LogsDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 添加日志
     * @param log 日志数据（不含 id, createdAt）
     * @returns 创建的日志对象
     */
    addLog(log: Omit<AppLog, 'id' | 'createdAt'>): AppLog {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO logs (id, job_id, level, source, message, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            log.jobId,
            log.level,
            log.source,
            log.message,
            log.details,
            now
        );
        
        return this.getLogById(id)!;
    }

    /**
     * 根据 ID 获取日志
     * @param id 日志 ID
     * @returns 日志对象或 undefined
     */
    getLogById(id: string): AppLog | undefined {
        const stmt = this.db.prepare(`SELECT * FROM logs WHERE id = ?`);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToLog(row) : undefined;
    }

    /**
     * 获取指定任务的日志
     * @param jobId 任务 ID
     * @returns 日志数组
     */
    getLogsByJobId(jobId: string): AppLog[] {
        const stmt = this.db.prepare(`
            SELECT * FROM logs 
            WHERE job_id = ?
            ORDER BY created_at ASC
        `);
        const rows = stmt.all(jobId) as any[];
        
        return rows.map(row => this.mapRowToLog(row));
    }

    /**
     * 获取最近的日志
     * @param limit 限制数量（默认 100）
     * @returns 日志数组
     */
    getRecentLogs(limit: number = 100): AppLog[] {
        const stmt = this.db.prepare(`
            SELECT * FROM logs 
            ORDER BY created_at DESC
            LIMIT ?
        `);
        const rows = stmt.all(limit) as any[];
        
        return rows.map(row => this.mapRowToLog(row));
    }

    /**
     * 清理旧日志
     * @param keepDays 保留天数
     */
    cleanOldLogs(keepDays: number): void {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - keepDays);
        const cutoffStr = cutoffDate.toISOString();
        
        const stmt = this.db.prepare(`
            DELETE FROM logs 
            WHERE created_at < ?
        `);
        
        const result = stmt.run(cutoffStr);
        console.log(`Cleaned ${result.changes} old logs (older than ${keepDays} days)`);
    }

    /**
     * 将数据库行映射为 AppLog 对象
     * @param row 数据库行
     * @returns AppLog 对象
     */
    private mapRowToLog(row: any): AppLog {
        return {
            id: row.id,
            jobId: row.job_id,
            level: row.level as LogLevel,
            source: row.source,
            message: row.message,
            details: row.details,
            createdAt: row.created_at
        };
    }
}

export default LogsDAO;
