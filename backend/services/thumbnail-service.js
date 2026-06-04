const path = require('path');
const fs = require('fs-extra');

class ThumbnailService {
    constructor(appDataPath) {
        this.appDataPath = appDataPath;
        this._sharp = null;
    }

    _getSharp() {
        if (!this._sharp) {
            try { this._sharp = require('sharp'); }
            catch(e) { this._sharp = null; }
        }
        return this._sharp;
    }

    async generateThumbnail(sourcePathOrBuffer, thumbnailPath, options = {}) {
        const sharp = this._getSharp();
        if (!sharp) {
            // Fallback: copy source as thumbnail
            await fs.ensureDir(path.dirname(thumbnailPath));
            if (Buffer.isBuffer(sourcePathOrBuffer)) {
                await fs.writeFile(thumbnailPath, sourcePathOrBuffer);
            } else {
                await fs.copy(sourcePathOrBuffer, thumbnailPath);
            }
            return thumbnailPath;
        }

        await fs.ensureDir(path.dirname(thumbnailPath));
        const pipeline = sharp(sourcePathOrBuffer)
            .resize(options.width || 400, options.height || 400, {
                fit: options.fit || 'inside',
                withoutEnlargement: true
            });
        
        if (options.format === 'png') {
            await pipeline.png({ quality: options.quality || 80 }).toFile(thumbnailPath);
        } else {
            await pipeline.jpeg({ quality: options.quality || 80 }).toFile(thumbnailPath);
        }
        return thumbnailPath;
    }

    async getImageMetadata(sourcePathOrBuffer) {
        const sharp = this._getSharp();
        if (!sharp) return { width: 0, height: 0 };
        try {
            const metadata = await sharp(sourcePathOrBuffer).metadata();
            return { width: metadata.width || 0, height: metadata.height || 0 };
        } catch (e) {
            return { width: 0, height: 0 };
        }
    }
}

module.exports = { ThumbnailService };
