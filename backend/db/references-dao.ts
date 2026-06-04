import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import { getDatabase } from './database';

/**
 * ReferenceImage 数据访问对象
 * 处理参考图库的 CRUD 操作
 */
class ReferencesDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 创建新参考图
     * @param ref 参考图数据（不含 id, createdAt）
     * @returns 创建的参考图对象
     */
    createReference(ref: Omit<ReferenceImage, 'id' | 'createdAt'>): ReferenceImage {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO "references" (id, name, file_path, thumbnail_path, folder_id, tags, width, height, byte_length, hash, created_at, deleted_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
        `);
        
        stmt.run(
            id,
            ref.name,
            ref.filePath,
            ref.thumbnailPath,
            ref.folderId,
            JSON.stringify(ref.tags || []),
            ref.width,
            ref.height,
            ref.byteLength,
            ref.hash,
            now
        );
        
        return this.getReferenceById(id)!;
    }

    /**
     * 获取参考图列表（支持过滤）
     * @param filter 过滤条件
     * @returns 参考图数组
     */
    getReferences(filter?: ReferenceFilter): ReferenceImage[] {
        let query = `
            SELECT * FROM "references" 
            WHERE deleted_at IS NULL
        `;
        const params: any[] = [];
        
        if (filter) {
            if (filter.folderId !== undefined) {
                query += ` AND folder_id = ?`;
                params.push(filter.folderId);
            }
            if (filter.tags && filter.tags.length >0) {
                const tagConditions = filter.tags.map(() => {
                    return `tags LIKE ?`;
                });
                query += ` AND (${tagConditions.join(' OR ')})`;
                filter.tags.forEach(tag => {
                    params.push(`%"${tag}"%`);
                });
            }
            if (filter.search) {
                query += ` AND (name LIKE ?)`;
                params.push(`%${filter.search}%`);
            }
        }
        
        query += ` ORDER BY created_at DESC`;
        
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];
        
        return rows.map(row => this.mapRowToReference(row));
    }

    /**
     * 根据 ID 获取参考图
     * @param id 参考图 ID
     * @returns 参考图对象或 undefined
     */
    getReferenceById(id: string): ReferenceImage | undefined {
        const stmt = this.db.prepare(`
            SELECT * FROM "references" 
            WHERE id = ? AND deleted_at IS NULL
        `);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToReference(row) : undefined;
    }

    /**
     * 更新参考图
     * @param id 参考图 ID
     * @param updates 要更新的字段
     */
    updateReference(id: string, updates: Partial<ReferenceImage>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.name !== undefined) {
            setClauses.push('name = ?');
            params.push(updates.name);
        }
        if (updates.filePath !== undefined) {
            setClauses.push('file_path = ?');
            params.push(updates.filePath);
        }
        if (updates.thumbnailPath !== undefined) {
            setClauses.push('thumbnail_path = ?');
            params.push(updates.thumbnailPath);
        }
        if (updates.folderId !== undefined) {
            setClauses.push('folder_id = ?');
            params.push(updates.folderId);
        }
        if (updates.tags !== undefined) {
            setClauses.push('tags = ?');
            params.push(JSON.stringify(updates.tags));
        }
        if (updates.width !== undefined) {
            setClauses.push('width = ?');
            params.push(updates.width);
        }
        if (updates.height !== undefined) {
            setClauses.push('height = ?');
            params.push(updates.height);
        }
        if (updates.byteLength !== undefined) {
            setClauses.push('byte_length = ?');
            params.push(updates.byteLength);
        }
        if (updates.hash !== undefined) {
            setClauses.push('hash = ?');
            params.push(updates.hash);
        }
        
        params.push(id);
        
        const stmt = this.db.prepare(`
            UPDATE "references" 
            SET ${setClauses.join(', ')}
            WHERE id = ? AND deleted_at IS NULL
        `);
        
        stmt.run(...params);
    }

    /**
     * 软删除参考图
     * @param id 参考图 ID
     */
    deleteReference(id: string): boolean {
        const stmt = this.db.prepare(`
            UPDATE "references" 
            SET deleted_at = ?
            WHERE id = ? AND deleted_at IS NULL
        `);
        
        const result = stmt.run(new Date().toISOString(), id);
        return result.changes > 0;
    }

    batchDelete(ids: string[]): number {
        let count = 0;
        for (const id of ids) {
            if (this.deleteReference(id)) count++;
        }
        return count;
    }

    /**
     * 检查是否存在相同 hash 的参考图（去重）
     * @param hash 文件 hash
     * @returns 已存在的参考图或 undefined
     */
    checkDuplicateByHash(hash: string): ReferenceImage | undefined {
        const stmt = this.db.prepare(`
            SELECT * FROM "references" 
            WHERE hash = ? AND deleted_at IS NULL
        `);
        const row = stmt.get(hash) as any;
        
        return row ? this.mapRowToReference(row) : undefined;
    }

    /**
     * 计算文件的 SHA-256 hash
     * @param filePath 文件路径
     * @returns SHA-256 hash 字符串
     */
    calculateFileHash(filePath: string): string {
        const fileBuffer = fs.readFileSync(filePath);
        const hashSum = crypto.createHash('sha256');
        hashSum.update(fileBuffer);
        return hashSum.digest('hex');
    }

    /**
     * 将数据库行映射为 ReferenceImage 对象
     * @param row 数据库行
     * @returns ReferenceImage 对象
     */
    private mapRowToReference(row: any): ReferenceImage {
        return {
            id: row.id,
            name: row.name,
            filePath: row.file_path,
            thumbnailPath: row.thumbnail_path,
            folderId: row.folder_id,
            tags: JSON.parse(row.tags || '[]'),
            width: row.width,
            height: row.height,
            byteLength: row.byte_length,
            hash: row.hash,
            createdAt: row.created_at,
            deletedAt: row.deleted_at
        };
    }
}

export default ReferencesDAO;
