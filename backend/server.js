const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');
const { initDatabase } = require('./db/database');
const { initQueueManager } = require('./services/queue-manager');

const app = express();
const PORT = 3000;

// 获取应用数据目录
const appDataPath = process.env.APP_DATA_PATH || path.join(__dirname, '../app-data');

// 中间件配置
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// 静态文件服务（提供 app-data/ 目录的访问）
app.use('/app-data', express.static(appDataPath));

// 请求日志中间件
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
    });
    next();
});

// 初始化数据库
let db;
try {
    db = initDatabase(appDataPath);
    console.log('Database initialized successfully');
} catch (error) {
    console.error('Failed to initialize database:', error);
    process.exit(1);
}

// 初始化队列调度器
let queueManager;
try {
    queueManager = initQueueManager(db, appDataPath);
    console.log('Queue manager initialized successfully');
    const autoStartRow = db.prepare("SELECT value FROM settings WHERE key = 'autoStartQueue'").get();
    if (autoStartRow && JSON.parse(autoStartRow.value)) {
        setTimeout(() => queueManager.start(), 500);
    }
} catch (error) {
    console.error('Failed to initialize queue manager:', error);
}

// 注册 API 路由
const promptsRouter = require('./api/prompts');
const referencesRouter = require('./api/references');
const jobsRouter = require('./api/jobs');
const resultsRouter = require('./api/results');
const logsRouter = require('./api/logs');
const keysRouter = require('./api/keys');
const settingsRouter = require('./api/settings');
const foldersRouter = require('./api/folders');
const quickBatchesRouter = require('./api/quick-batches');

app.use('/api/prompts', promptsRouter(db));
app.use('/api/references', referencesRouter(db, appDataPath));
app.use('/api/jobs', jobsRouter(db, queueManager, appDataPath));
app.use('/api/results', resultsRouter(db, appDataPath));
app.use('/api/logs', logsRouter(db));
app.use('/api/keys', keysRouter(db));
app.use('/api/settings', settingsRouter(db, appDataPath));
app.use('/api/folders', foldersRouter(db));
app.use('/api/quick-batches', quickBatchesRouter(db));

// 健康检查接口
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        data: {
            status: 'ok',
            timestamp: new Date().toISOString(),
            appDataPath: appDataPath
        }
    });
});

// 错误处理中间件
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        success: false,
        message: err.message || 'Internal server error',
        data: null
    });
});

// 404 处理
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Cannot ${req.method} ${req.originalUrl}`,
        data: null
    });
});

// 启动服务器
app.listen(PORT, () => {
    console.log(`Express server is running on http://localhost:${PORT}`);
    console.log(`App data path: ${appDataPath}`);
});

// 优雅退出处理
process.on('SIGINT', () => {
    console.log('Shutting down server...');
    if (queueManager) {
        queueManager.pause();
    }
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('Shutting down server...');
    if (queueManager) {
        queueManager.pause();
    }
    process.exit(0);
});

module.exports = app;
