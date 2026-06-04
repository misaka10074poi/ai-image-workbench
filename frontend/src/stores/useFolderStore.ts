import { create } from 'zustand';
import type { Folder } from '../types';

const API_BASE = 'http://localhost:3000';

interface FolderStore {
    folders: Folder[];
    isLoading: boolean;
    fetchFolders: (type?: Folder['type']) => Promise<void>;
    addFolder: (name: string, type: Folder['type']) => Promise<Folder | null>;
    deleteFolder: (id: string) => Promise<void>;
}

export const useFolderStore = create<FolderStore>((set, get) => ({
    folders: [],
    isLoading: false,

    fetchFolders: async (type) => {
        set({ isLoading: true });
        try {
            const url = `${API_BASE}/api/folders${type ? `?type=${type}` : ''}`;
            const response = await fetch(url);
            const data = await response.json();
            if (data.success) {
                set({ folders: data.data });
            }
        } catch (error) {
            console.error('Failed to fetch folders:', error);
        } finally {
            set({ isLoading: false });
        }
    },

    addFolder: async (name, type) => {
        try {
            const response = await fetch(`${API_BASE}/api/folders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, type, parentId: null }),
            });
            const data = await response.json();
            if (data.success) {
                await get().fetchFolders(type);
                return data.data;
            }
        } catch (error) {
            console.error('Failed to add folder:', error);
        }
        return null;
    },

    deleteFolder: async (id) => {
        try {
            await fetch(`${API_BASE}/api/folders/${id}`, { method: 'DELETE' });
            set((state) => ({ folders: state.folders.filter((folder) => folder.id !== id) }));
        } catch (error) {
            console.error('Failed to delete folder:', error);
        }
    },
}));
