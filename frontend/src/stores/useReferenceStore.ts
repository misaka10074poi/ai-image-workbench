import { create } from 'zustand';
import type { ReferenceImage } from '../types';

/**
 * 参考图状态管理（占位实现）
 */
interface ReferenceStore {
    references: ReferenceImage[];
    isLoading: boolean;
    filter: string;
    selectedIds: string[];
    
    // Actions
    fetchReferences: () => Promise<void>;
    uploadReferences: (files: File[]) => Promise<void>;
    deleteReference: (id: string) => Promise<void>;
    deleteReferences: (ids: string[]) => Promise<void>;
    updateReference: (id: string, updates: Partial<ReferenceImage>) => Promise<void>;
    batchUpdate: (ids: string[], updates: { folderId?: string | null; addTags?: string[]; removeTags?: string[] }) => Promise<void>;
    selectAll: (ids?: string[]) => void;
    setFilter: (filter: string) => void;
    toggleSelect: (id: string) => void;
    clearSelection: () => void;
}

export const useReferenceStore = create<ReferenceStore>((set, get) => ({
    references: [],
    isLoading: false,
    filter: '',
    selectedIds: [],
    
    fetchReferences: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch('http://localhost:3000/api/references');
            const data = await response.json();
            if (data.success) {
                set({ references: data.data, isLoading: false });
            }
        } catch (error) {
            console.error('Failed to fetch references:', error);
            set({ isLoading: false });
        }
    },
    
    uploadReferences: async (files) => {
        try {
            for (const file of files) {
                const formData = new FormData();
                formData.append('image', file);
                const response = await fetch('http://localhost:3000/api/references/upload', {
                    method: 'POST',
                    body: formData
                });
                const data = await response.json();
                if (!data.success) {
                    console.error('Upload failed:', data.message);
                }
            }
            await get().fetchReferences();
        } catch (error) {
            console.error('Failed to upload references:', error);
        }
    },
    
    deleteReference: async (id) => {
        try {
            const response = await fetch(`http://localhost:3000/api/references/${id}`, {
                method: 'DELETE'
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchReferences();
                set(state => ({
                    selectedIds: state.selectedIds.filter(x => x !== id)
                }));
            }
        } catch (error) {
            console.error('Failed to delete reference:', error);
        }
    },

    deleteReferences: async (ids) => {
        if (ids.length === 0) return;
        try {
            const response = await fetch('http://localhost:3000/api/references/batch', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids })
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchReferences();
                set({ selectedIds: [] });
            }
        } catch (error) {
            console.error('Failed to delete references:', error);
        }
    },

    updateReference: async (id, updates) => {
        try {
            const response = await fetch(`http://localhost:3000/api/references/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            });
            const data = await response.json();
            if (data.success) await get().fetchReferences();
        } catch (error) {
            console.error('Failed to update reference:', error);
        }
    },

    batchUpdate: async (ids, updates) => {
        try {
            const response = await fetch('http://localhost:3000/api/references/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids, ...updates })
            });
            const data = await response.json();
            if (data.success) await get().fetchReferences();
        } catch (error) {
            console.error('Failed to batch update references:', error);
        }
    },
    
    setFilter: (filter) => set({ filter }),
    
    toggleSelect: (id) => {
        const { selectedIds } = get();
        const newSelected = selectedIds.includes(id)
            ? selectedIds.filter(x => x !== id)
            : [...selectedIds, id];
        set({ selectedIds: newSelected });
    },

    selectAll: (ids) => {
        const { references } = get();
        set({ selectedIds: ids || references.map((ref) => ref.id) });
    },
    
    clearSelection: () => set({ selectedIds: [] })
}));
