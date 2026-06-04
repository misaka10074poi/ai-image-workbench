import Database from 'better-sqlite3';
import { getDatabase } from './database';

/**
 * Prompt 数据访问对象
 * 处理提示词库的 CRUD 操作
 */
class PromptsDAO {
    private db: Database.Database;

    constructor() {
        this.db = getDatabase();
    }

    /**
     * 创建新提示词
     * @param prompt 提示词数据（不含 id, createdAt, updatedAt）
     * @returns 创建的提示词对象
     */
    createPrompt(prompt: Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>): Prompt {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        
        const stmt = this.db.prepare(`
            INSERT INTO prompts (id, title, content, folder_id, tags, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(
            id,
            prompt.title,
            prompt.content,
            prompt.folderId,
            JSON.stringify(prompt.tags || []),
            now,
            now
        );
        
        return this.getPromptById(id)!;
    }

    /**
     * 获取提示词列表（支持过滤）
     * @param filter 过滤条件
     * @returns 提示词数组
     */
    getPrompts(filter?: PromptFilter): Prompt[] {
        let query = `
            SELECT * FROM prompts 
            WHERE deleted_at IS NULL
        `;
        const params: any[] = [];
        
        if (filter) {
            if (filter.folderId !== undefined) {
                query += ` AND folder_id = ?`;
                params.push(filter.folderId);
            }
            if (filter.tags && filter.tags.length >0) {
                // 标签过滤：检查 tags JSON 数组是否包含任一指定标签
                const tagConditions = filter.tags.map(() => {
                    params.push('%' + '"' + filter.tags!.join('","') + '"' + '%');
                    return `tags LIKE ?`;
                });
                query += ` AND (${tagConditions.join(' OR ')})`;
            }
            if (filter.search) {
                query += ` AND (title LIKE ? OR content LIKE ?)`;
                const searchPattern = `%${filter.search}%`;
                params.push(searchPattern, searchPattern);
            }
        }
        
        query += ` ORDER BY updated_at DESC`;
        
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];
        
        return rows.map(row => this.mapRowToPrompt(row));
    }

    /**
     * 根据 ID 获取提示词
     * @param id 提示词 ID
     * @returns 提示词对象或 undefined
     */
    getPromptById(id: string): Prompt | undefined {
        const stmt = this.db.prepare(`
            SELECT * FROM prompts 
            WHERE id = ? AND deleted_at IS NULL
        `);
        const row = stmt.get(id) as any;
        
        return row ? this.mapRowToPrompt(row) : undefined;
    }

    /**
     * 更新提示词
     * @param id 提示词 ID
     * @param updates 要更新的字段
     */
    updatePrompt(id: string, updates: Partial<Prompt>): void {
        const setClauses: string[] = [];
        const params: any[] = [];
        
        if (updates.title !== undefined) {
            setClauses.push('title = ?');
            params.push(updates.title);
        }
        if (updates.content !== undefined) {
            setClauses.push('content = ?');
            params.push(updates.content);
        }
        if (updates.folderId !== undefined) {
            setClauses.push('folder_id = ?');
            params.push(updates.folderId);
        }
        if (updates.tags !== undefined) {
            setClauses.push('tags = ?');
            params.push(JSON.stringify(updates.tags));
        }
        
        setClauses.push('updated_at = ?');
        params.push(new Date().toISOString());
        
        params.push(id);
        
        const stmt = this.db.prepare(`
            UPDATE prompts 
            SET ${setClauses.join(', ')}
            WHERE id = ? AND deleted_at IS NULL
        `);
        
        stmt.run(...params);
    }

    /**
     * 软删除提示词
     * @param id 提示词 ID
     */
    deletePrompt(id: string): void {
        const stmt = this.db.prepare(`
            UPDATE prompts 
            SET deleted_at = ?, updated_at = ?
            WHERE id = ?
        `);
        
        const now = new Date().toISOString();
        stmt.run(now, now, id);
    }

    /**
     * 硬删除提示词（彻底删除）
     * @param id 提示词 ID
     */
    permanentDeletePrompt(id: string): void {
        const stmt = this.db.prepare(`DELETE FROM prompts WHERE id = ?`);
        stmt.run(id);
    }

    /**
     * 从 TXT 文件导入提示词
     * @param files 文件数组
     * @returns 导入的提示词数组
     */
    importPromptsFromTxt(files: File[]): Prompt[] {
        const prompts: Prompt[] = [];
        
        for (const file of files) {
            // 注意：在 Node.js 环境中，File 对象需要转换为可读格式
            // 这里假设调用者已经处理了文件读取
            // 实际实现可能需要接受文件路径或文件内容
            
            // 简化实现：创建基本提示词
            const prompt = this.createPrompt({
                title: file.name.replace(/\.[^/.]+$/, ''), // 移除扩展名
                content: '', // 需要从文件读取内容
                folderId: null,
                tags: []
            });
            
            prompts.push(prompt);
        }
        
        return prompts;
    }

    /**
     * 搜索提示词
     * @param query 搜索关键词
     * @returns 匹配的提示词数组
     */
    searchPrompts(query: string): Prompt[] {
        return this.getPrompts({ search: query });
    }

    /**
     * 将数据库行映射为 Prompt 对象
     * @param row 数据库行
     * @returns Prompt 对象
     */
    private mapRowToPrompt(row: any): Prompt {
        return {
            id: row.id,
            title: row.title,
            content: row.content,
            folderId: row.folder_id,
            tags: JSON.parse(row.tags || '[]'),
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at
        };
    }
}

export default PromptsDAO;
