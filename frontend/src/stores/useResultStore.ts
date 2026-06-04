import { create } from 'zustand';
import type { ResultImage } from '../types';

interface ResultStore {
    results: ResultImage[];
    selectedIds: string[];
    viewMode: 'grid' | 'list';
    filter: string;
    isLoading: boolean;
    fetchResults: () => Promise<void>;
    toggleSelect: (id: string) => void;
    selectAll: (ids?: string[]) => void;
    clearSelection: () => void;
    setViewMode: (mode: 'grid' | 'list') => void;
    setFilter: (filter: string) => void;
    addTags: (ids: string[], tags: string[]) => Promise<void>;
    removeTags: (ids: string[], tags: string[]) => Promise<void>;
    batchUpdate: (ids: string[], updates: { folderId?: string | null; addTags?: string[]; removeTags?: string[]; favorite?: boolean }) => Promise<void>;
    updateResult: (id: string, updates: { favorite?: boolean; note?: string; folderId?: string | null }) => Promise<void>;
    deleteResults: (ids: string[]) => Promise<void>;
    rerunJob: (resultId: string, options?: any) => Promise<void>;
}

export const useResultStore = create<ResultStore>((set, get) => ({
    results: [],
    selectedIds: [],
    viewMode: 'grid',
    filter: '',
    isLoading: false,

    fetchResults: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch('http://localhost:3000/api/results');
            const data = await response.json();
            if (data.success) set({ results: data.data, isLoading: false });
        } catch (error) {
            console.error('Failed to fetch results:', error);
            set({ isLoading: false });
        }
    },

    toggleSelect: (id) => {
        const { selectedIds } = get();
        set({
            selectedIds: selectedIds.includes(id)
                ? selectedIds.filter(x => x !== id)
                : [...selectedIds, id]
        });
    },

    selectAll: (ids) => {
        const { results } = get();
        set({ selectedIds: ids || results.map(r => r.id) });
    },

    clearSelection: () => set({ selectedIds: [] }),
    setViewMode: (mode) => set({ viewMode: mode }),
    setFilter: (filter) => set({ filter }),

    addTags: async (ids, tags) => {
        try {
            for (const id of ids) {
                await fetch(`http://localhost:3000/api/results/${id}/tags`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tags })
                });
            }
            await get().fetchResults();
        } catch (error) {
            console.error('Failed to add tags:', error);
        }
    },

    removeTags: async (ids, tags) => {
        try {
            for (const id of ids) {
                await fetch(`http://localhost:3000/api/results/${id}/tags`, {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tags })
                });
            }
            await get().fetchResults();
        } catch (error) {
            console.error('Failed to remove tags:', error);
        }
    },

    batchUpdate: async (ids, updates) => {
        try {
            const response = await fetch('http://localhost:3000/api/results/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids, ...updates })
            });
            const data = await response.json();
            if (data.success) await get().fetchResults();
        } catch (error) {
            console.error('Failed to batch update results:', error);
        }
    },

    updateResult: async (id, updates) => {
        const response = await fetch(`http://localhost:3000/api/results/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates)
        });
        const data = await response.json();
        if (data.success) await get().fetchResults();
    },

    deleteResults: async (ids) => {
        if (ids.length === 0) return;
        const response = await fetch('http://localhost:3000/api/results/batch', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids })
        });
        const data = await response.json();
        if (data.success) {
            await get().fetchResults();
            set({ selectedIds: [] });
        }
    },

    rerunJob: async (resultId, options) => {
        try {
            const result = get().results.find(r => r.id === resultId);
            if (!result) return;

            let referenceImageIds = result.referenceImageIds || [];
            if (referenceImageIds.length > 0) {
                const refResponse = await fetch('http://localhost:3000/api/references');
                const refData = await refResponse.json();
                const currentRefs = refData.success ? refData.data : [];
                referenceImageIds = referenceImageIds.map((id, index) => {
                    if (currentRefs.some((ref: any) => ref.id === id)) return id;
                    const snapshot = result.referenceSnapshots?.[index] || result.referenceSnapshots?.find((ref: any) => ref.id === id);
                    const replacement = snapshot ? currentRefs.find((ref: any) => ref.name === snapshot.name) : null;
                    return replacement?.id || id;
                });
            }

            const isQuick = result.sourceType === 'quick' && !result.promptId;
            const endpoint = isQuick ? '/api/jobs/quick-create' : '/api/jobs/batch-create';
            const requestBody = isQuick ? {
                batchTitle: result.quickBatchTitle || result.promptTitleSnapshot || undefined,
                promptSnapshot: result.promptSnapshot,
                referenceImageIds,
                ratio: options?.ratio || result.ratio || '16:9',
                quality: options?.quality || result.quality || 'medium',
                maxRetries: 1,
                repeatCount: 1,
            } : {
                promptIds: [result.promptId],
                referenceImageIds,
                ratio: options?.ratio || result.ratio || '16:9',
                quality: options?.quality || result.quality || 'medium',
                maxRetries: 1
            };
            const response = await fetch(`http://localhost:3000${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.message || '重跑任务创建失败');
            await get().fetchResults();
        } catch (error) {
            console.error('Failed to rerun job:', error);
            window.alert(error instanceof Error ? error.message : '重跑任务创建失败');
        }
    }
}));
