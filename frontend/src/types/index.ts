/**
 * 统一导出所有类型定义
 */

export type JobStatus = 'queued' | 'running' | 'retrying' | 'succeeded' | 'failed' | 'canceled' | 'interrupted';
export type LogLevel = 'info' | 'warn' | 'error';
export type ImageRatio = '16:9' | '9:16' | '1:1';
export type ImageSize = '3840x2160' | '2160x3840' | '2880x2880';

export interface Prompt {
    id: string;
    title: string;
    content: string;
    folderId: string | null;
    tags: string[];
    favorite: boolean;
    createdAt: string;
    updatedAt: string;
    deletedAt?: string | null;
}

export interface ReferenceImage {
    id: string;
    name: string;
    filePath: string;
    thumbnailPath: string;
    folderId: string | null;
    tags: string[];
    width: number;
    height: number;
    byteLength: number;
    hash: string;
    createdAt: string;
    deletedAt?: string | null;
}

export interface ReferenceSnapshot {
    id: string;
    name: string;
    thumbnail: string;
}

export interface Job {
    id: string;
    promptId: string | null;
    promptSnapshot: string;
    promptTitleSnapshot: string;
    referenceImageIds: string[];
    ratio: ImageRatio;
    size: ImageSize;
    model: string;
    quality: string;
    status: JobStatus;
    attempt: number;
    maxRetries: number;
    keyId: string | null;
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
    durationMs: number | null;
    error: string | null;
    resultImageId: string | null;
    archivedAt: string | null;
    sourceType?: 'library' | 'quick';
    quickBatchId?: string | null;
}

export interface ResultImage {
    id: string;
    filePath: string;
    thumbnailPath: string;
    promptId: string | null;
    jobId: string;
    promptSnapshot: string;
    promptTitleSnapshot: string;
    referenceImageIds: string[];
    referenceSnapshots: ReferenceSnapshot[];
    tags: string[];
    folderId: string | null;
    ratio: ImageRatio;
    width: number;
    height: number;
    model: string;
    quality: string;
    remoteUrl: string | null;
    createdAt: string;
    durationMs: number;
    attemptCount: number;
    favorite: boolean;
    note: string;
    sourceType?: 'library' | 'quick';
    quickBatchId?: string | null;
    quickBatchTitle?: string | null;
}

export interface QuickBatch {
    id: string;
    title: string;
    promptSnapshot: string;
    referenceImageIds: string[];
    ratio: ImageRatio;
    size: ImageSize;
    quality: string;
    repeatCount: number;
    createdAt: string;
    promotedPromptId: string | null;
    statusCounts: Partial<Record<JobStatus, number>>;
    jobCount: number;
    completedCount: number;
    durationMs: number;
    results: Array<Pick<ResultImage, 'id' | 'thumbnailPath' | 'filePath' | 'width' | 'height' | 'createdAt'>>;
}

export interface AppLog {
    id: string;
    jobId: string | null;
    level: LogLevel;
    source: string;
    message: string;
    details: string | null;
    createdAt: string;
}

export interface ApiKey {
    id: string;
    name: string;
    keyValue: string;
    enabled: boolean;
    lastUsedAt: string | null;
    lastError: string | null;
    createdAt: string;
}

export interface Folder {
    id: string;
    name: string;
    parentId: string | null;
    type: 'prompt' | 'reference' | 'result';
    createdAt: string;
}

export interface ApiService {
    id: string;
    name: string;
    apiBase: string;
    model: string;
    quality: string;
    enabled: boolean;
    maxConcurrency: number;
}

export interface Settings {
    apiServices: ApiService[];
    defaultRatio: ImageRatio;
    defaultMaxConcurrency: number;
    defaultMaxRetries: number;
    maxReferenceImages: number;
    thumbnailQuality: number;
    logRetentionDays: number;
}

// 过滤器类型
export interface PromptFilter {
    folderId?: string;
    tags?: string[];
    status?: JobStatus[];
    search?: string;
}

export interface ReferenceFilter {
    folderId?: string;
    tags?: string[];
    search?: string;
}

export interface JobFilter {
    status?: JobStatus[];
    promptId?: string;
    referenceImageId?: string;
    dateFrom?: string;
    dateTo?: string;
}

export interface ResultFilter {
    promptId?: string;
    tags?: string[];
    search?: string;
}

export interface AppSettings {
    apiBase: string;
    model: string;
    quality: string;
    maxRetries: number;
    maxReferences: number;
    thumbnailQuality: number;
    autoStartQueue: boolean;
    maxConcurrency: number;
}

export interface BatchJobRequest {
    promptIds: string[];
    referenceImageIds: string[];
    ratio: string;
    quality: string;
    maxRetries: number;
    repeatCount?: number;
}

export interface QuickJobRequest {
    batchTitle?: string;
    promptSnapshot: string;
    referenceImageIds: string[];
    ratio: ImageRatio;
    quality: string;
    maxRetries: number;
    repeatCount?: number;
}

export interface PaginationParams {
    page: number;
    pageSize: number;
}

export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
}

export interface ApiResponse<T> {
    success: boolean;
    data: T;
    message: string;
}
