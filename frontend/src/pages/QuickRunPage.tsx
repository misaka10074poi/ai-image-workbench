import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ImagePlus, LoaderCircle, Play, RefreshCcw, RotateCcw, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useReferenceStore } from '../stores/useReferenceStore';
import type { ImageRatio, QuickBatch, QuickJobRequest } from '../types';
import { toAssetUrl } from '../utils/assetUrl';

const API_BASE = 'http://localhost:3000';

const QuickRunPage: React.FC = () => {
    const navigate = useNavigate();
    const { references, fetchReferences } = useReferenceStore();
    const fileRef = useRef<HTMLInputElement | null>(null);
    const [batchTitle, setBatchTitle] = useState('');
    const [prompt, setPrompt] = useState('');
    const [selectedReferenceIds, setSelectedReferenceIds] = useState<string[]>([]);
    const [ratio, setRatio] = useState<ImageRatio>('16:9');
    const [quality, setQuality] = useState('medium');
    const [repeatCount, setRepeatCount] = useState(1);
    const [maxReferences, setMaxReferences] = useState(4);
    const [showReferences, setShowReferences] = useState(false);
    const [recent, setRecent] = useState<QuickBatch[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [feedback, setFeedback] = useState('');

    const fetchRecent = async () => {
        const response = await fetch(`${API_BASE}/api/quick-batches/recent?limit=20`);
        const data = await response.json();
        if (data.success) setRecent(data.data);
    };

    useEffect(() => {
        fetchReferences();
        fetchRecent();
        fetch(`${API_BASE}/api/settings`).then((response) => response.json()).then((data) => {
            if (data.success && data.data.maxReferenceImages) setMaxReferences(data.data.maxReferenceImages);
        }).catch(() => undefined);
        const timer = window.setInterval(fetchRecent, 4000);
        return () => window.clearInterval(timer);
    }, [fetchReferences]);

    const toggleReference = (id: string) => {
        setSelectedReferenceIds((current) => {
            if (current.includes(id)) return current.filter((value) => value !== id);
            if (current.length >= maxReferences) {
                setFeedback(`一次最多选择 ${maxReferences} 张参考图`);
                return current;
            }
            return [...current, id];
        });
    };

    const uploadAndSelect = async (files: File[]) => {
        if (!files.length) return;
        setUploading(true);
        setFeedback('');
        try {
            const ids: string[] = [];
            for (const file of files) {
                const body = new FormData();
                body.append('image', file);
                body.append('name', file.name);
                const response = await fetch(`${API_BASE}/api/references/upload`, { method: 'POST', body });
                const data = await response.json();
                if (!data.success) throw new Error(data.message || '参考图上传失败');
                ids.push(data.data.id);
            }
            setSelectedReferenceIds((current) => [...new Set([...current, ...ids])].slice(0, maxReferences));
            await fetchReferences();
            setShowReferences(true);
            setFeedback('参考图已加入图库并选中');
        } catch (error) {
            setFeedback(error instanceof Error ? error.message : '参考图上传失败');
        } finally {
            setUploading(false);
        }
    };

    const submit = async () => {
        if (!prompt.trim()) {
            setFeedback('请先输入提示词');
            return;
        }
        setSubmitting(true);
        setFeedback('');
        const request: QuickJobRequest = {
            batchTitle: batchTitle.trim() || undefined,
            promptSnapshot: prompt.trim(),
            referenceImageIds: selectedReferenceIds,
            ratio,
            quality,
            maxRetries: 1,
            repeatCount,
        };
        try {
            const response = await fetch(`${API_BASE}/api/jobs/quick-create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request),
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.message || '任务提交失败');
            setFeedback(`已提交 ${data.data.jobs.length} 个任务，输入内容会保留以便继续微调`);
            await fetchRecent();
        } catch (error) {
            setFeedback(error instanceof Error ? error.message : '任务提交失败');
        } finally {
            setSubmitting(false);
        }
    };

    const statusSummary = (batch: QuickBatch) => {
        const count = batch.statusCounts || {};
        if (count.running || count.retrying) return `运行中 ${Number(count.running || 0) + Number(count.retrying || 0)}`;
        if (count.queued) return `排队 ${count.queued}`;
        if (count.failed) return `失败 ${count.failed}`;
        return `完成 ${batch.completedCount}/${batch.jobCount}`;
    };
    const statusTone = (batch: QuickBatch) => {
        if (batch.statusCounts.failed) return 'bg-red-50 text-red-700';
        if (batch.statusCounts.running || batch.statusCounts.retrying) return 'bg-blue-50 text-blue-700';
        if (batch.statusCounts.queued) return 'bg-gray-100 text-gray-700';
        return 'bg-emerald-50 text-emerald-700';
    };
    const selectedReferences = useMemo(() => references.filter((ref) => selectedReferenceIds.includes(ref.id)), [references, selectedReferenceIds]);
    const formatDate = (value: string) => new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

    return (
        <div className="p-6 h-full overflow-hidden">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h2 className="text-2xl font-bold">快速跑图</h2>
                    <p className="text-sm text-gray-500 mt-1">临时提示词只保存在任务和结果中，不进入提示词库</p>
                </div>
                <button onClick={fetchRecent} className="h-10 px-3 border rounded-lg inline-flex items-center gap-2 text-sm"><RefreshCcw size={16} />刷新批次</button>
            </div>
            <div className="grid grid-cols-[minmax(400px,0.95fr)_minmax(460px,1.2fr)] gap-4 h-[calc(100%-64px)] min-h-0">
                <section className="bg-white rounded-lg shadow p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
                    <label className="text-sm font-medium">批次名称（可选）</label>
                    <input value={batchTitle} onChange={(event) => setBatchTitle(event.target.value)} className="h-10 px-3 border rounded-lg" placeholder="留空时使用提示词开头作为名称" />
                    <label className="text-sm font-medium mt-1">提示词</label>
                    <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={9} className="border rounded-lg p-3 resize-y leading-relaxed" placeholder="输入这一次想生成的画面描述..." />

                    <button onClick={() => setShowReferences(!showReferences)} className="h-10 border rounded-lg px-3 flex items-center justify-between text-sm">
                        <span>参考图（可选） · 已选 {selectedReferenceIds.length}/{maxReferences}</span>
                        {showReferences ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                    </button>
                    {showReferences && (
                        <div className="border rounded-lg p-3 space-y-3">
                            <div className="flex items-center gap-2">
                                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => {
                                    uploadAndSelect(Array.from(event.target.files || []));
                                    event.currentTarget.value = '';
                                }} />
                                <button disabled={uploading} onClick={() => fileRef.current?.click()} className="h-10 px-3 border rounded-lg inline-flex gap-2 items-center text-sm">
                                    {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
                                    上传并选中
                                </button>
                                <button onClick={() => setSelectedReferenceIds([])} className="h-10 px-3 border rounded-lg text-sm">清除选择</button>
                            </div>
                            <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                                {references.map((ref) => (
                                    <button type="button" key={ref.id} onClick={() => toggleReference(ref.id)} title={ref.name} className={`rounded-lg overflow-hidden border text-left ${selectedReferenceIds.includes(ref.id) ? 'ring-2 ring-teal-600 border-teal-600' : ''}`}>
                                        <img src={toAssetUrl(ref.thumbnailPath)} className="w-full aspect-square object-cover" alt={ref.name} />
                                        <p className="px-1.5 py-1 text-xs truncate">{ref.name}</p>
                                    </button>
                                ))}
                                {!references.length && <p className="col-span-4 text-sm text-gray-500">尚无参考图，可直接上传或不带图生成。</p>}
                            </div>
                        </div>
                    )}
                    {!showReferences && selectedReferences.length > 0 && (
                        <div className="flex gap-2 overflow-hidden">
                            {selectedReferences.map((ref) => <img key={ref.id} title={ref.name} src={toAssetUrl(ref.thumbnailPath)} className="w-12 h-12 object-cover rounded border" alt={ref.name} />)}
                        </div>
                    )}

                    <div className="grid grid-cols-3 gap-3 mt-1">
                        <label className="text-sm">比例
                            <select value={ratio} onChange={(event) => setRatio(event.target.value as ImageRatio)} className="h-10 border rounded-lg px-2 mt-1 w-full">
                                <option value="16:9">16:9 · 3840x2160</option>
                                <option value="9:16">9:16 · 2160x3840</option>
                                <option value="1:1">1:1 · 2880x2880</option>
                            </select>
                        </label>
                        <label className="text-sm">质量
                            <select value={quality} onChange={(event) => setQuality(event.target.value)} className="h-10 border rounded-lg px-2 mt-1 w-full">
                                <option value="low">low</option>
                                <option value="medium">medium</option>
                                <option value="high">high</option>
                            </select>
                        </label>
                        <label className="text-sm">张数
                            <input type="number" min={1} max={100} value={repeatCount} onChange={(event) => setRepeatCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="h-10 border rounded-lg px-2 mt-1 w-full" />
                        </label>
                    </div>
                    {feedback && <p className="text-sm text-teal-700 bg-teal-50 rounded-lg p-2">{feedback}</p>}
                    <div className="flex gap-2 mt-auto pt-2">
                        <button disabled={submitting || !prompt.trim()} onClick={submit} className="h-11 flex-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg inline-flex items-center justify-center gap-2">
                            {submitting ? <LoaderCircle size={18} className="animate-spin" /> : <Play size={18} />}
                            提交跑图任务
                        </button>
                        <button onClick={() => { setBatchTitle(''); setPrompt(''); setSelectedReferenceIds([]); setRatio('16:9'); setQuality('medium'); setRepeatCount(1); setFeedback(''); }} className="h-11 px-4 border rounded-lg inline-flex items-center gap-2"><RotateCcw size={16} />清空</button>
                    </div>
                </section>

                <section className="bg-white rounded-lg shadow p-4 flex flex-col min-h-0">
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="font-semibold">最近快速批次</h3>
                        <span className="text-sm text-gray-500">最近 {recent.length} 批</span>
                    </div>
                    <div className="overflow-y-auto space-y-3 pr-1">
                        {recent.map((batch) => (
                            <article key={batch.id} className="border rounded-lg p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-medium truncate">{batch.title}</p>
                                        <p className="text-xs text-gray-500 mt-1">{batch.ratio} · {batch.quality} · {formatDate(batch.createdAt)}{batch.promotedPromptId ? ' · 已保存到提示词库' : ''}</p>
                                    </div>
                                    <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs ${statusTone(batch)}`}>{statusSummary(batch)}</span>
                                </div>
                                <p className="text-sm text-gray-600 mt-2 line-clamp-2">{batch.promptSnapshot}</p>
                                <div className="mt-3 flex items-center gap-2">
                                    {batch.results.slice(0, 4).map((result) => (
                                        <button key={result.id} title="在结果图库中查看" onClick={() => navigate('/results')} className="w-14 h-14 rounded overflow-hidden border">
                                            <img src={toAssetUrl(result.thumbnailPath)} alt={batch.title} className="w-full h-full object-cover" />
                                        </button>
                                    ))}
                                    {!batch.results.length && <div className="w-14 h-14 rounded border border-dashed flex items-center justify-center text-gray-400"><ImagePlus size={19} /></div>}
                                    {batch.completedCount > 4 && <span className="text-sm text-gray-500">+{batch.completedCount - 4}</span>}
                                    {batch.results.length > 0 && <button onClick={() => navigate('/results')} className="ml-auto h-9 px-3 border rounded-lg text-sm">查看结果</button>}
                                </div>
                            </article>
                        ))}
                        {!recent.length && <div className="border border-dashed rounded-lg py-16 text-center text-gray-500">尚未提交快速跑图任务</div>}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default QuickRunPage;
