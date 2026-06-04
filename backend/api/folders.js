const express = require('express');
const { foldersDao } = require('../db/folders-dao');

module.exports = function(db) {
    const router = express.Router();
    const folders = foldersDao(db);

    router.get('/', (req, res) => {
        try {
            const data = folders.getFolders({ type: req.query.type });
            res.json({ success: true, data, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/', express.json(), (req, res) => {
        try {
            const { name, parentId = null, type } = req.body;
            if (!name || !type) {
                return res.status(400).json({ success: false, data: null, message: 'name 和 type 不能为空' });
            }
            if (!['prompt', 'reference', 'result'].includes(type)) {
                return res.status(400).json({ success: false, data: null, message: 'type 必须是 prompt/reference/result' });
            }
            const data = folders.createFolder({ name, parentId, type });
            res.json({ success: true, data, message: '分组已创建' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.put('/:id', express.json(), (req, res) => {
        try {
            const data = folders.updateFolder(req.params.id, req.body);
            if (!data) return res.status(404).json({ success: false, data: null, message: '分组不存在' });
            res.json({ success: true, data, message: '分组已更新' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.delete('/:id', (req, res) => {
        try {
            folders.deleteFolder(req.params.id);
            res.json({ success: true, data: null, message: '分组已删除，组内项目已移到未分组' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
