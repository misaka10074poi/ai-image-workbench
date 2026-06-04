const express = require('express');
const { promptsDao } = require('../db/prompts-dao');
const { mapRow } = require('../db/field-mapper');

module.exports = function(db) {
    const router = express.Router();
    const prompts = promptsDao(db);

    router.get('/recent', (req, res) => {
        try {
            const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
            const rows = db.prepare('SELECT * FROM quick_batches ORDER BY created_at DESC LIMIT ?').all(limit);
            const batches = rows.map((row) => {
                const batch = mapRow(row);
                const jobs = db.prepare('SELECT status, duration_ms FROM jobs WHERE quick_batch_id = ? ORDER BY created_at DESC').all(row.id);
                const resultRows = db.prepare(`
                    SELECT id, thumbnail_path, file_path, width, height, created_at
                    FROM results WHERE quick_batch_id = ? ORDER BY created_at DESC
                `).all(row.id).map(mapRow);
                const statusCounts = jobs.reduce((counts, job) => {
                    counts[job.status] = (counts[job.status] || 0) + 1;
                    return counts;
                }, {});
                return {
                    ...batch,
                    referenceImageIds: JSON.parse(batch.referenceImageIds || '[]'),
                    statusCounts,
                    jobCount: jobs.length,
                    completedCount: resultRows.length,
                    results: resultRows,
                    durationMs: jobs.reduce((total, job) => total + (job.duration_ms || 0), 0)
                };
            });
            res.json({ success: true, data: batches, message: '' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    router.post('/:id/promote', express.json(), (req, res) => {
        try {
            const batchRow = db.prepare('SELECT * FROM quick_batches WHERE id = ?').get(req.params.id);
            if (!batchRow) return res.status(404).json({ success: false, data: null, message: '快速批次不存在' });
            if (batchRow.promoted_prompt_id) {
                const existing = prompts.getPromptById(batchRow.promoted_prompt_id);
                return res.json({ success: true, data: existing, message: 'Already saved as a prompt' });
            }
            const { title, folderId = null, tags = [], favorite = false } = req.body || {};
            if (!String(title || '').trim()) {
                return res.status(400).json({ success: false, data: null, message: '提示词标题不能为空' });
            }
            const batch = mapRow(batchRow);
            const promote = db.transaction(() => {
                const prompt = prompts.createPrompt({
                    title: String(title).trim(),
                    content: batch.promptSnapshot,
                    folderId,
                    tags: Array.isArray(tags) ? tags : [],
                    favorite
                });
                db.prepare('UPDATE quick_batches SET promoted_prompt_id = ? WHERE id = ?').run(prompt.id, batch.id);
                db.prepare("UPDATE jobs SET prompt_id = ?, prompt_title_snapshot = ?, source_type = 'library' WHERE quick_batch_id = ?")
                    .run(prompt.id, prompt.title, batch.id);
                db.prepare("UPDATE results SET prompt_id = ?, prompt_title_snapshot = ?, source_type = 'library' WHERE quick_batch_id = ?")
                    .run(prompt.id, prompt.title, batch.id);
                return prompt;
            });
            const prompt = promote();
            res.json({ success: true, data: prompt, message: '已保存到提示词库并关联本批成图' });
        } catch (error) {
            res.status(500).json({ success: false, data: null, message: error.message });
        }
    });

    return router;
};
