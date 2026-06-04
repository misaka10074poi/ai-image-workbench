const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'job') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

const jobsDao = (db) => {
    return {
        createJob({ promptId = null, promptSnapshot, promptTitleSnapshot = '', referenceImageIds = [], ratio, size, model = 'gpt-image-2', quality = 'medium', maxRetries = 1, keyId = null, sourceType = 'library', quickBatchId = null }) {
            const id = generateId('job');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO jobs (id, prompt_id, prompt_snapshot, prompt_title_snapshot, reference_image_ids, ratio, size, model, quality, status, attempt, max_retries, key_id, created_at, source_type, quick_batch_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?, ?)
            `).run(id, promptId, promptSnapshot, promptTitleSnapshot, JSON.stringify(referenceImageIds), ratio, size, model, quality, maxRetries, keyId, now, sourceType, quickBatchId);
            return this.getJobById(id);
        },

        createJobsBatch(jobRequests) {
            const results = [];
            const now = new Date().toISOString();
            const stmt = db.prepare(`
                INSERT INTO jobs (id, prompt_id, prompt_snapshot, prompt_title_snapshot, reference_image_ids, ratio, size, model, quality, status, attempt, max_retries, created_at, source_type, quick_batch_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?)
            `);
            for (const req of jobRequests) {
                const id = generateId('job');
                stmt.run(id, req.promptId || null, req.promptSnapshot, req.promptTitleSnapshot || '', JSON.stringify(req.referenceImageIds || []), req.ratio, req.size, req.model || 'gpt-image-2', req.quality || 'medium', req.maxRetries ?? 1, now, req.sourceType || 'library', req.quickBatchId || null);
                results.push(this.getJobById(id));
            }
            return results;
        },

        getJobs({ status, promptId, referenceImageId, dateFrom, dateTo, includeArchived = false } = {}) {
            let sql = 'SELECT * FROM jobs WHERE 1=1';
            const params = [];
            if (!includeArchived) sql += ' AND archived_at IS NULL';
            if (status && status.length > 0) {
                sql += ` AND status IN (${status.map(() => '?').join(',')})`;
                params.push(...status);
            }
            if (promptId) { sql += ' AND prompt_id = ?'; params.push(promptId); }
            if (dateFrom) { sql += ' AND created_at >= ?'; params.push(dateFrom); }
            if (dateTo) { sql += ' AND created_at <= ?'; params.push(dateTo); }
            sql += ' ORDER BY created_at DESC';
            return mapRows(db.prepare(sql).all(...params)).map(r => ({
                ...r,
                referenceImageIds: JSON.parse(r.referenceImageIds || '[]')
            }));
        },

        getJobById(id) {
            const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
            if (!row) return undefined;
            const mapped = mapRow(row);
            return { ...mapped, referenceImageIds: JSON.parse(mapped.referenceImageIds || '[]') };
        },

        updateJob(id, updates) {
            const fields = [];
            const params = [];
            if (updates.status !== undefined) { fields.push('status = ?'); params.push(updates.status); }
            if (updates.attempt !== undefined) { fields.push('attempt = ?'); params.push(updates.attempt); }
            if (updates.keyId !== undefined) { fields.push('key_id = ?'); params.push(updates.keyId); }
            if (updates.startedAt !== undefined) { fields.push('started_at = ?'); params.push(updates.startedAt); }
            if (updates.completedAt !== undefined) { fields.push('completed_at = ?'); params.push(updates.completedAt); }
            if (updates.durationMs !== undefined) { fields.push('duration_ms = ?'); params.push(updates.durationMs); }
            if (updates.error !== undefined) { fields.push('error = ?'); params.push(updates.error); }
            if (updates.resultImageId !== undefined) { fields.push('result_image_id = ?'); params.push(updates.resultImageId); }
            params.push(id);
            if (fields.length > 0) {
                db.prepare(`UPDATE jobs SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            }
            return this.getJobById(id);
        },

        getQueuedJobs() {
            return mapRows(db.prepare("SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC").all()).map(r => ({
                ...r,
                referenceImageIds: JSON.parse(r.referenceImageIds || '[]')
            }));
        },

        getRunningJobs() {
            return mapRows(db.prepare("SELECT * FROM jobs WHERE status IN ('running', 'retrying')").all()).map(r => ({
                ...r,
                referenceImageIds: JSON.parse(r.referenceImageIds || '[]')
            }));
        },

        getFailedJobs() {
            return mapRows(db.prepare("SELECT * FROM jobs WHERE status = 'failed' ORDER BY created_at DESC").all()).map(r => ({
                ...r,
                referenceImageIds: JSON.parse(r.referenceImageIds || '[]')
            }));
        },

        archiveCompletedJobs(ids) {
            const now = new Date().toISOString();
            let sql = "UPDATE jobs SET archived_at = ? WHERE status IN ('succeeded', 'failed', 'canceled', 'interrupted')";
            const params = [now];
            if (ids && ids.length > 0) {
                sql += ` AND id IN (${ids.map(() => '?').join(',')})`;
                params.push(...ids);
            }
            return db.prepare(sql).run(...params).changes;
        }
    };
};

module.exports = { jobsDao };
