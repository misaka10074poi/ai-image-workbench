const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'result') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

const resultsDao = (db, appDataPath) => {
    return {
        createResult({ filePath, thumbnailPath, promptId, jobId, promptSnapshot, promptTitleSnapshot = '', referenceImageIds = [], referenceSnapshots = [], tags = [], folderId = null, ratio, width, height, model = 'gpt-image-2', quality = 'medium', remoteUrl = null, attemptCount = 1, favorite = false, note = '' }) {
            const id = generateId('result');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO results (id, file_path, thumbnail_path, prompt_id, job_id, prompt_snapshot, prompt_title_snapshot, reference_image_ids, reference_snapshots, tags, folder_id, ratio, width, height, model, quality, remote_url, created_at, duration_ms, attempt_count, favorite, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
            `).run(id, filePath, thumbnailPath, promptId, jobId, promptSnapshot, promptTitleSnapshot, JSON.stringify(referenceImageIds), JSON.stringify(referenceSnapshots), JSON.stringify(tags), folderId, ratio, width, height, model, quality, remoteUrl, now, attemptCount, favorite ? 1 : 0, note);
            return this.getResultById(id);
        },

        getResults({ promptId, tags, search, folderId } = {}) {
            let sql = 'SELECT results.*, quick_batches.title AS quick_batch_title FROM results LEFT JOIN quick_batches ON quick_batches.id = results.quick_batch_id WHERE 1=1';
            const params = [];
            if (promptId) { sql += ' AND results.prompt_id = ?'; params.push(promptId); }
            if (folderId) { sql += ' AND results.folder_id = ?'; params.push(folderId); }
            if (tags && tags.length > 0) {
                sql += ` AND (${tags.map(() => 'results.tags LIKE ?').join(' AND ')})`;
                tags.forEach(tag => params.push(`%"${tag}"%`));
            }
            if (search) { sql += ' AND (results.prompt_snapshot LIKE ? OR results.prompt_title_snapshot LIKE ? OR quick_batches.title LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
            sql += ' ORDER BY results.created_at DESC';
            return mapRows(db.prepare(sql).all(...params)).map(r => ({
                ...r,
                referenceImageIds: JSON.parse(r.referenceImageIds || '[]'),
                referenceSnapshots: JSON.parse(r.referenceSnapshots || '[]'),
                tags: JSON.parse(r.tags || '[]'),
                favorite: Boolean(r.favorite)
            }));
        },

        getResultById(id) {
            const row = db.prepare('SELECT results.*, quick_batches.title AS quick_batch_title FROM results LEFT JOIN quick_batches ON quick_batches.id = results.quick_batch_id WHERE results.id = ?').get(id);
            if (!row) return undefined;
            const mapped = mapRow(row);
            return {
                ...mapped,
                referenceImageIds: JSON.parse(mapped.referenceImageIds || '[]'),
                referenceSnapshots: JSON.parse(mapped.referenceSnapshots || '[]'),
                tags: JSON.parse(mapped.tags || '[]'),
                favorite: Boolean(mapped.favorite)
            };
        },

        updateResult(id, { tags, referenceSnapshots, folderId, favorite, note }) {
            const fields = [];
            const params = [];
            if (tags !== undefined) { fields.push('tags = ?'); params.push(JSON.stringify(tags)); }
            if (referenceSnapshots !== undefined) { fields.push('reference_snapshots = ?'); params.push(JSON.stringify(referenceSnapshots)); }
            if (folderId !== undefined) { fields.push('folder_id = ?'); params.push(folderId); }
            if (favorite !== undefined) { fields.push('favorite = ?'); params.push(favorite ? 1 : 0); }
            if (note !== undefined) { fields.push('note = ?'); params.push(note); }
            params.push(id);
            if (fields.length > 0) {
                db.prepare(`UPDATE results SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            }
            return this.getResultById(id);
        },

        deleteResult(id) {
            const result = this.getResultById(id);
            if (!result) return false;
            for (const filePath of [result.filePath, result.thumbnailPath]) {
                if (!filePath) continue;
                try { require('fs').unlinkSync(filePath); } catch (error) {
                    if (error.code !== 'ENOENT') throw error;
                }
            }
            db.prepare('DELETE FROM results WHERE id = ?').run(id);
            db.prepare('UPDATE jobs SET result_image_id = NULL WHERE result_image_id = ?').run(id);
            return true;
        },

        addTags(id, tagsToAdd) {
            const result = this.getResultById(id);
            if (!result) return undefined;
            const newTags = [...new Set([...result.tags, ...tagsToAdd])];
            return this.updateResult(id, { tags: newTags });
        },

        removeTags(id, tagsToRemove) {
            const result = this.getResultById(id);
            if (!result) return undefined;
            const newTags = result.tags.filter(t => !tagsToRemove.includes(t));
            return this.updateResult(id, { tags: newTags });
        },

        batchUpdate(ids, { folderId, addTags = [], removeTags = [], favorite }) {
            const updated = [];
            for (const id of ids) {
                const result = this.getResultById(id);
                if (!result) continue;
                let tags = result.tags || [];
                if (addTags.length > 0) tags = [...new Set([...tags, ...addTags])];
                if (removeTags.length > 0) tags = tags.filter(tag => !removeTags.includes(tag));
                const updates = { tags };
                if (folderId !== undefined) updates.folderId = folderId;
                if (favorite !== undefined) updates.favorite = favorite;
                updated.push(this.updateResult(id, updates));
            }
            return updated;
        },

        batchDelete(ids) {
            let count = 0;
            for (const id of ids) {
                if (this.deleteResult(id)) count++;
            }
            return count;
        }
    };
};

module.exports = { resultsDao };
