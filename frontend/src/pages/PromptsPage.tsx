import React, { useState, useEffect, useMemo } from 'react';
import { Copy, Edit3, FolderInput, Grid2x2, Heart, List, Plus, Trash2, X } from 'lucide-react';
import { usePromptStore } from '../stores/usePromptStore';
import { useFolderStore } from '../stores/useFolderStore';
import type { Prompt } from '../types';

/**
 * 提示词库页面
 * 管理提示词的增删改查
 */
const PromptsPage: React.FC = () => {
    const {
        prompts,
        selectedIds,
        isLoading,
        fetchPrompts,
        addPrompt,
        updatePrompt,
        deletePrompt,
        deletePrompts,
        batchUpdate,
        filter,
        setFilter,
        toggleSelect,
        selectAll,
        clearSelection,
    } = usePromptStore();
    const { folders, fetchFolders, addFolder } = useFolderStore();

    const [showModal, setShowModal] = useState(false);
    const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null);
    const [formTitle, setFormTitle] = useState('');
    const [formContent, setFormContent] = useState('');
    const [formTags, setFormTags] = useState('');
    const [formFolderId, setFormFolderId] = useState<string | null>(null);
    const [folderFilter, setFolderFilter] = useState('');
    const [newFolderName, setNewFolderName] = useState('');
    const [batchTags, setBatchTags] = useState('');
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [detailPrompt, setDetailPrompt] = useState<Prompt | null>(null);
    const [manageMode, setManageMode] = useState(false);
    const [copied, setCopied] = useState(false);
    const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
        const saved = localStorage.getItem('promptsViewMode');
        return (saved === 'grid' || saved === 'list') ? saved : 'list';
    });

    const handleViewModeChange = (mode: 'list' | 'grid') => {
        setViewMode(mode);
        localStorage.setItem('promptsViewMode', mode);
    };

    useEffect(() => {
        fetchPrompts();
        fetchFolders('prompt');
    }, [fetchPrompts, fetchFolders]);

    // 搜索筛选
    const filteredPrompts = useMemo(() => {
        if (!filter) return prompts;
        const keyword = filter.toLowerCase();
        return prompts.filter(
            (p) =>
                p.title.toLowerCase().includes(keyword) ||
                p.content.toLowerCase().includes(keyword) ||
                p.tags.some((t) => t.toLowerCase().includes(keyword))
        );
    }, [prompts, filter]);

    // 收集所有标签用于筛选下拉
    const allTags = useMemo(() => {
        const tagSet = new Set<string>();
        prompts.forEach((p) => p.tags.forEach((t) => tagSet.add(t)));
        return Array.from(tagSet).sort();
    }, [prompts]);

    const [tagFilter, setTagFilter] = useState('');

    const displayPrompts = useMemo(() => {
        let result = filteredPrompts;
        if (tagFilter) result = result.filter((p) => p.tags.includes(tagFilter));
        if (folderFilter) result = result.filter((p) => (p.folderId || '') === folderFilter);
        return result;
    }, [filteredPrompts, tagFilter, folderFilter]);

    const openCreateModal = () => {
        setEditingPrompt(null);
        setFormTitle('');
        setFormContent('');
        setFormTags('');
        setFormFolderId(folderFilter || null);
        setShowModal(true);
    };

    const openEditModal = (prompt: Prompt) => {
        setEditingPrompt(prompt);
        setFormTitle(prompt.title);
        setFormContent(prompt.content);
        setFormTags(prompt.tags.join(', '));
        setFormFolderId(prompt.folderId);
        setShowModal(true);
    };

    const handleSubmit = async () => {
        const tags = formTags
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean);

        if (editingPrompt) {
            await updatePrompt(editingPrompt.id, {
                title: formTitle,
                content: formContent,
                tags,
                folderId: formFolderId,
            });
        } else {
            await addPrompt({
                title: formTitle,
                content: formContent,
                tags,
                folderId: formFolderId,
            });
        }
        setShowModal(false);
    };

    const parseTags = (value: string) =>
        value.split(/[,，]/).map((t) => t.trim()).filter(Boolean);

    const handleCreateFolder = async () => {
        const name = newFolderName.trim();
        if (!name) return;
        const folder = await addFolder(name, 'prompt');
        setNewFolderName('');
        if (folder) setFolderFilter(folder.id);
    };

    const handleSelectAllVisible = () => {
        if (selectedIds.length === displayPrompts.length && displayPrompts.length > 0) {
            clearSelection();
        } else {
            selectAll(displayPrompts.map((prompt) => prompt.id));
        }
    };

    const handleBatchTag = async () => {
        const tags = parseTags(batchTags);
        if (selectedIds.length === 0 || tags.length === 0) return;
        await batchUpdate(selectedIds, { addTags: tags });
        setBatchTags('');
    };

    const handleDelete = async (id: string) => {
        await deletePrompt(id);
        setDeleteConfirmId(null);
    };

    const handleImportTxt = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt';
        input.multiple = true;
        input.onchange = async (e) => {
            const files = (e.target as HTMLInputElement).files;
            if (!files || files.length === 0) return;
            for (const file of Array.from(files)) {
                const text = await file.text();
                if (!text.trim()) continue;
                await addPrompt({
                    title: file.name.replace(/\.txt$/i, ''),
                    content: text.trim(),
                    tags: tagFilter ? ['导入', tagFilter] : ['导入'],
                    folderId: folderFilter || null,
                });
            }
        };
        input.click();
    };

    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    };

    const truncate = (text: string, maxLen: number) => {
        return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
    };

    const copyPrompt = async (text: string) => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
    };

    // ==================== 子组件：列表项（原列表渲染逻辑提取） ====================
    interface PromptItemProps {
        prompt: Prompt;
        manageMode: boolean;
        isSelected: boolean;
        folders: Array<{ id: string; name: string }>;
        onToggleSelect: (id: string) => void;
        onToggleFavorite: (id: string, current: boolean) => void;
        onEdit: (prompt: Prompt) => void;
        onDeleteConfirm: (id: string) => void;
        onDelete: (id: string) => void;
        onShowDetail: (prompt: Prompt) => void;
        deleteConfirmId: string | null;
        formatDate: (dateStr: string) => string;
        truncate: (text: string, maxLen: number) => string;
    }

    const PromptListItem: React.FC<PromptItemProps> = ({
        prompt,
        manageMode,
        isSelected,
        folders,
        onToggleSelect,
        onToggleFavorite,
        onEdit,
        onDeleteConfirm,
        onDelete,
        onShowDetail,
        deleteConfirmId,
        formatDate,
        truncate,
    }) => (
        <div
            onClick={() => !manageMode && onShowDetail(prompt)}
            className={`bg-white p-4 rounded-lg shadow hover:shadow-md transition-shadow ${manageMode ? '' : 'cursor-pointer'} ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
        >
            <div className="flex items-start justify-between">
                {manageMode && (
                    <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggleSelect(prompt.id)}
                        className="mr-3 mt-1 rounded border-gray-300"
                    />
                )}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-bold text-gray-900 truncate">{prompt.title}</h3>
                        {prompt.favorite && <Heart size={15} className="fill-rose-500 text-rose-500 shrink-0" />}
                    </div>
                    <p className="text-gray-600 text-sm mb-2 whitespace-pre-wrap">
                        {truncate(prompt.content, 200)}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                        {prompt.tags.map((tag) => (
                            <span key={tag} className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">
                                {tag}
                            </span>
                        ))}
                        <span className="text-xs text-gray-400">{formatDate(prompt.updatedAt)}</span>
                        {prompt.folderId && (
                            <span className="text-xs text-gray-400">
                                {folders.find((f) => f.id === prompt.folderId)?.name || '未知分组'}
                            </span>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 ml-4">
                    <button
                        title={prompt.favorite ? '取消收藏' : '收藏'}
                        onClick={(e) => { e.stopPropagation(); onToggleFavorite(prompt.id, prompt.favorite); }}
                        className="w-10 h-10 inline-flex items-center justify-center border border-gray-200 rounded-lg hover:bg-rose-50"
                    >
                        <Heart size={18} className={prompt.favorite ? 'fill-rose-500 text-rose-500' : 'text-gray-500'} />
                    </button>
                    <button
                        title="编辑"
                        onClick={(e) => { e.stopPropagation(); onEdit(prompt); }}
                        className="w-10 h-10 inline-flex items-center justify-center border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                        <Edit3 size={18} />
                    </button>
                    {deleteConfirmId === prompt.id ? (
                        <div className="flex gap-1">
                            <button
                                onClick={(e) => { e.stopPropagation(); onDelete(prompt.id); }}
                                className="px-3 py-1 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                            >
                                确认
                            </button>
                            <button
                                onClick={(e) => { e.stopPropagation(); onDeleteConfirm('' as any); }}
                                className="px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                取消
                            </button>
                        </div>
                    ) : (
                        <button
                            title="删除"
                            onClick={(e) => { e.stopPropagation(); onDeleteConfirm(prompt.id); }}
                            className="w-10 h-10 inline-flex items-center justify-center border border-red-300 text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                        >
                            <Trash2 size={18} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );

    // ==================== 子组件：宫格卡片 ====================
    const PromptGridCard: React.FC<PromptItemProps> = ({
        prompt,
        manageMode,
        isSelected,
        folders,
        onToggleSelect,
        onToggleFavorite,
        onEdit,
        onDeleteConfirm,
        onDelete,
        onShowDetail,
        deleteConfirmId,
        formatDate,
        truncate,
    }) => (
        <div
            onClick={() => !manageMode && onShowDetail(prompt)}
            className={`relative bg-white rounded-lg shadow hover:shadow-md transition-shadow flex flex-col ${manageMode ? '' : 'cursor-pointer'} ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
        >
            {manageMode && (
                <input
                    type="checkbox"
                    checked={isSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleSelect(prompt.id)}
                    className="absolute top-2 left-2 z-10 w-4 h-4 rounded border-gray-300"
                />
            )}

            <div className="p-4 flex-1 flex flex-col">
                {/* 标题 + 收藏 */}
                <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="font-bold text-gray-900 text-sm leading-tight line-clamp-2 flex-1">
                        {prompt.title}
                    </h3>
                    {prompt.favorite && (
                        <Heart size={15} className="fill-rose-500 text-rose-500 shrink-0 mt-0.5" />
                    )}
                </div>

                {/* 内容预览 */}
                <p className="text-gray-600 text-sm leading-relaxed line-clamp-3 flex-1">
                    {prompt.content}
                </p>

                {/* 标签 */}
                {prompt.tags.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap mt-3">
                        {prompt.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                                {tag}
                            </span>
                        ))}
                        {prompt.tags.length > 3 && (
                            <span className="text-xs text-gray-400">+{prompt.tags.length - 3}</span>
                        )}
                    </div>
                )}
            </div>

            {/* 底部元信息 + 操作 */}
            <div className="px-4 pb-3 pt-2 border-t flex items-center justify-between text-xs text-gray-400">
                <div className="min-w-0 flex items-center gap-1.5 truncate">
                    <span>{formatDate(prompt.updatedAt)}</span>
                    {prompt.folderId && (
                        <span className="truncate max-w-[90px]">
                            · {folders.find((f) => f.id === prompt.folderId)?.name}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                        title={prompt.favorite ? '取消收藏' : '收藏'}
                        onClick={() => onToggleFavorite(prompt.id, prompt.favorite)}
                        className="p-1 rounded hover:bg-rose-50"
                    >
                        <Heart size={15} className={prompt.favorite ? 'fill-rose-500 text-rose-500' : 'text-gray-400'} />
                    </button>
                    <button
                        title="编辑"
                        onClick={() => onEdit(prompt)}
                        className="p-1 rounded hover:bg-gray-100"
                    >
                        <Edit3 size={15} />
                    </button>
                    <button
                        title="删除"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`确定删除提示词「${prompt.title}」？历史成图仍会保留快照。`)) {
                                onDelete(prompt.id);
                            }
                        }}
                        className="p-1 rounded hover:bg-red-50 text-red-500"
                    >
                        <Trash2 size={15} />
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="p-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold">提示词库</h2>
                <div className="flex gap-2">
                    <button onClick={() => { setManageMode(!manageMode); clearSelection(); }} className={`px-4 py-2 border rounded-lg text-sm ${manageMode ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-gray-300'}`}>
                        {manageMode ? '退出管理' : '管理'}
                    </button>
                    {/* 视图切换：列表 / 宫格 */}
                    <div className="inline-flex border border-gray-300 rounded-lg overflow-hidden">
                        <button
                            title="列表视图"
                            onClick={() => handleViewModeChange('list')}
                            className={`w-10 h-10 inline-flex items-center justify-center transition-colors ${viewMode === 'list' ? 'bg-teal-600 text-white' : 'hover:bg-gray-50'}`}
                        >
                            <List size={18} />
                        </button>
                        <button
                            title="宫格视图"
                            onClick={() => handleViewModeChange('grid')}
                            className={`w-10 h-10 inline-flex items-center justify-center transition-colors ${viewMode === 'grid' ? 'bg-teal-600 text-white' : 'hover:bg-gray-50'}`}
                        >
                            <Grid2x2 size={18} />
                        </button>
                    </div>
                    <button
                        onClick={handleImportTxt}
                        className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                        <FolderInput size={16} className="inline mr-2" />导入 .txt
                    </button>
                    <button
                        onClick={openCreateModal}
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                    >
                        <Plus size={16} className="inline mr-2" />新增
                    </button>
                </div>
            </div>

            {/* 搜索和筛选 */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="flex gap-4">
                    <input
                        type="text"
                        placeholder="搜索提示词..."
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <select
                        value={tagFilter}
                        onChange={(e) => setTagFilter(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">所有标签</option>
                        {allTags.map((tag) => (
                            <option key={tag} value={tag}>
                                {tag}
                            </option>
                        ))}
                    </select>
                    <select
                        value={folderFilter}
                        onChange={(e) => setFolderFilter(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">全部分组</option>
                        <option value="__ungrouped__" disabled>未分组请用搜索查看</option>
                        {folders.map((folder) => (
                            <option key={folder.id} value={folder.id}>{folder.name}</option>
                        ))}
                    </select>
                </div>
                <div className="flex gap-2 mt-3">
                    <input
                        type="text"
                        placeholder="新建提示词分组"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                        onClick={handleCreateFolder}
                        className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                        新建分组
                    </button>
                </div>
            </div>

            {manageMode && displayPrompts.length > 0 && (
                <div className="bg-white p-4 rounded-lg shadow mb-6 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={selectedIds.length === displayPrompts.length && displayPrompts.length > 0}
                            onChange={handleSelectAllVisible}
                            className="rounded border-gray-300"
                        />
                        全选当前列表
                    </label>
                    {selectedIds.length > 0 && (
                        <>
                            <span className="text-sm text-gray-500">已选 {selectedIds.length} 个</span>
                            <select
                                onChange={(e) => {
                                    batchUpdate(selectedIds, { folderId: e.target.value || null });
                                    e.currentTarget.value = '';
                                }}
                                className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                defaultValue=""
                            >
                                <option value="" disabled>移动到分组</option>
                                <option value="">未分组</option>
                                {folders.map((folder) => (
                                    <option key={folder.id} value={folder.id}>{folder.name}</option>
                                ))}
                            </select>
                            <input
                                type="text"
                                value={batchTags}
                                onChange={(e) => setBatchTags(e.target.value)}
                                placeholder="批量添加标签"
                                className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                            />
                            <button
                                onClick={handleBatchTag}
                                className="px-3 py-2 border border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50 text-sm"
                            >
                                添加标签
                            </button>
                            <button onClick={() => batchUpdate(selectedIds, { favorite: true })} className="px-3 py-2 border border-rose-200 text-rose-600 rounded-lg text-sm">收藏</button>
                            <button onClick={() => batchUpdate(selectedIds, { favorite: false })} className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm">取消收藏</button>
                            <button
                                onClick={async () => { if (window.confirm(`删除选中的 ${selectedIds.length} 条提示词？历史成图仍会保留提示词快照。`)) await deletePrompts(selectedIds); }}
                                className="px-3 py-2 border border-red-300 text-red-600 rounded-lg text-sm"
                            >
                                批量删除
                            </button>
                            <button
                                onClick={clearSelection}
                                className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                            >
                                取消选择
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* 提示词列表 / 宫格 */}
            {isLoading ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">加载中...</div>
            ) : displayPrompts.length === 0 ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                    暂无提示词，点击"新建提示词"开始创建
                </div>
            ) : viewMode === 'list' ? (
                <div className="space-y-3">
                    {displayPrompts.map((prompt) => (
                        <PromptListItem
                            key={prompt.id}
                            prompt={prompt}
                            manageMode={manageMode}
                            isSelected={selectedIds.includes(prompt.id)}
                            folders={folders}
                            onToggleSelect={toggleSelect}
                            onToggleFavorite={(id, current) => updatePrompt(id, { favorite: !current })}
                            onEdit={openEditModal}
                            onDeleteConfirm={setDeleteConfirmId}
                            onDelete={handleDelete}
                            onShowDetail={setDetailPrompt}
                            deleteConfirmId={deleteConfirmId}
                            formatDate={formatDate}
                            truncate={truncate}
                        />
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                    {displayPrompts.map((prompt) => (
                        <PromptGridCard
                            key={prompt.id}
                            prompt={prompt}
                            manageMode={manageMode}
                            isSelected={selectedIds.includes(prompt.id)}
                            folders={folders}
                            onToggleSelect={toggleSelect}
                            onToggleFavorite={(id, current) => updatePrompt(id, { favorite: !current })}
                            onEdit={openEditModal}
                            onDeleteConfirm={setDeleteConfirmId}
                            onDelete={handleDelete}
                            onShowDetail={setDetailPrompt}
                            deleteConfirmId={deleteConfirmId}
                            formatDate={formatDate}
                            truncate={truncate}
                        />
                    ))}
                </div>
            )}

            {detailPrompt && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setDetailPrompt(null)}>
                    <div className="bg-white rounded-lg p-6 w-[min(760px,calc(100vw-48px))] max-h-[85vh] flex flex-col shadow-xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-4">
                            <div className="min-w-0">
                                <h3 className="text-lg font-bold truncate">{detailPrompt.title}</h3>
                                <p className="text-xs text-gray-500">{folders.find((folder) => folder.id === detailPrompt.folderId)?.name || '未分组'}</p>
                            </div>
                            <button className="w-10 h-10 inline-flex items-center justify-center" onClick={() => setDetailPrompt(null)}><X size={20} /></button>
                        </div>
                        <div className="border rounded-lg bg-gray-50 p-4 leading-relaxed whitespace-pre-wrap break-words overflow-y-auto flex-1">{detailPrompt.content}</div>
                        <div className="flex justify-end gap-2 mt-4">
                            <button onClick={() => copyPrompt(detailPrompt.content)} className="px-4 py-2 border rounded-lg inline-flex items-center gap-2"><Copy size={16} />{copied ? '已复制' : '复制提示词'}</button>
                            <button onClick={() => { openEditModal(detailPrompt); setDetailPrompt(null); }} className="px-4 py-2 border rounded-lg inline-flex items-center gap-2"><Edit3 size={16} />编辑</button>
                            <button onClick={() => updatePrompt(detailPrompt.id, { favorite: !detailPrompt.favorite }).then(() => setDetailPrompt({ ...detailPrompt, favorite: !detailPrompt.favorite }))} className="w-10 h-10 inline-flex items-center justify-center border rounded-lg"><Heart size={18} className={detailPrompt.favorite ? 'fill-rose-500 text-rose-500' : ''} /></button>
                        </div>
                    </div>
                </div>
            )}

            {/* 新建/编辑弹窗 */}
            {showModal && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
                    onClick={() => setShowModal(false)}
                >
                    <div
                        className="bg-white rounded-lg p-6 w-full max-w-lg shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-lg font-bold mb-4">
                            {editingPrompt ? '编辑提示词' : '新建提示词'}
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">标题</label>
                                <input
                                    type="text"
                                    value={formTitle}
                                    onChange={(e) => setFormTitle(e.target.value)}
                                    placeholder="输入提示词标题"
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">内容</label>
                                <textarea
                                    value={formContent}
                                    onChange={(e) => setFormContent(e.target.value)}
                                    placeholder="输入提示词内容"
                                    rows={6}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">标签（逗号分隔）</label>
                                <input
                                    type="text"
                                    value={formTags}
                                    onChange={(e) => setFormTags(e.target.value)}
                                    placeholder="风景, 人物, 建筑"
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">分组</label>
                                <select
                                    value={formFolderId || ''}
                                    onChange={(e) => setFormFolderId(e.target.value || null)}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="">未分组</option>
                                    {folders.map((folder) => (
                                        <option key={folder.id} value={folder.id}>{folder.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => setShowModal(false)}
                                className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={!formTitle.trim() || !formContent.trim()}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                            >
                                {editingPrompt ? '保存' : '创建'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PromptsPage;
