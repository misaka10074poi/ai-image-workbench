import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Copy, FolderOpen, Grid2x2, Heart, Images, List, Play, Tags, Trash2, X } from 'lucide-react';
import { useResultStore } from '../stores/useResultStore';
import { useFolderStore } from '../stores/useFolderStore';
import type { ResultImage } from '../types';
import { toAssetUrl } from '../utils/assetUrl';

type GalleryMode = 'groups' | 'grid' | 'list';

const ResultsPage: React.FC = () => {
    const {
        results, selectedIds, filter, isLoading, fetchResults, toggleSelect, selectAll, clearSelection,
        setFilter, batchUpdate, updateResult, deleteResults, rerunJob,
    } = useResultStore();
    const { folders, fetchFolders, addFolder } = useFolderStore();
    const [mode, setMode] = useState<GalleryMode>('groups');
    const [manageMode, setManageMode] = useState(false);
    const [tagFilter, setTagFilter] = useState('');
    const [folderFilter, setFolderFilter] = useState('');
    const [newFolderName, setNewFolderName] = useState('');
    const [groupId, setGroupId] = useState<string | null>(null);
    const [preview, setPreview] = useState<ResultImage | null>(null);
    const [note, setNote] = useState('');
    const [tagInput, setTagInput] = useState('');
    const [showTags, setShowTags] = useState(false);
    const [copied, setCopied] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
    const [promoteResult, setPromoteResult] = useState<ResultImage | null>(null);
    const [promoteTitle, setPromoteTitle] = useState('');
    const [promoteFolderId, setPromoteFolderId] = useState('');
    const [promoteTags, setPromoteTags] = useState('');
    const [promoteFavorite, setPromoteFavorite] = useState(false);
    const [promptFolders, setPromptFolders] = useState<Array<{ id: string; name: string }>>([]);
    const [promoting, setPromoting] = useState(false);

    useEffect(() => { fetchResults(); fetchFolders('result'); }, [fetchResults, fetchFolders]);

    const allTags = useMemo(() => Array.from(new Set(results.flatMap((r) => r.tags))).sort(), [results]);
    const filtered = useMemo(() => results.filter((r) => {
        const keyword = filter.toLowerCase();
        if (keyword && !r.promptSnapshot.toLowerCase().includes(keyword) && !(r.promptTitleSnapshot || '').toLowerCase().includes(keyword) && !(r.quickBatchTitle || '').toLowerCase().includes(keyword)) return false;
        if (tagFilter && !r.tags.includes(tagFilter)) return false;
        if (folderFilter && (r.folderId || '') !== folderFilter) return false;
        return true;
    }), [results, filter, tagFilter, folderFilter]);
    const grouped = useMemo(() => {
        const groups = new Map<string, ResultImage[]>();
        for (const item of filtered) {
            const key = item.promptId ? `prompt:${item.promptId}` : item.quickBatchId ? `quick:${item.quickBatchId}` : `snapshot:${item.promptSnapshot}`;
            const current = groups.get(key) || [];
            current.push(item);
            groups.set(key, current);
        }
        return Array.from(groups.entries()).map(([id, items]) => ({
            id, items, cover: items[0], favorite: items.some((item) => item.favorite),
        }));
    }, [filtered]);
    const resultGroupKey = (r: ResultImage) => r.promptId ? `prompt:${r.promptId}` : r.quickBatchId ? `quick:${r.quickBatchId}` : `snapshot:${r.promptSnapshot}`;
    const shownResults = groupId ? filtered.filter((r) => resultGroupKey(r) === groupId) : filtered;
    const groupTitle = (r: ResultImage) => r.promptTitleSnapshot || r.quickBatchTitle || r.promptSnapshot.slice(0, 42);
    const openPreview = (result: ResultImage) => { setPreview(result); setNote(result.note || ''); };
    const formatDate = (value: string) => new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

    const locateFile = async (result: ResultImage) => {
        const response = await fetch(`http://localhost:3000/api/results/${result.id}/locate`, { method: 'POST' });
        const data = await response.json();
        const filePath = data?.data?.filePath || result.filePath;
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.showItemInFolder) await electronAPI.showItemInFolder(filePath);
        else window.alert(filePath);
    };
    const copyPrompt = async (value: string) => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
    };
    const remove = async (ids: string[]) => {
        if (!window.confirm(`确定删除 ${ids.length} 张成图及其原图文件？任务与日志会保留。`)) return;
        await deleteResults(ids);
        setPreview(null);
    };
    const toggleAll = () => {
        const ids = shownResults.map((r) => r.id);
        const selectedVisible = ids.every((id) => selectedIds.includes(id));
        if (selectedVisible) clearSelection(); else selectAll(ids);
    };
    const createFolder = async () => {
        if (!newFolderName.trim()) return;
        await addFolder(newFolderName.trim(), 'result');
        setNewFolderName('');
    };
    const beginPromote = async (result: ResultImage) => {
        setPromoteResult(result);
        setPromoteTitle(result.quickBatchTitle || result.promptTitleSnapshot || result.promptSnapshot.slice(0, 32));
        setPromoteFolderId('');
        setPromoteTags('');
        setPromoteFavorite(result.favorite);
        const response = await fetch('http://localhost:3000/api/folders?type=prompt');
        const data = await response.json();
        if (data.success) setPromptFolders(data.data);
    };
    const promote = async () => {
        if (!promoteResult?.quickBatchId || !promoteTitle.trim()) return;
        setPromoting(true);
        try {
            const response = await fetch(`http://localhost:3000/api/quick-batches/${promoteResult.quickBatchId}/promote`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: promoteTitle.trim(),
                    folderId: promoteFolderId || null,
                    tags: promoteTags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
                    favorite: promoteFavorite,
                }),
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.message || '保存失败');
            await fetchResults();
            setPromoteResult(null);
            setPreview(null);
            setGroupId(null);
            setMode('groups');
            clearSelection();
        } catch (error) {
            window.alert(error instanceof Error ? error.message : '保存失败');
        } finally {
            setPromoting(false);
        }
    };

    return (
        <div className="p-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                    {groupId && <button title="返回分组" onClick={() => { setGroupId(null); clearSelection(); }} className="w-10 h-10 inline-flex items-center justify-center border rounded-lg"><ArrowLeft size={18} /></button>}
                    <div>
                        <h2 className="text-2xl font-bold">结果图库</h2>
                        <p className="text-sm text-gray-500">{groupId ? `当前组共 ${shownResults.length} 张` : `共 ${filtered.length} 张成图`}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => { setManageMode(!manageMode); clearSelection(); }} className={`px-4 py-2 border rounded-lg text-sm ${manageMode ? 'bg-teal-50 text-teal-700 border-teal-600' : ''}`}>{manageMode ? '退出管理' : '管理'}</button>
                    <div className="inline-flex border rounded-lg overflow-hidden">
                        <button title="按提示词分组" onClick={() => { setMode('groups'); setGroupId(null); }} className={`w-10 h-10 inline-flex items-center justify-center ${mode === 'groups' ? 'bg-teal-600 text-white' : ''}`}><Images size={18} /></button>
                        <button title="网格" onClick={() => setMode('grid')} className={`w-10 h-10 inline-flex items-center justify-center ${mode === 'grid' ? 'bg-teal-600 text-white' : ''}`}><Grid2x2 size={18} /></button>
                        <button title="列表" onClick={() => setMode('list')} className={`w-10 h-10 inline-flex items-center justify-center ${mode === 'list' ? 'bg-teal-600 text-white' : ''}`}><List size={18} /></button>
                    </div>
                </div>
            </div>

            <div className="bg-white p-3 rounded-lg shadow mb-4 flex gap-3 flex-wrap">
                <input className="flex-1 min-w-[260px] px-4 py-2 border rounded-lg" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="搜索提示词或标题..." />
                <select className="px-4 py-2 border rounded-lg" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                    <option value="">所有标签</option>{allTags.map((tag) => <option value={tag} key={tag}>{tag}</option>)}
                </select>
                <select className="px-4 py-2 border rounded-lg" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
                    <option value="">全部分组</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                </select>
                <input className="px-3 py-2 border rounded-lg w-44" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="新建结果分组" />
                <button onClick={createFolder} className="px-3 py-2 border rounded-lg">新建</button>
            </div>

            {manageMode && shownResults.length > 0 && (
                <div className="bg-white p-3 rounded-lg shadow mb-4 flex items-center gap-2 flex-wrap">
                    <label className="inline-flex gap-2 items-center mr-2"><input type="checkbox" checked={shownResults.length > 0 && shownResults.every((r) => selectedIds.includes(r.id))} onChange={toggleAll} />全选当前{groupId ? '分组' : '结果'}</label>
                    <span className="text-sm text-gray-500">已选 {selectedIds.length} 张</span>
                    <button disabled={!selectedIds.length} onClick={() => batchUpdate(selectedIds, { favorite: true })} className="px-3 py-2 border rounded-lg text-sm">收藏</button>
                    <button disabled={!selectedIds.length} onClick={() => batchUpdate(selectedIds, { favorite: false })} className="px-3 py-2 border rounded-lg text-sm">取消收藏</button>
                    <button disabled={!selectedIds.length} onClick={() => setShowTags(true)} className="px-3 py-2 border rounded-lg text-sm inline-flex items-center gap-1"><Tags size={15} />添加标签</button>
                    <select disabled={!selectedIds.length} defaultValue="" onChange={(e) => { batchUpdate(selectedIds, { folderId: e.target.value || null }); e.currentTarget.value = ''; }} className="px-3 py-2 border rounded-lg text-sm">
                        <option value="" disabled>移动到分组</option><option value="">未分组</option>{folders.map((f) => <option value={f.id} key={f.id}>{f.name}</option>)}
                    </select>
                    <button disabled={!selectedIds.length} onClick={() => remove(selectedIds)} className="px-3 py-2 border border-red-300 text-red-600 rounded-lg text-sm">批量删除</button>
                </div>
            )}

            {isLoading ? <div className="bg-white rounded-lg p-8 text-center">加载中...</div> : filtered.length === 0 ? <div className="bg-white rounded-lg p-8 text-center text-gray-500">暂无成图</div> :
                mode === 'groups' && !groupId ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                        {grouped.map((group) => (
                            <button key={group.id} onClick={() => { setGroupId(group.id); setMode('grid'); }} className="bg-white rounded-lg shadow overflow-hidden text-left hover:shadow-md">
                                <img loading="lazy" src={toAssetUrl(group.cover.thumbnailPath)} alt={groupTitle(group.cover)} className="w-full aspect-square object-cover" />
                                <div className="p-3">
                                    <div className="flex justify-between gap-2"><p className="font-medium text-sm truncate">{groupTitle(group.cover)}</p>{group.favorite && <Heart size={15} className="fill-rose-500 text-rose-500 shrink-0" />}</div>
                                    <p className="text-xs text-gray-500 mt-1">{group.items.length} 张 · 最新 {formatDate(group.cover.createdAt)}</p>
                                </div>
                            </button>
                        ))}
                    </div>
                ) : mode === 'list' ? (
                    <div className="bg-white rounded-lg shadow divide-y">
                        {shownResults.map((result) => (
                            <div key={result.id} className="flex items-center gap-4 px-4 py-3">
                                {manageMode && <input type="checkbox" checked={selectedIds.includes(result.id)} onChange={() => toggleSelect(result.id)} onClick={(e) => e.stopPropagation()} />}
                                <img src={toAssetUrl(result.thumbnailPath)} alt={groupTitle(result)} onClick={() => manageMode ? toggleSelect(result.id) : openPreview(result)} className="w-16 h-16 object-cover rounded cursor-pointer" />
                                <div className="min-w-0 flex-1"><p className="font-medium truncate">{groupTitle(result)}</p><p className="text-sm text-gray-500 truncate">{result.promptSnapshot}</p></div>
                                {result.favorite && <Heart size={17} className="fill-rose-500 text-rose-500" />}
                                <span className="text-sm text-gray-500">{result.width}x{result.height}</span>
                                <button onClick={() => openPreview(result)} className="px-3 py-2 border rounded-lg">查看</button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                        {shownResults.map((result) => (
                            <div key={result.id} className={`relative bg-white rounded-lg shadow overflow-hidden ${selectedIds.includes(result.id) ? 'ring-2 ring-teal-600' : ''}`}>
                                {manageMode && <input type="checkbox" checked={selectedIds.includes(result.id)} onChange={() => toggleSelect(result.id)} onClick={(e) => e.stopPropagation()} className="absolute top-2 left-2 z-10 w-5 h-5" />}
                                <button aria-label={`查看 ${groupTitle(result)}`} onClick={() => manageMode ? toggleSelect(result.id) : openPreview(result)} className="block w-full"><img loading="lazy" alt={groupTitle(result)} src={toAssetUrl(result.thumbnailPath)} className="w-full aspect-square object-cover" /></button>
                                <div className="p-2.5">
                                    <div className="flex gap-2 items-center"><p className="text-sm font-medium truncate flex-1">{groupTitle(result)}</p><button title="收藏" onClick={() => updateResult(result.id, { favorite: !result.favorite })}><Heart size={17} className={result.favorite ? 'fill-rose-500 text-rose-500' : 'text-gray-400'} /></button></div>
                                    <p className="text-xs text-gray-500 mt-1">{result.width}x{result.height} · {formatDate(result.createdAt)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

            {showTags && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowTags(false)}>
                    <div className="bg-white rounded-lg p-5 w-96" onClick={(e) => e.stopPropagation()}>
                        <h3 className="font-bold mb-3">为 {selectedIds.length} 张成图添加标签</h3>
                        <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} className="w-full border rounded-lg p-2" placeholder="标签用逗号分隔" />
                        <div className="flex justify-end gap-2 mt-4"><button onClick={() => setShowTags(false)} className="px-3 py-2 border rounded-lg">取消</button><button onClick={async () => { await batchUpdate(selectedIds, { addTags: tagInput.split(/[,，]/).map((x) => x.trim()).filter(Boolean) }); setTagInput(''); setShowTags(false); }} className="px-3 py-2 bg-teal-600 text-white rounded-lg">添加</button></div>
                    </div>
                </div>
            )}

            {preview && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50" onClick={() => setPreview(null)}>
                    <div className="bg-white rounded-lg w-[min(1360px,calc(100vw-48px))] h-[min(820px,calc(100vh-48px))] p-4 flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-3 shrink-0"><h3 className="font-bold truncate">{groupTitle(preview)}</h3><button title="关闭详情" className="w-10 h-10 inline-flex items-center justify-center" onClick={() => setPreview(null)}><X size={20} /></button></div>
                        <div className="grid grid-cols-[minmax(420px,1.65fr)_minmax(330px,1fr)] gap-4 min-h-0 flex-1">
                            <div className="bg-gray-100 rounded-lg min-h-0 flex items-center justify-center overflow-hidden"><img alt={groupTitle(preview)} src={toAssetUrl(preview.filePath)} className="max-w-full max-h-full object-contain" /></div>
                            <div className="min-h-0 flex flex-col gap-3">
                                <div className="flex items-center gap-2 shrink-0">
                                    <button title="收藏" onClick={async () => { await updateResult(preview.id, { favorite: !preview.favorite }); setPreview({ ...preview, favorite: !preview.favorite }); }} className="w-10 h-10 border rounded-lg inline-flex items-center justify-center"><Heart size={18} className={preview.favorite ? 'fill-rose-500 text-rose-500' : ''} /></button>
                                    <button onClick={() => copyPrompt(preview.promptSnapshot)} className="px-3 h-10 border rounded-lg inline-flex items-center gap-2"><Copy size={16} />{copied ? '已复制' : '复制提示词'}</button>
                                    <button onClick={() => locateFile(preview)} className="w-10 h-10 border rounded-lg inline-flex items-center justify-center" title="定位原图"><FolderOpen size={17} /></button>
                                    <button onClick={() => rerunJob(preview.id)} className="w-10 h-10 border rounded-lg inline-flex items-center justify-center" title="重跑"><Play size={17} /></button>
                                </div>
                                {preview.sourceType === 'quick' && !preview.promptId && (
                                    <button onClick={() => beginPromote(preview)} className="h-10 px-3 border border-teal-300 text-teal-700 rounded-lg inline-flex self-start items-center gap-2 text-sm" title="另存为提示词"><BookmarkPlus size={17} />另存为提示词</button>
                                )}
                                <div className="border rounded-lg p-3 bg-gray-50 min-h-[120px] max-h-[230px] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{preview.promptSnapshot}</div>
                                <div className="text-sm space-y-2 overflow-y-auto">
                                    <p><span className="text-gray-500">生成信息：</span>{preview.width} x {preview.height} · {preview.model} · {preview.quality}</p>
                                    <p><span className="text-gray-500">时间：</span>{formatDate(preview.createdAt)} · 耗时 {preview.durationMs ? `${(preview.durationMs / 1000).toFixed(1)}s` : '-'}</p>
                                    <div><span className="text-gray-500">参考图：</span>{preview.referenceSnapshots.length ? <div className="flex gap-2 flex-wrap mt-2">{preview.referenceSnapshots.map((ref) => <div key={ref.id} className="border rounded p-1 flex items-center gap-2"><img alt={ref.name} src={toAssetUrl(ref.thumbnail)} className="w-9 h-9 object-cover rounded" /><span className="text-xs max-w-28 truncate">{ref.name}</span></div>)}</div> : '无'}</div>
                                    <p className="break-all"><span className="text-gray-500">文件：</span>{preview.filePath}</p>
                                </div>
                                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="备注" className="w-full border rounded-lg p-2 text-sm mt-auto shrink-0" />
                                <div className="flex justify-between shrink-0">
                                    <button onClick={() => confirmDelete === preview.id ? remove([preview.id]) : setConfirmDelete(preview.id)} className="px-3 h-10 border border-red-300 text-red-600 rounded-lg inline-flex items-center gap-2"><Trash2 size={16} />{confirmDelete === preview.id ? '确认删除' : '删除'}</button>
                                    <button onClick={async () => { await updateResult(preview.id, { note }); setPreview({ ...preview, note }); }} className="px-4 h-10 bg-teal-600 text-white rounded-lg">保存备注</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {promoteResult && (
                <div className="fixed inset-0 bg-black/55 flex items-center justify-center z-[60]" onClick={() => setPromoteResult(null)}>
                    <div className="bg-white rounded-lg p-5 w-[460px] shadow-md" onClick={(event) => event.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold">另存为提示词</h3>
                            <button onClick={() => setPromoteResult(null)} className="w-10 h-10 inline-flex items-center justify-center"><X size={19} /></button>
                        </div>
                        <p className="text-sm text-gray-500 mb-3">保存后，本批已有成图会转入新提示词的长期分组。</p>
                        <label className="text-sm">标题
                            <input value={promoteTitle} onChange={(event) => setPromoteTitle(event.target.value)} className="block mt-1 mb-3 w-full h-10 px-3 border rounded-lg" />
                        </label>
                        <label className="text-sm">提示词分组
                            <select value={promoteFolderId} onChange={(event) => setPromoteFolderId(event.target.value)} className="block mt-1 mb-3 w-full h-10 px-3 border rounded-lg">
                                <option value="">未分组</option>
                                {promptFolders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                            </select>
                        </label>
                        <label className="text-sm">标签
                            <input value={promoteTags} onChange={(event) => setPromoteTags(event.target.value)} placeholder="使用逗号分隔" className="block mt-1 mb-3 w-full h-10 px-3 border rounded-lg" />
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm mb-5"><input type="checkbox" checked={promoteFavorite} onChange={(event) => setPromoteFavorite(event.target.checked)} />同时收藏提示词</label>
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setPromoteResult(null)} className="h-10 px-4 border rounded-lg">取消</button>
                            <button disabled={promoting || !promoteTitle.trim()} onClick={promote} className="h-10 px-4 rounded-lg bg-teal-600 text-white">{promoting ? '保存中...' : '保存并归组'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ResultsPage;
