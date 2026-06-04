const express = require('express');
const { promptsDao } = require('../db/prompts-dao');

module.exports = function(db) {
    const router = express.Router();
    const prompts = promptsDao(db);

    // 获取所有提示词
    router.get('/', (req, res) => {
        try {
            const { folderId, search, tags } = req.query;
            const filter = {};
            if (folderId) filter.folderId = folderId;
            if (search) filter.search = search;
            if (tags) filter.tags = String(tags).split(',').filter(Boolean);
            const result = prompts.getPrompts(filter);
            res.json({ success: true, data: result, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 创建提示词
    router.post('/', express.json(), (req, res) => {
        try {
            const { title, content, folderId, tags = [], favorite = false } = req.body;
            if (!title || !content) {
                return res.status(400).json({ success: false, data: null, message: 'title 和 content 不能为空' });
            }
            const result = prompts.createPrompt({ title, content, folderId, tags, favorite });
            res.json({ success: true, data: result, message: '提示词已创建' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 更新提示词
    router.put('/:id', express.json(), (req, res) => {
        try {
            const { title, content, folderId, tags, favorite } = req.body;
            const result = prompts.updatePrompt(req.params.id, { title, content, folderId, tags, favorite });
            res.json({ success: true, data: result, message: '提示词已更新' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 软删除提示词
    router.post('/batch', express.json(), (req, res) => {
        try {
            const { ids, folderId, addTags = [], removeTags = [], favorite } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ success: false, data: null, message: 'ids 不能为空' });
            }
            const result = prompts.batchUpdate(ids, { folderId, addTags, removeTags, favorite });
            res.json({ success: true, data: result, message: `已更新 ${result.length} 个提示词` });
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
            const count = prompts.batchDelete(ids);
            res.json({ success: true, data: { deleted: count }, message: `已删除 ${count} 个提示词` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 软删除提示词
    router.delete('/:id', (req, res) => {
        try {
            prompts.deletePrompt(req.params.id);
            res.json({ success: true, data: null, message: '提示词已删除' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
