const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'folder') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

const foldersDao = (db) => {
    return {
        createFolder({ name, parentId = null, type }) {
            const id = generateId('folder');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO folders (id, name, parent_id, type, created_at)
                VALUES (?, ?, ?, ?, ?)
            `).run(id, name, parentId, type, now);
            return this.getFolderById(id);
        },

        getFolders({ type } = {}) {
            let sql = 'SELECT * FROM folders WHERE 1=1';
            const params = [];
            if (type) {
                sql += ' AND type = ?';
                params.push(type);
            }
            sql += ' ORDER BY type ASC, name ASC';
            return mapRows(db.prepare(sql).all(...params));
        },

        getFolderById(id) {
            const row = db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
            return row ? mapRow(row) : undefined;
        },

        updateFolder(id, { name, parentId, type }) {
            const fields = [];
            const params = [];
            if (name !== undefined) { fields.push('name = ?'); params.push(name); }
            if (parentId !== undefined) { fields.push('parent_id = ?'); params.push(parentId); }
            if (type !== undefined) { fields.push('type = ?'); params.push(type); }
            if (fields.length > 0) {
                params.push(id);
                db.prepare(`UPDATE folders SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            }
            return this.getFolderById(id);
        },

        deleteFolder(id) {
            db.prepare('UPDATE prompts SET folder_id = NULL WHERE folder_id = ?').run(id);
            db.prepare('UPDATE "references" SET folder_id = NULL WHERE folder_id = ?').run(id);
            try { db.prepare('UPDATE results SET folder_id = NULL WHERE folder_id = ?').run(id); } catch (error) {}
            db.prepare('DELETE FROM folders WHERE id = ?').run(id);
        }
    };
};

module.exports = { foldersDao };
