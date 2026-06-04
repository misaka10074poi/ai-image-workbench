import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Save, Trash2, Upload, X } from 'lucide-react';
import { useReferenceStore } from '../stores/useReferenceStore';
import { useFolderStore } from '../stores/useFolderStore';
import type { ReferenceImage } from '../types';
import { toAssetUrl } from '../utils/assetUrl';

/**
 * 参考图库页面
 * 管理参考图的上传、预览和删除
 */
const ReferencesPage: React.FC = () => {
    const {
        references,
        selectedIds,
        isLoading,
        fetchReferences,
        uploadReferences,
        deleteReference,
        deleteReferences,
        updateReference,
        batchUpdate,
        toggleSelect,
        selectAll,
        clearSelection,
    } = useReferenceStore();
    const { folders, fetchFolders, addFolder } = useFolderStore();

    const [searchQuery, setSearchQuery] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const [folderFilter, setFolderFilter] = useState('');
    const [newFolderName, setNewFolderName] = useState('');
    const [batchTags, setBatchTags] = useState('');
    const [detailTags, setDetailTags] = useState('');
    const [detailFolderId, setDetailFolderId] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [detailImage, setDetailImage] = useState<ReferenceImage | null>(null);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [manageMode, setManageMode] = useState(false);

    useEffect(() => {
        fetchReferences();
        fetchFolders('reference');
    }, [fetchReferences, fetchFolders]);

    // 搜索与标签筛选
    const filteredReferences = useMemo(() => {
        let result = references;
        if (searchQuery) {
            const keyword = searchQuery.toLowerCase();
            result = result.filter(
                (r) =>
                    r.name.toLowerCase().includes(keyword) ||
                    r.tags.some((t) => t.toLowerCase().includes(keyword))
            );
        }
        if (tagFilter) {
            result = result.filter((r) => r.tags.includes(tagFilter));
        }
        if (folderFilter) {
            result = result.filter((r) => (r.folderId || '') === folderFilter);
        }
        return result;
    }, [references, searchQuery, tagFilter, folderFilter]);

    // 收集所有标签
    const allTags = useMemo(() => {
        const tagSet = new Set<string>();
        references.forEach((r) => r.tags.forEach((t) => tagSet.add(t)));
        return Array.from(tagSet).sort();
    }, [references]);

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback(
        async (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragging(false);
            const files = Array.from(e.dataTransfer.files).filter((f) =>
                f.type.startsWith('image/')
            );
            if (files.length === 0) return;
            setIsUploading(true);
            await uploadReferences(files);
            setIsUploading(false);
        },
        [uploadReferences]
    );

    const handleFileSelect = async () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        input.onchange = async (e) => {
            const files = Array.from((e.target as HTMLInputElement).files || []);
            if (files.length === 0) return;
            setIsUploading(true);
            await uploadReferences(files);
            setIsUploading(false);
        };
        input.click();
    };

    const handleDelete = async (id: string) => {
        await deleteReference(id);
        setDeleteConfirmId(null);
        if (detailImage?.id === id) {
            setDetailImage(null);
        }
    };

    const handleBatchDelete = async () => {
        if (selectedIds.length === 0) return;
        if (!window.confirm(`删除选中的 ${selectedIds.length} 张参考图？历史成图仍会保留参考图快照。`)) return;
        await deleteReferences(selectedIds);
    };

    const parseTags = (value: string) =>
        value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);

    const openDetail = (ref: ReferenceImage) => {
        setDetailImage(ref);
        setDetailTags(ref.tags.join(', '));
        setDetailFolderId(ref.folderId);
    };

    const handleCreateFolder = async () => {
        const name = newFolderName.trim();
        if (!name) return;
        const folder = await addFolder(name, 'reference');
        setNewFolderName('');
        if (folder) setFolderFilter(folder.id);
    };

    const handleSelectAllVisible = () => {
        if (selectedIds.length === filteredReferences.length && filteredReferences.length > 0) {
            clearSelection();
        } else {
            selectAll(filteredReferences.map((ref) => ref.id));
        }
    };

    const handleBatchTag = async () => {
        const tags = parseTags(batchTags);
        if (selectedIds.length === 0 || tags.length === 0) return;
        await batchUpdate(selectedIds, { addTags: tags });
        setBatchTags('');
    };

    const handleSaveDetail = async () => {
        if (!detailImage) return;
        await updateReference(detailImage.id, {
            tags: parseTags(detailTags),
            folderId: detailFolderId,
        });
        setDetailImage(null);
    };

    const formatSize = (bytes: number): string => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    const getThumbnailUrl = (ref: ReferenceImage): string => {
        if (ref.thumbnailPath) {
            return toAssetUrl(ref.thumbnailPath);
        }
        return toAssetUrl(ref.filePath);
    };

    return (
        <div className="p-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold">参考图库</h2>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => {
                            setManageMode(!manageMode);
                            clearSelection();
                        }}
                        className={`px-4 py-2 border rounded-lg text-sm ${manageMode ? 'bg-blue-50 text-blue-700 border-blue-600' : ''}`}
                    >
                        {manageMode ? '退出管理' : '管理'}
                    </button>
                    <button
                        onClick={handleFileSelect}
                        disabled={isUploading}
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                        {isUploading ? '上传中...' : <><Upload size={16} className="inline mr-2" />上传参考图</>}
                    </button>
                </div>
            </div>

            {/* 搜索和筛选 */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="flex gap-4">
                    <input
                        type="text"
                        placeholder="搜索参考图..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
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
                        {folders.map((folder) => (
                            <option key={folder.id} value={folder.id}>{folder.name}</option>
                        ))}
                    </select>
                </div>
                <div className="flex gap-2 mt-3">
                    <input
                        type="text"
                        placeholder="新建参考图分组"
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

            {manageMode && filteredReferences.length > 0 && (
                <div className="bg-white p-4 rounded-lg shadow mb-6 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={selectedIds.length === filteredReferences.length && filteredReferences.length > 0}
                            onChange={handleSelectAllVisible}
                            className="rounded border-gray-300"
                        />
                        全选当前列表
                    </label>
                    {selectedIds.length > 0 && (
                        <>
                            <span className="text-sm text-gray-500">已选 {selectedIds.length} 张</span>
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
                            <button
                                onClick={handleBatchDelete}
                                className="px-3 py-2 border border-red-300 text-red-600 rounded-lg hover:bg-red-50 text-sm"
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

            {/* 拖拽上传区 */}
            <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-8 mb-6 text-center transition-colors ${
                    isDragging
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-300 bg-white hover:border-gray-400'
                }`}
            >
                <p className="text-gray-500">
                    {isDragging ? '松开鼠标上传' : '拖拽图片到此处上传，或点击上方"上传参考图"按钮选择文件'}
                </p>
            </div>

            {/* 参考图网格 */}
            {isLoading ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">加载中...</div>
            ) : filteredReferences.length === 0 ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                    暂无参考图，点击"上传参考图"开始添加
                </div>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {filteredReferences.map((ref) => (
                        <div
                            key={ref.id}
                            className={`bg-white rounded-lg shadow overflow-hidden hover:shadow-md transition-shadow group relative ${selectedIds.includes(ref.id) ? 'ring-2 ring-blue-500' : ''}`}
                        >
                            {manageMode && <div className="absolute top-2 left-2 z-10">
                                <input
                                    type="checkbox"
                                    checked={selectedIds.includes(ref.id)}
                                    onChange={() => toggleSelect(ref.id)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-4 h-4 rounded border-gray-300"
                                />
                            </div>}
                            <div
                                className="aspect-square bg-gray-100 cursor-pointer overflow-hidden"
                                onClick={() => manageMode ? toggleSelect(ref.id) : openDetail(ref)}
                            >
                                <img
                                    src={getThumbnailUrl(ref)}
                                    alt={ref.name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                    loading="lazy"
                                />
                            </div>
                            <div className="p-2">
                                <p className="text-sm font-medium text-gray-900 truncate" title={ref.name}>
                                    {ref.name}
                                </p>
                                <p className="text-xs text-gray-500">
                                    {ref.width}×{ref.height} · {formatSize(ref.byteLength)}
                                </p>
                                {ref.tags.length > 0 && (
                                    <div className="flex gap-1 mt-1 flex-wrap">
                                        {ref.tags.slice(0, 2).map((tag) => (
                                            <span
                                                key={tag}
                                                className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs"
                                            >
                                                {tag}
                                            </span>
                                        ))}
                                        {ref.tags.length > 2 && (
                                            <span className="text-xs text-gray-400">+{ref.tags.length - 2}</span>
                                        )}
                                    </div>
                                )}
                                {ref.folderId && (
                                    <p className="text-xs text-gray-400 mt-1 truncate">
                                        {folders.find((folder) => folder.id === ref.folderId)?.name || '未知分组'}
                                    </p>
                                )}
                            </div>
                            {/* 删除按钮 */}
                            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {deleteConfirmId === ref.id ? (
                                    <div className="flex gap-1">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleDelete(ref.id);
                                            }}
                                            className="px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700"
                                        >
                                            确认
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setDeleteConfirmId(null);
                                            }}
                                            className="px-2 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600"
                                        >
                                            取消
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setDeleteConfirmId(ref.id);
                                        }}
                                        className="p-1 bg-red-500 text-white rounded-full hover:bg-red-600 w-6 h-6 flex items-center justify-center text-xs"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* 图片详情弹窗 */}
            {detailImage && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
                    onClick={() => setDetailImage(null)}
                >
                    <div
                        className="bg-white rounded-lg p-6 w-full max-w-2xl shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold truncate">{detailImage.name}</h3>
                            <button
                                onClick={() => setDetailImage(null)}
                                className="text-gray-500 hover:text-gray-700 text-xl"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="mb-4 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center max-h-96">
                            <img
                                src={toAssetUrl(detailImage.filePath)}
                                alt={detailImage.name}
                                className="max-w-full max-h-96 object-contain"
                            />
                        </div>
                        <div className="space-y-2 text-sm">
                            <div className="flex">
                                <span className="text-gray-500 w-20">路径:</span>
                                <span className="text-gray-900 font-mono text-xs break-all">{detailImage.filePath}</span>
                            </div>
                            <div className="flex">
                                <span className="text-gray-500 w-20">尺寸:</span>
                                <span className="text-gray-900">{detailImage.width} × {detailImage.height}</span>
                            </div>
                            <div className="flex">
                                <span className="text-gray-500 w-20">大小:</span>
                                <span className="text-gray-900">{formatSize(detailImage.byteLength)}</span>
                            </div>
                            <div className="flex">
                                <span className="text-gray-500 w-20">标签:</span>
                                <input
                                    type="text"
                                    value={detailTags}
                                    onChange={(e) => setDetailTags(e.target.value)}
                                    className="flex-1 px-3 py-1 border border-gray-300 rounded text-sm"
                                    placeholder="标签用逗号分隔"
                                />
                            </div>
                            <div className="flex">
                                <span className="text-gray-500 w-20">分组:</span>
                                <select
                                    value={detailFolderId || ''}
                                    onChange={(e) => setDetailFolderId(e.target.value || null)}
                                    className="flex-1 px-3 py-1 border border-gray-300 rounded text-sm"
                                >
                                    <option value="">未分组</option>
                                    {folders.map((folder) => (
                                        <option key={folder.id} value={folder.id}>{folder.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex">
                                <span className="text-gray-500 w-20">创建时间:</span>
                                <span className="text-gray-900">{new Date(detailImage.createdAt).toLocaleString('zh-CN')}</span>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 mt-4">
                            <button
                                onClick={handleSaveDetail}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
                            >
                                <Save size={16} className="inline mr-2" />保存信息
                            </button>
                            <button
                                onClick={() => {
                                    handleDelete(detailImage.id);
                                }}
                                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm"
                            >
                                <Trash2 size={16} className="inline mr-2" />删除此图
                            </button>
                            <button
                                onClick={() => setDetailImage(null)}
                                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                            >
                                关闭
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReferencesPage;
