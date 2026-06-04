const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs-extra');

/**
 * 初始化 SQLite 数据库
 * 创建所有必需的表结构
 */
function initDatabase(appDataPath) {
    const dbPath = path.join(appDataPath, 'database', 'app.db');
    
    // 确保目录存在
    const dbDir = path.dirname(dbPath);
    fs.ensureDirSync(dbDir);
    
    // 连接数据库
    const db = new Database(dbPath);
    
    // 启用外键约束
    db.pragma('foreign_keys = ON');

    function hasColumn(table, column) {
        return db.prepare(`PRAGMA table_info("${table}")`).all().some(item => item.name === column);
    }

    function isRequiredColumn(table, column) {
        const item = db.prepare(`PRAGMA table_info("${table}")`).all().find(entry => entry.name === column);
        return Boolean(item && item.notnull);
    }
    
    // 创建 prompts 表
    db.exec(`
        CREATE TABLE IF NOT EXISTS prompts (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            folder_id TEXT,
            tags TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deleted_at TEXT,
            favorite INTEGER NOT NULL DEFAULT 0
        )
    `);
    
    // 创建 references 表
    db.exec(`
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
    db.exec(`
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
            prompt_title_snapshot TEXT,
            archived_at TEXT,
            FOREIGN KEY (prompt_id) REFERENCES prompts(id),
            FOREIGN KEY (key_id) REFERENCES keys(id)
        )
    `);
    
    // 创建 results 表
    db.exec(`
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
            folder_id TEXT,
            ratio TEXT NOT NULL,
            width INTEGER NOT NULL,
            height INTEGER NOT NULL,
            model TEXT NOT NULL,
            quality TEXT NOT NULL,
            remote_url TEXT,
            created_at TEXT NOT NULL,
            duration_ms INTEGER,
            attempt_count INTEGER NOT NULL DEFAULT 1,
            favorite INTEGER NOT NULL DEFAULT 0,
            note TEXT NOT NULL DEFAULT '',
            prompt_title_snapshot TEXT,
            FOREIGN KEY (prompt_id) REFERENCES prompts(id),
            FOREIGN KEY (job_id) REFERENCES jobs(id)
        )
    `);
    
    // 创建 logs 表
    db.exec(`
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
    db.exec(`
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
    db.exec(`
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    `);
    
    // 创建 folders 表
    db.exec(`
        CREATE TABLE IF NOT EXISTS folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            parent_id TEXT,
            type TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    `);

    db.exec(`
        CREATE TABLE IF NOT EXISTS quick_batches (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            prompt_snapshot TEXT NOT NULL,
            reference_image_ids TEXT,
            ratio TEXT NOT NULL,
            size TEXT NOT NULL,
            quality TEXT NOT NULL DEFAULT 'medium',
            repeat_count INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            promoted_prompt_id TEXT,
            FOREIGN KEY (promoted_prompt_id) REFERENCES prompts(id)
        )
    `);
    
    // 创建索引
    db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_prompt_id ON jobs(prompt_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_results_prompt_id ON results(prompt_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_results_job_id ON results(job_id)`);
    const promptColumns = db.prepare(`PRAGMA table_info(prompts)`).all().map(column => column.name);
    if (!promptColumns.includes('favorite')) {
        db.exec(`ALTER TABLE prompts ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0`);
    }
    const resultColumns = db.prepare(`PRAGMA table_info(results)`).all().map(column => column.name);
    if (!resultColumns.includes('folder_id')) {
        db.exec(`ALTER TABLE results ADD COLUMN folder_id TEXT`);
    }
    if (!resultColumns.includes('favorite')) {
        db.exec(`ALTER TABLE results ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0`);
    }
    if (!resultColumns.includes('note')) {
        db.exec(`ALTER TABLE results ADD COLUMN note TEXT NOT NULL DEFAULT ''`);
    }
    if (!resultColumns.includes('prompt_title_snapshot')) {
        db.exec(`ALTER TABLE results ADD COLUMN prompt_title_snapshot TEXT`);
    }
    const jobColumns = db.prepare(`PRAGMA table_info(jobs)`).all().map(column => column.name);
    if (!jobColumns.includes('prompt_title_snapshot')) {
        db.exec(`ALTER TABLE jobs ADD COLUMN prompt_title_snapshot TEXT`);
    }
    if (!jobColumns.includes('archived_at')) {
        db.exec(`ALTER TABLE jobs ADD COLUMN archived_at TEXT`);
    }
    if (!jobColumns.includes('source_type')) {
        db.exec(`ALTER TABLE jobs ADD COLUMN source_type TEXT NOT NULL DEFAULT 'library'`);
    }
    if (!jobColumns.includes('quick_batch_id')) {
        db.exec(`ALTER TABLE jobs ADD COLUMN quick_batch_id TEXT`);
    }
    if (!resultColumns.includes('source_type')) {
        db.exec(`ALTER TABLE results ADD COLUMN source_type TEXT NOT NULL DEFAULT 'library'`);
    }
    if (!resultColumns.includes('quick_batch_id')) {
        db.exec(`ALTER TABLE results ADD COLUMN quick_batch_id TEXT`);
    }

    if (isRequiredColumn('jobs', 'prompt_id') || isRequiredColumn('results', 'prompt_id')) {
        db.pragma('foreign_keys = OFF');
        const migrateQuickRelations = db.transaction(() => {
            db.exec(`
                CREATE TABLE jobs_quick_migration (
                    id TEXT PRIMARY KEY,
                    prompt_id TEXT,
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
                    prompt_title_snapshot TEXT,
                    archived_at TEXT,
                    source_type TEXT NOT NULL DEFAULT 'library',
                    quick_batch_id TEXT,
                    FOREIGN KEY (prompt_id) REFERENCES prompts(id),
                    FOREIGN KEY (key_id) REFERENCES keys(id),
                    FOREIGN KEY (quick_batch_id) REFERENCES quick_batches(id)
                );
                INSERT INTO jobs_quick_migration
                SELECT id, prompt_id, prompt_snapshot, reference_image_ids, ratio, size, model, quality, status, attempt, max_retries,
                       key_id, created_at, started_at, completed_at, duration_ms, error, result_image_id, prompt_title_snapshot,
                       archived_at, source_type, quick_batch_id
                FROM jobs;

                CREATE TABLE results_quick_migration (
                    id TEXT PRIMARY KEY,
                    file_path TEXT NOT NULL,
                    thumbnail_path TEXT NOT NULL,
                    prompt_id TEXT,
                    job_id TEXT NOT NULL,
                    prompt_snapshot TEXT NOT NULL,
                    reference_image_ids TEXT,
                    reference_snapshots TEXT,
                    tags TEXT,
                    folder_id TEXT,
                    ratio TEXT NOT NULL,
                    width INTEGER NOT NULL,
                    height INTEGER NOT NULL,
                    model TEXT NOT NULL,
                    quality TEXT NOT NULL,
                    remote_url TEXT,
                    created_at TEXT NOT NULL,
                    duration_ms INTEGER,
                    attempt_count INTEGER NOT NULL DEFAULT 1,
                    favorite INTEGER NOT NULL DEFAULT 0,
                    note TEXT NOT NULL DEFAULT '',
                    prompt_title_snapshot TEXT,
                    source_type TEXT NOT NULL DEFAULT 'library',
                    quick_batch_id TEXT,
                    FOREIGN KEY (prompt_id) REFERENCES prompts(id),
                    FOREIGN KEY (job_id) REFERENCES jobs(id),
                    FOREIGN KEY (quick_batch_id) REFERENCES quick_batches(id)
                );
                INSERT INTO results_quick_migration
                SELECT id, file_path, thumbnail_path, prompt_id, job_id, prompt_snapshot, reference_image_ids, reference_snapshots,
                       tags, folder_id, ratio, width, height, model, quality, remote_url, created_at, duration_ms, attempt_count,
                       favorite, note, prompt_title_snapshot, source_type, quick_batch_id
                FROM results;
                DROP TABLE results;
                DROP TABLE jobs;
                ALTER TABLE jobs_quick_migration RENAME TO jobs;
                ALTER TABLE results_quick_migration RENAME TO results;
            `);
        });
        migrateQuickRelations();
        db.pragma('foreign_keys = ON');
        const violations = db.pragma('foreign_key_check');
        if (violations.length > 0) {
            throw new Error('快速跑图迁移后检测到外键异常');
        }
    }
    db.exec(`
        UPDATE results
        SET prompt_title_snapshot = COALESCE(
            (SELECT title FROM prompts WHERE prompts.id = results.prompt_id),
            substr(prompt_snapshot, 1, 48)
        )
        WHERE prompt_title_snapshot IS NULL OR prompt_title_snapshot = '';
        UPDATE jobs
        SET prompt_title_snapshot = COALESCE(
            (SELECT title FROM prompts WHERE prompts.id = jobs.prompt_id),
            substr(prompt_snapshot, 1, 48)
        )
        WHERE prompt_title_snapshot IS NULL OR prompt_title_snapshot = '';
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_logs_job_id ON logs(job_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_references_hash ON "references"(hash)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_quick_batch_id ON jobs(quick_batch_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_results_quick_batch_id ON results(quick_batch_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_quick_batches_created_at ON quick_batches(created_at)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_prompt_id ON jobs(prompt_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_results_prompt_id ON results(prompt_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_results_job_id ON results(job_id)`);

    const defaults = [
        ['apiServices', [{ id: 'default', name: 'T8star', apiBase: 'https://ai.t8star.cn', model: 'gpt-image-2', quality: 'medium', enabled: true, maxConcurrency: 10 }]],
        ['defaultRatio', '16:9'],
        ['defaultMaxConcurrency', 10],
        ['defaultMaxRetries', 1],
        ['maxReferenceImages', 4],
        ['thumbnailQuality', 80],
        ['logRetentionDays', 30],
        ['autoStartQueue', false]
    ];
    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const [key, value] of defaults) {
        insertSetting.run(key, JSON.stringify(value));
    }
    
    console.log('Database initialized successfully at:', dbPath);
    
    return db;
}

module.exports = { initDatabase };
