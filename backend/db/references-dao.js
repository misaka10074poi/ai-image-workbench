const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'ref') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

function calcFileHash(filePath) {
    const content = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(content).digest('hex');
}

const referencesDao = (db, appDataPath) => {
    return {
        createReference({ name, filePath, folderId = null, tags = [] }) {
            const id = generateId('ref');
            const now = new Date().toISOString();
            const hash = calcFileHash(filePath);
            const fileName = path.basename(filePath);
            const ext = path.extname(fileName) || '.jpg';
            const destPath = path.join(appDataPath, 'references', `${id}${ext}`);
            const thumbPath = path.join(appDataPath, 'thumbnails', `ref-${id}.jpg`);

            // Copy file to app-data/references/
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.mkdirSync(path.dirname(thumbPath), { recursive: true });
            fs.copyFileSync(filePath, destPath);

            // Get image dimensions (simplified - store 0,0 for now, thumbnail service will update)
            const stat = fs.statSync(destPath);

            const stmt = db.prepare(`
                INSERT INTO "references" (id, name, file_path, thumbnail_path, folder_id, tags, width, height, byte_length, hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
            `);
            stmt.run(id, name, destPath, thumbPath, folderId, JSON.stringify(tags), stat.size, hash, now);
            return this.getReferenceById(id);
        },

        getReferences({ folderId, tags, search, includeDeleted = false } = {}) {
            let sql = 'SELECT * FROM "references" WHERE 1=1';
            const params = [];
            if (!includeDeleted) sql += " AND deleted_at IS NULL";
            if (folderId) { sql += ' AND folder_id = ?'; params.push(folderId); }
            if (tags && tags.length > 0) {
                sql += ` AND (${tags.map(() => 'tags LIKE ?').join(' AND ')})`;
                tags.forEach(tag => params.push(`%"${tag}"%`));
            }
            if (search) { sql += ' AND name LIKE ?'; params.push(`%${search}%`); }
            sql += ' ORDER BY created_at DESC';
            const rows = db.prepare(sql).all(...params);
            return mapRows(rows).map(r => ({
                ...r,
                tags: JSON.parse(r.tags || '[]')
            }));
        },

        getReferenceById(id) {
            const row = db.prepare('SELECT * FROM "references" WHERE id = ?').get(id);
            if (!row) return undefined;
            const mapped = mapRow(row);
            return { ...mapped, tags: JSON.parse(mapped.tags || '[]') };
        },

        updateReference(id, { name, folderId, tags }) {
            const fields = [];
            const params = [];
            if (name !== undefined) { fields.push('name = ?'); params.push(name); }
            if (folderId !== undefined) { fields.push('folder_id = ?'); params.push(folderId); }
            if (tags !== undefined) { fields.push('tags = ?'); params.push(JSON.stringify(tags)); }
            params.push(id);
            if (fields.length > 0) {
                db.prepare(`UPDATE "references" SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            }
            return this.getReferenceById(id);
        },

        deleteReference(id) {
            const now = new Date().toISOString();
            const result = db.prepare('UPDATE "references" SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, id);
            return result.changes > 0;
        },

        permanentDeleteReference(id) {
            const ref = this.getReferenceById(id);
            if (ref) {
                try { fs.unlinkSync(ref.filePath); } catch(e) {}
                try { fs.unlinkSync(ref.thumbnailPath); } catch(e) {}
            }
            db.prepare('DELETE FROM "references" WHERE id = ?').run(id);
        },

        checkDuplicateByHash(hash) {
            const row = db.prepare('SELECT * FROM "references" WHERE hash = ? AND deleted_at IS NULL LIMIT 1').get(hash);
            return row ? mapRow(row) : undefined;
        },

        calculateFileHash(filePath) {
            return calcFileHash(filePath);
        },

        batchUpdate(ids, { folderId, addTags = [], removeTags = [] }) {
            const updated = [];
            for (const id of ids) {
                const ref = this.getReferenceById(id);
                if (!ref) continue;
                let tags = ref.tags || [];
                if (addTags.length > 0) tags = [...new Set([...tags, ...addTags])];
                if (removeTags.length > 0) tags = tags.filter(tag => !removeTags.includes(tag));
                const updates = { tags };
                if (folderId !== undefined) updates.folderId = folderId;
                updated.push(this.updateReference(id, updates));
            }
            return updated;
        },

        batchDelete(ids) {
            let count = 0;
            for (const id of ids) {
                if (this.deleteReference(id)) count++;
            }
            return count;
        }
    };
};

module.exports = { referencesDao };
