import Database from 'better-sqlite3';
import crypto from 'crypto';
import { getDatabase } from './database';

/**
 * Folder 数据访问对象
 * 处理分组/文件夹的 CRUD 操作
 */
class FoldersDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 创建新文件夹
     * @param folder 文件夹数据（不含 id, createdAt）
     * @returns 创建的文件夹对象
     */
    createFolder(folder: Omit<Folder, 'id' | 'createdAt'>): Folder {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO folders (id, name, parent_id, type, created_at)
            VALUES (?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            folder.name,
            folder.parentId,
            folder.type,
            now
        );
        
        return this.getFolderById(id)!;
    }

    /**
     * 获取文件夹列表
     * @param type 文件夹类型（可选过滤）
     * @returns 文件夹数组
     */
    getFolders(type?: string): Folder[] {
        let query = `SELECT * FROM folders WHERE 1=1`;
        const params: any[] = [];
        
        if (type) {
            query += ` AND type = ?`;
            params.push(type);
        }
        
        query += ` ORDER BY name ASC`;
        
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];
        
        return rows.map(row => this.mapRowToFolder(row));
    }

    /**
     * 根据 ID 获取文件夹
     * @param id 文件夹 ID
     * @returns 文件夹对象或 undefined
     */
    getFolderById(id: string): Folder | undefined {
        const stmt = this.db.prepare(`SELECT * FROM folders WHERE id = ?`);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToFolder(row) : undefined;
    }

    /**
     * 更新文件夹
     * @param id 文件夹 ID
     * @param updates 要更新的字段
     */
    updateFolder(id: string, updates: Partial<Folder>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.name !== undefined) {
            setClauses.push('name = ?');
            params.push(updates.name);
        }
        if (updates.parentId !== undefined) {
            setClauses.push('parent_id = ?');
            params.push(updates.parentId);
        }
        if (updates.type !== undefined) {
            setClauses.push('type = ?');
            params.push(updates.type);
        }
        
        if (setClauses.length === 0) {
            return;
        }
        
        params.push(id);
        
        const stmt = this.db.prepare(`
            UPDATE folders 
            SET ${setClauses.join(', ')}
            WHERE id = ?
        `);
        
        stmt.run(...params);
    }

    /**
     * 删除文件夹
     * @param id 文件夹 ID
     */
    deleteFolder(id: string): void {
        // 注意：删除文件夹时，其中的项目不会自动删除
        // 前端需要在删除文件夹前确认或迁移其中的项目
        const stmt = this.db.prepare(`DELETE FROM folders WHERE id = ?`);
        stmt.run(id);
    }

    /**
     * 获取文件夹及其子文件夹
     * @param type 文件夹类型（可选）
     * @returns 嵌套结构的文件夹数组
     */
    getFolderTree(type?: string): Folder[] {
        const allFolders = this.getFolders(type);
        const rootFolders = allFolders.filter(f =>!f.parentId);
        
        // 递归构建树结构
        const buildTree = (folders: Folder[]): Folder[] => {
            return folders.map(folder => {
                const children = allFolders.filter(f => f.parentId === folder.id);
                if (children.length >0) {
                    return {
                       ...folder,
                        children: buildTree(children)
                    };
                }
                return folder;
            });
        };
        
        return buildTree(rootFolders);
    }

    /**
     * 将数据库行映射为 Folder 对象
     * @param row 数据库行
     * @returns Folder 对象
     */
    private mapRowToFolder(row: any): Folder {
        return {
            id: row.id,
            name: row.name,
            parentId: row.parent_id,
            type: row.type,
            createdAt: row.created_at
        };
    }
}

export default FoldersDAO;
