const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'log') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

const logsDao = (db) => {
    return {
        addLog({ jobId = null, level, source, message, details = null }) {
            const id = generateId('log');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO logs (id, job_id, level, source, message, details, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(id, jobId, level, source, message, details, now);
            return { id, jobId, level, source, message, details, createdAt: now };
        },

        getLogsByJobId(jobId) {
            return mapRows(db.prepare('SELECT * FROM logs WHERE job_id = ? ORDER BY created_at ASC').all(jobId));
        },

        getRecentLogs({ limit = 100, level, source } = {}) {
            let sql = 'SELECT * FROM logs WHERE 1=1';
            const params = [];
            if (level) {
                sql += ' AND level = ?';
                params.push(level);
            }
            if (source) {
                sql += ' AND source = ?';
                params.push(source);
            }
            sql += ' ORDER BY created_at DESC LIMIT ?';
            params.push(limit);
            return mapRows(db.prepare(sql).all(...params));
        },

        cleanOldLogs(keepDays) {
            const cutoff = new Date(Date.now() - keepDays * 24 * 60 * 60 * 1000).toISOString();
            const result = db.prepare('DELETE FROM logs WHERE created_at < ?').run(cutoff);
            return result.changes;
        }
    };
};

module.exports = { logsDao };
