const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs-extra');
const { referencesDao } = require('../db/references-dao');

module.exports = function(db, appDataPath) {
    const router = express.Router();
    const references = referencesDao(db, appDataPath);

    function parseTags(value) {
        if (Array.isArray(value)) return value.map(String).map(t => t.trim()).filter(Boolean);
        if (!value) return [];
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed) return [];
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) return parsed.map(String).map(t => t.trim()).filter(Boolean);
            } catch (e) {}
            return trimmed.split(',').map(t => t.trim()).filter(Boolean);
        }
        return [];
    }

    function decodeMultipartText(value) {
        if (!value || typeof value !== 'string') return value;
        try {
            const looksMojibake = /[ÃÂÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöùúûüýþÿ]/.test(value);
            if (!looksMojibake) return value;
            const decoded = Buffer.from(value, 'latin1').toString('utf8');
            return decoded.includes('\uFFFD') ? value : decoded;
        } catch (e) {
            return value;
        }
    }

    const storage = multer.memoryStorage();
    const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

    router.get('/', (req, res) => {
        try {
            const { folderId, search, tags } = req.query;
            const filter = {};
            if (folderId) filter.folderId = folderId;
            if (search) filter.search = search;
            if (tags) filter.tags = String(tags).split(',').filter(Boolean);
            const result = references.getReferences(filter);
            res.json({ success: true, data: result, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/upload', upload.single('image'), async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ success: false, data: null, message: '请选择图片文件' });
            }

            const crypto = require('crypto');
            const hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
            const incomingTags = parseTags(decodeMultipartText(req.body.tags));
            const originalName = decodeMultipartText(req.file.originalname);
            const suppliedName = decodeMultipartText(req.body.name);
            const displayName = (suppliedName && String(suppliedName).trim()) || originalName;

            const existing = db.prepare('SELECT * FROM "references" WHERE hash = ? AND deleted_at IS NULL LIMIT 1').get(hash);
            if (existing) {
                const existingRef = references.getReferenceById(existing.id);
                const updates = {
                    tags: [...new Set([...(existingRef.tags || []), ...incomingTags])],
                    name: displayName
                };
                if (req.body.folderId !== undefined && req.body.folderId !== '') {
                    updates.folderId = req.body.folderId;
                }
                const updated = references.updateReference(existing.id, updates);
                return res.json({
                    success: true,
                    data: updated,
                    message: '该图片已存在，已返回已有记录'
                });
            }

            const id = 'ref-' + crypto.randomBytes(6).toString('hex');
            const ext = path.extname(originalName) || '.jpg';
            const destPath = path.join(appDataPath, 'references', `${id}${ext}`);
            const thumbPath = path.join(appDataPath, 'thumbnails', `ref-${id}.jpg`);

            await fs.mkdir(path.dirname(destPath), { recursive: true });
            await fs.mkdir(path.dirname(thumbPath), { recursive: true });
            await fs.writeFile(destPath, req.file.buffer);

            let width = 0;
            let height = 0;
            try {
                const sharp = require('sharp');
                const metadata = await sharp(req.file.buffer).metadata();
                width = metadata.width || 0;
                height = metadata.height || 0;
            } catch (e) {}

            try {
                const sharp = require('sharp');
                await sharp(req.file.buffer)
                    .resize(300, 300, { fit: 'cover' })
                    .jpeg({ quality: 80 })
                    .toFile(thumbPath);
            } catch (e) {
                await fs.writeFile(thumbPath, req.file.buffer);
            }

            const now = new Date().toISOString();
            const folderId = req.body.folderId || null;
            const stmt = db.prepare(`
                INSERT INTO "references" (id, name, file_path, thumbnail_path, folder_id, tags, width, height, byte_length, hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            stmt.run(id, displayName, destPath, thumbPath, folderId, JSON.stringify(incomingTags), width, height, req.file.size, hash, now);

            const result = references.getReferenceById(id);
            res.json({ success: true, data: result, message: '上传成功' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/batch', express.json(), (req, res) => {
        try {
            const { ids, folderId, addTags = [], removeTags = [] } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ success: false, data: null, message: 'ids 不能为空' });
            }
            const result = references.batchUpdate(ids, { folderId, addTags, removeTags });
            res.json({ success: true, data: result, message: `已更新 ${result.length} 张参考图` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.put('/:id', express.json(), (req, res) => {
        try {
            const { name, folderId, tags } = req.body;
            const result = references.updateReference(req.params.id, { name, folderId, tags });
            res.json({ success: true, data: result, message: '更新成功' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.delete('/batch', express.json(), (req, res) => {
        try {
            const { ids } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ success: false, data: null, message: 'ids 不能为空' });
            }
            const count = references.batchDelete(ids);
            res.json({ success: true, data: { deleted: count }, message: `已删除 ${count} 张参考图` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.delete('/:id', (req, res) => {
        try {
            const deleted = references.deleteReference(req.params.id);
            if (!deleted) return res.status(404).json({ success: false, data: null, message: '参考图不存在' });
            res.json({ success: true, data: null, message: '删除成功' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
