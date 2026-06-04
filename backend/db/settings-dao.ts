import Database from 'better-sqlite3';
import { getDatabase } from './database';

/**
 * Settings 数据访问对象
 * 处理应用设置的 CRUD 操作
 */
class SettingsDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 获取设置值
     * @param key 设置键
     * @returns 设置值（已解析的 JSON）或 undefined
     */
    getSetting(key: string): any {
        const stmt = this.db.prepare(`
            SELECT value FROM settings WHERE key = ?
        `);
        const row = stmt.get(key) as any;
        
        if (!row) {
            return undefined;
        }
        
        try {
            return JSON.parse(row.value);
        } catch (e) {
            console.error(`Failed to parse setting value for key "${key}":`, e);
            return row.value; // 如果不是有效的 JSON，返回原始字符串
        }
    }

    /**
     * 设置值（不存在则插入，存在则更新）
     * @param key 设置键
     * @param value 设置值（会自动 JSON 序列化）
     */
    setSetting(key: string, value: any): void {
        const valueStr = JSON.stringify(value);
        
        // 使用 UPSERT（INSERT OR REPLACE）
        const stmt = this.db.prepare(`
            INSERT OR REPLACE INTO settings (key, value)
            VALUES (?, ?)
        `);
        
        stmt.run(key, valueStr);
    }

    /**
     * 获取所有设置
     * @returns 所有设置的键值对对象
     */
    getAllSettings(): Record<string, any> {
        const stmt = this.db.prepare(`SELECT * FROM settings`);
        const rows = stmt.all() as any[];
        
        const settings: Record<string, any> = {};
        
        for (const row of rows) {
            try {
                settings[row.key] = JSON.parse(row.value);
            } catch (e) {
                console.error(`Failed to parse setting value for key "${row.key}":`, e);
                settings[row.key] = row.value;
            }
        }
        
        return settings;
    }

    /**
     * 删除设置
     * @param key 设置键
     */
    deleteSetting(key: string): void {
        const stmt = this.db.prepare(`DELETE FROM settings WHERE key = ?`);
        stmt.run(key);
    }

    /**
     * 初始化默认设置
     * @param defaultSettings 默认设置对象
     */
    initializeDefaults(defaultSettings: Record<string, any>): void {
        for (const [key, value] of Object.entries(defaultSettings)) {
            // 只在没有该设置时插入
            const stmt = this.db.prepare(`
                INSERT OR IGNORE INTO settings (key, value)
                VALUES (?, ?)
            `);
            
            stmt.run(key, JSON.stringify(value));
        }
    }
}

export default SettingsDAO;
