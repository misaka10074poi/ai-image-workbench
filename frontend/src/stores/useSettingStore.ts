import { create } from 'zustand';
import type { AppSettings } from '../types';

/**
 * 设置状态管理
 * 后端 GET /api/settings 返回格式：
 * { apiServices: [{apiBase,model,quality,...}], defaultRatio, defaultMaxConcurrency, defaultMaxRetries, maxReferenceImages, thumbnailQuality, logRetentionDays }
 * 后端 PUT /api/settings/:key 逐key更新，body: { value: ... }
 */
interface SettingStore {
    settings: AppSettings;
    /** 保留后端原始 apiServices 数据，用于更新时回传 */
    rawApiServices: { apiBase: string; model: string; quality: string; [key: string]: any }[];
    isLoading: boolean;
    
    // Actions
    fetchSettings: () => Promise<void>;
    updateSettings: (updates: Partial<AppSettings>) => Promise<void>;
}

const API_BASE = 'http://localhost:3000';

/** 将后端返回的 Settings 映射为前端 AppSettings */
function mapBackendToAppSettings(data: any): { appSettings: AppSettings; apiServices: any[] } {
    const apiServices = data.apiServices || [];
    const firstService = apiServices[0] || {};
    return {
        appSettings: {
            apiBase: firstService.apiBase || 'https://ai.t8star.cn',
            model: firstService.model || 'gpt-image-2',
            quality: firstService.quality || 'medium',
            maxRetries: data.defaultMaxRetries ?? 1,
            maxReferences: data.maxReferenceImages ?? 4,
            thumbnailQuality: data.thumbnailQuality ?? 80,
            autoStartQueue: data.autoStartQueue ?? false,
            maxConcurrency: firstService.maxConcurrency ?? data.defaultMaxConcurrency ?? 10,
        },
        apiServices,
    };
}

export const useSettingStore = create<SettingStore>((set, get) => ({
    settings: {
        apiBase: 'https://ai.t8star.cn',
        model: 'gpt-image-2',
        quality: 'medium',
        maxRetries: 1,
        maxReferences: 4,
        thumbnailQuality: 80,
        autoStartQueue: false,
        maxConcurrency: 10
    },
    rawApiServices: [],
    isLoading: false,
    
    fetchSettings: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch(`${API_BASE}/api/settings`);
            const data = await response.json();
            if (data.success) {
                const { appSettings, apiServices } = mapBackendToAppSettings(data.data);
                set({ settings: appSettings, rawApiServices: apiServices, isLoading: false });
            }
        } catch (error) {
            console.error('Failed to fetch settings:', error);
            set({ isLoading: false });
        }
    },
    
    updateSettings: async (updates) => {
        try {
            const { settings, rawApiServices } = get();
            const hasApiChange = 'apiBase' in updates || 'model' in updates || 'quality' in updates || 'maxConcurrency' in updates;

            // 如果有 apiBase/model/quality 变更，更新 apiServices key
            if (hasApiChange) {
                const currentService = rawApiServices[0] || { apiBase: settings.apiBase, model: settings.model, quality: settings.quality };
                const updatedService = {
                    ...currentService,
                    ...(updates.apiBase !== undefined && { apiBase: updates.apiBase }),
                    ...(updates.model !== undefined && { model: updates.model }),
                    ...(updates.quality !== undefined && { quality: updates.quality }),
                    ...(updates.maxConcurrency !== undefined && { maxConcurrency: updates.maxConcurrency }),
                };
                await fetch(`${API_BASE}/api/settings/apiServices`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: [updatedService] }),
                });
            }

            // maxRetries → defaultMaxRetries
            if (updates.maxRetries !== undefined) {
                await fetch(`${API_BASE}/api/settings/defaultMaxRetries`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: updates.maxRetries }),
                });
            }

            // maxReferences → maxReferenceImages
            if (updates.maxReferences !== undefined) {
                await fetch(`${API_BASE}/api/settings/maxReferenceImages`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: updates.maxReferences }),
                });
            }

            // thumbnailQuality
            if (updates.thumbnailQuality !== undefined) {
                await fetch(`${API_BASE}/api/settings/thumbnailQuality`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: updates.thumbnailQuality }),
                });
            }

            // autoStartQueue
            if (updates.autoStartQueue !== undefined) {
                await fetch(`${API_BASE}/api/settings/autoStartQueue`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: updates.autoStartQueue }),
                });
            }

            // 重新拉取以同步最新状态
            await get().fetchSettings();
        } catch (error) {
            console.error('Failed to update settings:', error);
        }
    }
}));
