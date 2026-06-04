import { create } from 'zustand';
import type { AppLog } from '../types';

/**
 * 日志状态管理（占位实现）
 */
interface LogStore {
    logs: AppLog[];
    isLoading: boolean;
    
    // Actions
    fetchLogs: () => Promise<void>;
    clearLogs: () => Promise<void>;
}

export const useLogStore = create<LogStore>((set, get) => ({
    logs: [],
    isLoading: false,
    
    fetchLogs: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch('http://localhost:3000/api/logs');
            const data = await response.json();
            if (data.success) {
                set({ logs: data.data, isLoading: false });
            }
        } catch (error) {
            console.error('Failed to fetch logs:', error);
            set({ isLoading: false });
        }
    },
    
    clearLogs: async () => {
        try {
            // 修复3: 后端路由为 DELETE /api/logs/cleanup，keepDays=0 表示清空全部
            await fetch('http://localhost:3000/api/logs/cleanup?keepDays=0', {
                method: 'DELETE'
            });
            set({ logs: [] });
        } catch (error) {
            console.error('Failed to clear logs:', error);
        }
    }
}));
