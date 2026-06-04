import { create } from 'zustand';
import type { Job, BatchJobRequest } from '../types';

/**
 * 任务状态管理（占位实现）
 */
interface JobStore {
    jobs: Job[];
    isLoading: boolean;
    filter: string;
    isQueuePaused: boolean;
    
    // Actions
    fetchJobs: () => Promise<void>;
    fetchQueueStatus: () => Promise<void>;
    submitJobs: (request: BatchJobRequest) => Promise<void>;
    pauseQueue: () => Promise<void>;
    resumeQueue: () => Promise<void>;
    cancelJobs: (jobIds: string[]) => Promise<void>;
    retryJobs: (jobIds: string[]) => Promise<void>;
    archiveCompletedJobs: (jobIds?: string[]) => Promise<void>;
    setFilter: (filter: string) => void;
}

export const useJobStore = create<JobStore>((set, get) => ({
    jobs: [],
    isLoading: false,
    filter: '',
    isQueuePaused: true,
    
    fetchJobs: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch('http://localhost:3000/api/jobs');
            const data = await response.json();
            if (data.success) {
                set({ jobs: data.data });
            }
            await get().fetchQueueStatus();
        } catch (error) {
            console.error('Failed to fetch jobs:', error);
        } finally {
            set({ isLoading: false });
        }
    },

    fetchQueueStatus: async () => {
        try {
            const response = await fetch('http://localhost:3000/api/jobs/queue-status');
            const data = await response.json();
            if (data.success) {
                set({ isQueuePaused: data.data.isPaused });
            }
        } catch (error) {
            console.error('Failed to fetch queue status:', error);
        }
    },
    
    submitJobs: async (request) => {
        try {
            await fetch('http://localhost:3000/api/jobs/batch-create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            });
            await get().fetchJobs();
            await get().fetchQueueStatus();
        } catch (error) {
            console.error('Failed to submit jobs:', error);
        }
    },
    
    pauseQueue: async () => {
        try {
            await fetch('http://localhost:3000/api/jobs/pause', {
                method: 'POST'
            });
            set({ isQueuePaused: true });
        } catch (error) {
            console.error('Failed to pause queue:', error);
        }
    },
    
    resumeQueue: async () => {
        try {
            await fetch('http://localhost:3000/api/jobs/resume', {
                method: 'POST'
            });
            set({ isQueuePaused: false });
        } catch (error) {
            console.error('Failed to resume queue:', error);
        }
    },
    
    cancelJobs: async (jobIds) => {
        try {
            const response = await fetch('http://localhost:3000/api/jobs/cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jobIds })
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchJobs();
            }
        } catch (error) {
            console.error('Failed to cancel jobs:', error);
        }
    },
    
    retryJobs: async (jobIds) => {
        try {
            const response = await fetch('http://localhost:3000/api/jobs/retry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jobIds })
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchJobs();
            }
        } catch (error) {
            console.error('Failed to retry jobs:', error);
        }
    },

    archiveCompletedJobs: async (jobIds) => {
        const response = await fetch('http://localhost:3000/api/jobs/archive-completed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobIds })
        });
        const data = await response.json();
        if (data.success) await get().fetchJobs();
    },
    
    setFilter: (filter) => set({ filter })
}));
