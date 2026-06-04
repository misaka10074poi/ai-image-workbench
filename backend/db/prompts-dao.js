const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId() {
    return 'prompt-' + crypto.randomBytes(6).toString('hex');
}

const promptsDao = (db) => {
    return {
        createPrompt({ title, content, folderId = null, tags = [], favorite = false }) {
            const id = generateId();
            const now = new Date().toISOString();
            const stmt = db.prepare(`
                INSERT INTO prompts (id, title, content, folder_id, tags, favorite, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `);
            stmt.run(id, title, content, folderId, JSON.stringify(tags), favorite ? 1 : 0, now, now);
            return this.getPromptById(id);
        },

        getPrompts({ folderId, tags, search, includeDeleted = false } = {}) {
            let sql = 'SELECT * FROM prompts WHERE 1=1';
            const params = [];
            if (!includeDeleted) sql += " AND deleted_at IS NULL";
            if (folderId) { sql += ' AND folder_id = ?'; params.push(folderId); }
            if (tags && tags.length > 0) {
                sql += ` AND (${tags.map(() => 'tags LIKE ?').join(' AND ')})`;
                tags.forEach(tag => params.push(`%"${tag}"%`));
            }
            if (search) { sql += ' AND (title LIKE ? OR content LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
            sql += ' ORDER BY updated_at DESC';
            const rows = db.prepare(sql).all(...params);
            return mapRows(rows).map(r => ({
                ...r,
                tags: JSON.parse(r.tags || '[]'),
                favorite: Boolean(r.favorite)
            }));
        },

        getPromptById(id) {
            const row = db.prepare('SELECT * FROM prompts WHERE id = ?').get(id);
            if (!row) return undefined;
            const mapped = mapRow(row);
            return { ...mapped, tags: JSON.parse(mapped.tags || '[]'), favorite: Boolean(mapped.favorite) };
        },

        updatePrompt(id, { title, content, folderId, tags, favorite }) {
            const now = new Date().toISOString();
            const fields = [];
            const params = [];
            if (title !== undefined) { fields.push('title = ?'); params.push(title); }
            if (content !== undefined) { fields.push('content = ?'); params.push(content); }
            if (folderId !== undefined) { fields.push('folder_id = ?'); params.push(folderId); }
            if (tags !== undefined) { fields.push('tags = ?'); params.push(JSON.stringify(tags)); }
            if (favorite !== undefined) { fields.push('favorite = ?'); params.push(favorite ? 1 : 0); }
            fields.push('updated_at = ?');
            params.push(now);
            params.push(id);
            db.prepare(`UPDATE prompts SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            return this.getPromptById(id);
        },

        deletePrompt(id) {
            // Soft delete
            const now = new Date().toISOString();
            db.prepare('UPDATE prompts SET deleted_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
        },

        permanentDeletePrompt(id) {
            db.prepare('DELETE FROM prompts WHERE id = ?').run(id);
        },

        batchUpdate(ids, { folderId, addTags = [], removeTags = [], favorite }) {
            const updated = [];
            for (const id of ids) {
                const prompt = this.getPromptById(id);
                if (!prompt) continue;
                let tags = prompt.tags || [];
                if (addTags.length > 0) tags = [...new Set([...tags, ...addTags])];
                if (removeTags.length > 0) tags = tags.filter(tag => !removeTags.includes(tag));
                const updates = { tags };
                if (folderId !== undefined) updates.folderId = folderId;
                if (favorite !== undefined) updates.favorite = favorite;
                updated.push(this.updatePrompt(id, updates));
            }
            return updated;
        },

        batchDelete(ids) {
            const now = new Date().toISOString();
            const stmt = db.prepare('UPDATE prompts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL');
            let count = 0;
            for (const id of ids) count += stmt.run(now, now, id).changes;
            return count;
        },

        importPromptsFromTxt(files) {
            // files: Array<{ name: string, content: string }>
            const results = [];
            for (const file of files) {
                const title = file.name.replace(/\.txt$/i, '');
                results.push(this.createPrompt({ title, content: file.content, tags: [] }));
            }
            return results;
        },

        searchPrompts(query) {
            return this.getPrompts({ search: query });
        }
    };
};

module.exports = { promptsDao };
