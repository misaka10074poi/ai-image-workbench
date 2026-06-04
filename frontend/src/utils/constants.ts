/**
 * 应用常量定义
 */

// API 相关
export const API_BASE_URL = 'http://localhost:3000/api';
export const DEFAULT_API_BASE = 'https://ai.t8star.cn';
export const DEFAULT_MODEL = 'gpt-image-2';

// 图片比例和质量
export const IMAGE_RATIOS = {
    '16:9': '3840x2160',
    '9:16': '2160x3840',
    '1:1': '2880x2880'
} as const;

export const IMAGE_QUALITIES = ['low', 'medium', 'high'] as const;

// 任务状态
export const JOB_STATUSES = [
    'queued',
    'running',
    'retrying',
    'succeeded',
    'failed',
    'canceled',
    'interrupted'
] as const;

// 日志级别
export const LOG_LEVELS = ['info', 'warn', 'error'] as const;

// 缩略图设置
export const THUMBNAIL_SIZES = {
    reference: { width: 300, height: 300 },
    result: { width: 400, height: 400 },
    preview: { width: 1200, height: 1200 }
} as const;

export const THUMBNAIL_QUALITY = 80;

// 文件限制
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_REFERENCE_IMAGES = 4;

// 分页设置
export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

// 队列设置
export const DEFAULT_MAX_CONCURRENCY = 3;
export const DEFAULT_MAX_RETRIES = 1;

// 日期格式
export const DATE_FORMAT = 'YYYY-MM-DD HH:mm:ss';
export const DATE_FORMAT_SHORT = 'MM-DD HH:mm';
