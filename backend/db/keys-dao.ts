import Database from 'better-sqlite3';
import crypto from 'crypto';
import { getDatabase } from './database';

/**
 * ApiKey 数据访问对象
 * 处理 API Key 的 CRUD 操作
 */
class KeysDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 添加 API Key
     * @param key API Key 数据（不含 id, createdAt）
     * @returns 创建的 API Key 对象
     */
    addKey(key: Omit<ApiKey, 'id' | 'createdAt'>): ApiKey {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO keys (id, name, key_value, enabled, last_used_at, last_error, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            key.name,
            key.keyValue,
            key.enabled ? 1 : 0,
            key.lastUsedAt,
            key.lastError,
            now
        );
        
        return this.getKeyById(id)!;
    }

    /**
     * 获取所有 API Key
     * @returns API Key 数组
     */
    getKeys(): ApiKey[] {
        const stmt = this.db.prepare(`
            SELECT * FROM keys 
            ORDER BY created_at DESC
        `);
        const rows = stmt.all() as any[];
        
        return rows.map(row => this.mapRowToKey(row));
    }

    /**
     * 根据 ID 获取 API Key
     * @param id API Key ID
     * @returns API Key 对象或 undefined
     */
    getKeyById(id: string): ApiKey | undefined {
        const stmt = this.db.prepare(`SELECT * FROM keys WHERE id = ?`);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToKey(row) : undefined;
    }

    /**
     * 更新 API Key
     * @param id API Key ID
     * @param updates 要更新的字段
     */
    updateKey(id: string, updates: Partial<ApiKey>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.name !== undefined) {
            setClauses.push('name = ?');
            params.push(updates.name);
        }
        if (updates.keyValue !== undefined) {
            setClauses.push('key_value = ?');
            params.push(updates.keyValue);
        }
        if (updates.enabled !== undefined) {
            setClauses.push('enabled = ?');
            params.push(updates.enabled ? 1 : 0);
        }
        if (updates.lastUsedAt !== undefined) {
            setClauses.push('last_used_at = ?');
            params.push(updates.lastUsedAt);
        }
        if (updates.lastError !== undefined) {
            setClauses.push('last_error = ?');
            params.push(updates.lastError);
        }
        
        if (setClauses.length === 0) {
            return;
        }
        
        params.push(id);
        
        const stmt = this.db.prepare(`
            UPDATE keys 
            SET ${setClauses.join(', ')}
            WHERE id = ?
        `);
        
        stmt.run(...params);
    }

    /**
     * 删除 API Key
     * @param id API Key ID
     */
    deleteKey(id: string): void {
        const stmt = this.db.prepare(`DELETE FROM keys WHERE id = ?`);
        stmt.run(id);
    }

    /**
     * 获取所有启用的 API Key
     * @returns 启用的 API Key 数组
     */
    getEnabledKeys(): ApiKey[] {
        const stmt = this.db.prepare(`
            SELECT * FROM keys 
            WHERE enabled = 1
            ORDER BY last_used_at ASC NULLS FIRST
        `);
        const rows = stmt.all() as any[];
        
        return rows.map(row => this.mapRowToKey(row));
    }

    /**
     * 更新 API Key 的最后使用时间和错误信息
     * @param id API Key ID
     * @param lastError 错误信息（可选）
     */
    updateKeyLastUsed(id: string, lastError?: string): void {
        const updates: Partial<ApiKey> = {
            lastUsedAt: new Date().toISOString()
        };
        
        if (lastError !== undefined) {
            updates.lastError = lastError;
        }
        
        this.updateKey(id, updates);
    }

    /**
     * 将数据库行映射为 ApiKey 对象
     * @param row 数据库行
     * @returns ApiKey 对象
     */
    private mapRowToKey(row: any): ApiKey {
        return {
            id: row.id,
            name: row.name,
            keyValue: row.key_value,
            enabled: row.enabled === 1,
            lastUsedAt: row.last_used_at,
            lastError: row.last_error,
            createdAt: row.created_at
        };
    }
}

export default KeysDAO;
