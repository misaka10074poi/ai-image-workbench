const settingsDao = (db) => {
    return {
        getSetting(key) {
            const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
            if (!row) return null;
            return JSON.parse(row.value);
        },

        setSetting(key, value) {
            const valueStr = JSON.stringify(value);
            const existing = db.prepare('SELECT key FROM settings WHERE key = ?').get(key);
            if (existing) {
                db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(valueStr, key);
            } else {
                db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(key, valueStr);
            }
        },

        getAllSettings() {
            const rows = db.prepare('SELECT * FROM settings').all();
            const result = {};
            for (const row of rows) {
                result[row.key] = JSON.parse(row.value);
            }
            return result;
        }
    };
};

module.exports = { settingsDao };
