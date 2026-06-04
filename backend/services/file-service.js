const fs = require('fs-extra');
const path = require('path');
const crypto = require('crypto');

class FileService {
    constructor(appDataPath) {
        this.appDataPath = appDataPath;
    }

    async ensureDir(dirPath) {
        await fs.ensureDir(dirPath);
    }

    async copyFile(src, dest) {
        await fs.ensureDir(path.dirname(dest));
        await fs.copy(src, dest);
    }

    async writeFile(dest, buffer) {
        await fs.ensureDir(path.dirname(dest));
        await fs.writeFile(dest, buffer);
    }

    calcFileHash(filePath) {
        const content = fs.readFileSync(filePath);
        return crypto.createHash('sha256').update(content).digest('hex');
    }

    calcBufferHash(buffer) {
        return crypto.createHash('sha256').update(buffer).digest('hex');
    }

    deleteFile(filePath) {
        try { fs.unlinkSync(filePath); } catch(e) { /* ignore */ }
    }

    getReferencesDir() { return path.join(this.appDataPath, 'references'); }
    getResultsDir() { return path.join(this.appDataPath, 'results'); }
    getThumbnailsDir() { return path.join(this.appDataPath, 'thumbnails'); }
}

module.exports = { FileService };
