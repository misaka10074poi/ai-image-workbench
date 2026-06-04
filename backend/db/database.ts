import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs-extra';
import crypto from 'crypto';

// 数据库单例实例
let dbInstance: Database.Database | null = null;

/**
 * 初始化 SQLite 数据库
 * 创建所有必需的表结构
 * @param appDataPath 应用数据目录路径
 * @returns 数据库实例
 */
function initDatabase(appDataPath: string): Database.Database {
    if (dbInstance) {
        console.log('Database already initialized');
        return dbInstance;
    }
    
    const dbPath = path.join(appDataPath, 'database', 'app.db');
    
    // 确保目录存在
    const dbDir = path.dirname(dbPath);
    fs.ensureDirSync(dbDir);
    
    // 连接数据库
    dbInstance = new Database(dbPath);
    
    // 启用外键约束
    dbInstance.pragma('foreign_keys = ON');
    
    // 创建 prompts 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS prompts (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            folder_id TEXT,
            tags TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deleted_at TEXT
        )
    `);
    
    // 创建 references 表（注意：references 是保留字，需要用引号括起来）
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS "references" (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            thumbnail_path TEXT NOT NULL,
            folder_id TEXT,
            tags TEXT,
            width INTEGER,
            height INTEGER,
            byte_length INTEGER,
            hash TEXT NOT NULL,
            created_at TEXT NOT NULL,
            deleted_at TEXT
        )
    `);
    
    // 创建 jobs 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY,
            prompt_id TEXT NOT NULL,
            prompt_snapshot TEXT NOT NULL,
            reference_image_ids TEXT,
            ratio TEXT NOT NULL,
            size TEXT NOT NULL,
            model TEXT NOT NULL DEFAULT 'gpt-image-2',
            quality TEXT NOT NULL DEFAULT 'medium',
            status TEXT NOT NULL DEFAULT 'queued',
            attempt INTEGER NOT NULL DEFAULT 0,
            max_retries INTEGER NOT NULL DEFAULT 1,
            key_id TEXT,
            created_at TEXT NOT NULL,
            started_at TEXT,
            completed_at TEXT,
            duration_ms INTEGER,
            error TEXT,
            result_image_id TEXT,
            FOREIGN KEY (prompt_id) REFERENCES prompts(id),
            FOREIGN KEY (key_id) REFERENCES keys(id)
        )
    `);
    
    // 创建 results 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS results (
            id TEXT PRIMARY KEY,
            file_path TEXT NOT NULL,
            thumbnail_path TEXT NOT NULL,
            prompt_id TEXT NOT NULL,
            job_id TEXT NOT NULL,
            prompt_snapshot TEXT NOT NULL,
            reference_image_ids TEXT,
            reference_snapshots TEXT,
            tags TEXT,
            ratio TEXT NOT NULL,
            width INTEGER NOT NULL,
            height INTEGER NOT NULL,
            model TEXT NOT NULL,
            quality TEXT NOT NULL,
            remote_url TEXT,
            created_at TEXT NOT NULL,
            duration_ms INTEGER,
            attempt_count INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY (prompt_id) REFERENCES prompts(id),
            FOREIGN KEY (job_id) REFERENCES jobs(id)
        )
    `);
    
    // 创建 logs 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS logs (
            id TEXT PRIMARY KEY,
            job_id TEXT,
            level TEXT NOT NULL,
            source TEXT NOT NULL,
            message TEXT NOT NULL,
            details TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (job_id) REFERENCES jobs(id)
        )
    `);
    
    // 创建 keys 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS keys (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            key_value TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            last_used_at TEXT,
            last_error TEXT,
            created_at TEXT NOT NULL
        )
    `);
    
    // 创建 settings 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    `);
    
    // 创建 folders 表
    dbInstance.exec(`
        CREATE TABLE IF NOT EXISTS folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            parent_id TEXT,
            type TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    `);
    
    // 创建索引
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_prompt_id ON jobs(prompt_id)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_results_prompt_id ON results(prompt_id)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_results_job_id ON results(job_id)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_logs_job_id ON logs(job_id)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at)`);
    dbInstance.exec(`CREATE INDEX IF NOT EXISTS idx_references_hash ON "references"(hash)`);
    
    // 应用启动时恢复逻辑：将 running 和 retrying 状态的任务标记为 interrupted
    const recoverStmt = dbInstance.prepare(`
        UPDATE jobs 
        SET status = 'interrupted', 
            error = CASE 
                WHEN error IS NULL THEN 'Job interrupted by server restart' 
                ELSE error || '; Job interrupted by server restart' 
            END
        WHERE status IN ('running', 'retrying')
    `);
    const recoverResult = recoverStmt.run();
    
    if (recoverResult.changes > 0) {
        console.log(`Recovered ${recoverResult.changes} jobs from running/retrying to interrupted state`);
    }
    
    console.log('Database initialized successfully at:', dbPath);
    
    return dbInstance;
}

/**
 * 获取数据库实例
 * @returns 数据库实例
 * @throws 如果数据库未初始化
 */
function getDatabase(): Database.Database {
    if (!dbInstance) {
        throw new Error('Database not initialized. Call initDatabase first.');
    }
    return dbInstance;
}

/**
 * 计算文件的 SHA-256 hash
 * @param filePath 文件路径
 * @returns SHA-256 hash 的十六进制字符串
 */
function calculateFileHash(filePath: string): string {
    const fileBuffer = fs.readFileSync(filePath);
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    return hashSum.digest('hex');
}

export { initDatabase, getDatabase, calculateFileHash };
