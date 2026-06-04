/**
 * Convert database rows with snake_case keys to camelCase.
 * Shared utility for all DAOs.
 */

function toCamelCase(str) {
    return str.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

/**
 * Map a single DB row from snake_case to camelCase keys.
 * @param {object|null} row
 * @returns {object|null}
 */
function mapRow(row) {
    if (!row) return row;
    const result = {};
    for (const [key, value] of Object.entries(row)) {
        result[toCamelCase(key)] = value;
    }
    return result;
}

/**
 * Map an array of DB rows from snake_case to camelCase keys.
 * @param {Array<object>|null} rows
 * @returns {Array<object>}
 */
function mapRows(rows) {
    return rows ? rows.map(mapRow) : [];
}

module.exports = { mapRow, mapRows };
