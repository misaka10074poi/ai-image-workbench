const express = require('express');
const { keysDao } = require('../db/keys-dao');

module.exports = function(db) {
    const router = express.Router();
    const keys = keysDao(db);

    // 获取所有 Key
    router.get('/', (req, res) => {
        try {
            const data = keys.getKeys();
            const reveal = req.query.reveal === '1' || req.query.reveal === 'true';
            const safeData = data.map(k => ({
                ...k,
                keyValue: reveal || !k.keyValue ? k.keyValue : `${k.keyValue.substring(0, 5)}****${k.keyValue.substring(k.keyValue.length - 5)}`
            }));
            res.json({ success: true, data: safeData, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 添加 Key
    router.post('/', express.json(), (req, res) => {
        try {
            const { name, keyValue, enabled = true } = req.body;
            if (!keyValue) return res.status(400).json({ success: false, data: null, message: 'keyValue 不能为空' });
            const data = keys.addKey({ name: name || '默认', keyValue, enabled });
            res.json({ success: true, data, message: 'Key 已添加' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 更新 Key
    router.put('/:id', express.json(), (req, res) => {
        try {
            const { name, enabled } = req.body;
            const data = keys.updateKey(req.params.id, { name, enabled });
            res.json({ success: true, data, message: 'Key 已更新' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 删除 Key
    router.delete('/:id', (req, res) => {
        try {
            keys.deleteKey(req.params.id);
            res.json({ success: true, data: null, message: 'Key 已删除' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 测试单个 Key（调用 /v1/models）
    router.post('/:id/test', (req, res) => {
        try {
            const key = keys.getKeyById(req.params.id);
            if (!key) return res.status(404).json({ success: false, data: null, message: 'Key 不存在' });
            
            // 读取 API 配置
            const settingsRow = db.prepare("SELECT value FROM settings WHERE key = 'apiServices'").get();
            const apiServices = settingsRow ? JSON.parse(settingsRow.value) : [{ apiBase: 'https://ai.t8star.cn' }];
            const apiBase = apiServices[0]?.apiBase || 'https://ai.t8star.cn';
            
            const axios = require('axios');
            axios.get(`${apiBase}/v1/models`, {
                headers: { 'Authorization': `Bearer ${key.keyValue}` },
                timeout: 10000
            }).then(response => {
                const hasModel = response.data.data && response.data.data.some(m => m.id === 'gpt-image-2');
                keys.updateKeyLastUsed(req.params.id);
                res.json({ success: true, data: { hasModel, models: response.data.data }, message: hasModel ? 'API 测试通过' : '未找到 gpt-image-2 模型' });
            }).catch(error => {
                keys.updateKeyLastUsed(req.params.id, error.message);
                res.json({ success: false, data: null, message: `API 测试失败：${error.message}` });
            });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
