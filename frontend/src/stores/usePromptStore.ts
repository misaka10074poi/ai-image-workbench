import { create } from 'zustand';
import type { Prompt } from '../types';

/**
 * 提示词状态管理（占位实现）
 */
interface PromptStore {
    prompts: Prompt[];
    isLoading: boolean;
    filter: string;
    selectedIds: string[];
    
    // Actions
    fetchPrompts: () => Promise<void>;
    addPrompt: (prompt: Omit<Prompt, 'id' | 'createdAt' | 'updatedAt' | 'favorite'> & { favorite?: boolean }) => Promise<void>;
    updatePrompt: (id: string, updates: Partial<Prompt>) => Promise<void>;
    deletePrompt: (id: string) => Promise<void>;
    batchUpdate: (ids: string[], updates: { folderId?: string | null; addTags?: string[]; removeTags?: string[]; favorite?: boolean }) => Promise<void>;
    deletePrompts: (ids: string[]) => Promise<void>;
    setFilter: (filter: string) => void;
    toggleSelect: (id: string) => void;
    selectAll: (ids?: string[]) => void;
    clearSelection: () => void;
}

export const usePromptStore = create<PromptStore>((set, get) => ({
    prompts: [],
    isLoading: false,
    filter: '',
    selectedIds: [],
    
    fetchPrompts: async () => {
        set({ isLoading: true });
        try {
            const response = await fetch('http://localhost:3000/api/prompts');
            const data = await response.json();
            if (data.success) {
                set({ prompts: data.data, isLoading: false });
            }
        } catch (error) {
            console.error('Failed to fetch prompts:', error);
            set({ isLoading: false });
        }
    },
    
    addPrompt: async (prompt) => {
        try {
            await fetch('http://localhost:3000/api/prompts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(prompt)
            });
            await get().fetchPrompts();
        } catch (error) {
            console.error('Failed to add prompt:', error);
        }
    },
    
    updatePrompt: async (id, updates) => {
        try {
            const response = await fetch(`http://localhost:3000/api/prompts/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchPrompts();
            }
        } catch (error) {
            console.error('Failed to update prompt:', error);
        }
    },
    
    deletePrompt: async (id) => {
        try {
            const response = await fetch(`http://localhost:3000/api/prompts/${id}`, {
                method: 'DELETE'
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchPrompts();
                // 清除选中状态
                set(state => ({
                    selectedIds: state.selectedIds.filter(x => x !== id)
                }));
            }
        } catch (error) {
            console.error('Failed to delete prompt:', error);
        }
    },

    batchUpdate: async (ids, updates) => {
        try {
            const response = await fetch('http://localhost:3000/api/prompts/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids, ...updates })
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchPrompts();
            }
        } catch (error) {
            console.error('Failed to batch update prompts:', error);
        }
    },

    deletePrompts: async (ids) => {
        if (ids.length === 0) return;
        const response = await fetch('http://localhost:3000/api/prompts/batch', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids })
        });
        const data = await response.json();
        if (data.success) {
            await get().fetchPrompts();
            set({ selectedIds: [] });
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
        const { prompts } = get();
        set({ selectedIds: ids || prompts.map((prompt) => prompt.id) });
    },
    
    clearSelection: () => set({ selectedIds: [] })
}));
