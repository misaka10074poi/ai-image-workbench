const express = require('express');
const { logsDao } = require('../db/logs-dao');

module.exports = function(db) {
    const router = express.Router();
    const logs = logsDao(db);

    // 获取日志（支持按 jobId 过滤）
    router.get('/', (req, res) => {
        try {
            const { jobId, level, source } = req.query;
            const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 200));
            let data;
            if (jobId) {
                data = logs.getLogsByJobId(jobId);
            } else {
                data = logs.getRecentLogs({ limit, level, source });
            }
            res.json({ success: true, data, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    // 清理旧日志
    router.delete('/cleanup', (req, res) => {
        try {
            const { keepDays = 30 } = req.query;
            const deleted = logs.cleanOldLogs(parseInt(keepDays));
            res.json({ success: true, data: { deleted }, message: `已清理 ${deleted} 条旧日志` });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
