const crypto = require('crypto');
const { mapRow, mapRows } = require('./field-mapper');

function generateId(prefix = 'key') {
    return prefix + '-' + crypto.randomBytes(6).toString('hex');
}

const keysDao = (db) => {
    return {
        addKey({ name, keyValue, enabled = true }) {
            const id = generateId('key');
            const now = new Date().toISOString();
            db.prepare(`
                INSERT INTO keys (id, name, key_value, enabled, created_at)
                VALUES (?, ?, ?, ?, ?)
            `).run(id, name, keyValue, enabled ? 1 : 0, now);
            return this.getKeyById(id);
        },

        getKeys() {
            return db.prepare('SELECT * FROM keys ORDER BY created_at DESC').all()
                .map(r => {
                    const mapped = mapRow(r);
                    return { ...mapped, enabled: mapped.enabled === 1, busy: false };
                });
        },

        getKeyById(id) {
            const r = db.prepare('SELECT * FROM keys WHERE id = ?').get(id);
            if (!r) return undefined;
            const mapped = mapRow(r);
            return { ...mapped, enabled: mapped.enabled === 1, busy: false };
        },

        updateKey(id, { name, enabled, lastUsedAt, lastError }) {
            const fields = [];
            const params = [];
            if (name !== undefined) { fields.push('name = ?'); params.push(name); }
            if (enabled !== undefined) { fields.push('enabled = ?'); params.push(enabled ? 1 : 0); }
            if (lastUsedAt !== undefined) { fields.push('last_used_at = ?'); params.push(lastUsedAt); }
            if (lastError !== undefined) { fields.push('last_error = ?'); params.push(lastError); }
            params.push(id);
            if (fields.length > 0) {
                db.prepare(`UPDATE keys SET ${fields.join(', ')} WHERE id = ?`).run(...params);
            }
            return this.getKeyById(id);
        },

        deleteKey(id) {
            db.prepare('DELETE FROM keys WHERE id = ?').run(id);
        },

        getEnabledKeys() {
            // Bug B fix: SQLite does not support NULLS LAST, use COALESCE instead
            return db.prepare('SELECT * FROM keys WHERE enabled = 1 ORDER BY COALESCE(last_used_at, \'9999-12-31\') ASC').all()
                .map(r => {
                    const mapped = mapRow(r);
                    return { ...mapped, enabled: true, busy: false };
                });
        },

        updateKeyLastUsed(id, lastError = null) {
            const now = new Date().toISOString();
            if (lastError) {
                db.prepare('UPDATE keys SET last_used_at = ?, last_error = ? WHERE id = ?').run(now, lastError, id);
            } else {
                db.prepare('UPDATE keys SET last_used_at = ?, last_error = NULL WHERE id = ?').run(now, id);
            }
        }
    };
};

module.exports = { keysDao };
