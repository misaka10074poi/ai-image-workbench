const express = require('express');
const { resultsDao } = require('../db/results-dao');
const fs = require('fs');
const path = require('path');

module.exports = function(db, appDataPath) {
    const router = express.Router();
    const results = resultsDao(db, appDataPath);

    // 获取所有结果图
    router.get('/', (req, res) => {
        try {
            const { promptId, search, tags, folderId } = req.query;
            const filter = {};
            if (promptId) filter.promptId = promptId;
            if (folderId) filter.folderId = folderId;
            if (search) filter.search = search;
            if (tags) filter.tags = String(tags).split(',').filter(Boolean);
            const data = results.getResults(filter);
            res.json({ success: true, data, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 获取单个结果图
    router.get('/:id', (req, res) => {
        try {
            const data = results.getResultById(req.params.id);
            if (!data) return res.status(404).json({ success: false, data: null, message: '结果图不存在' });
            res.json({ success: true, data, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 添加标签
    router.post('/batch', express.json(), (req, res) => {
        try {
            const { ids, folderId, addTags = [], removeTags = [], favorite } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ success: false, data: null, message: 'ids 不能为空' });
            }
            const data = results.batchUpdate(ids, { folderId, addTags, removeTags, favorite });
            res.json({ success: true, data, message: `已更新 ${data.length} 张结果图` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.put('/:id', express.json(), (req, res) => {
        try {
            const data = results.updateResult(req.params.id, req.body || {});
            if (!data) return res.status(404).json({ success: false, data: null, message: '结果图不存在' });
            res.json({ success: true, data, message: '结果信息已更新' });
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
            const count = results.batchDelete(ids);
            res.json({ success: true, data: { deleted: count }, message: `已删除 ${count} 张结果图` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.delete('/:id', (req, res) => {
        try {
            const deleted = results.deleteResult(req.params.id);
            if (!deleted) return res.status(404).json({ success: false, data: null, message: '结果图不存在' });
            res.json({ success: true, data: null, message: '结果图已删除' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 添加标签
    router.post('/:id/tags', express.json(), (req, res) => {
        try {
            const { tags } = req.body;
            if (!Array.isArray(tags)) return res.status(400).json({ success: false, data: null, message: 'tags 必须是数组' });
            const data = results.addTags(req.params.id, tags);
            res.json({ success: true, data, message: '标签已添加' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 移除标签
    router.delete('/:id/tags', express.json(), (req, res) => {
        try {
            const { tags } = req.body;
            if (!Array.isArray(tags)) return res.status(400).json({ success: false, data: null, message: 'tags 必须是数组' });
            const data = results.removeTags(req.params.id, tags);
            res.json({ success: true, data, message: '标签已移除' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 定位本地文件（Windows）
    router.post('/:id/locate', (req, res) => {
        try {
            const result = results.getResultById(req.params.id);
            if (!result) return res.status(404).json({ success: false, data: null, message: '结果图不存在' });
            // 返回文件路径，前端调用 explrorer.exe /select,"路径"
            res.json({ success: true, data: { filePath: result.filePath }, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
