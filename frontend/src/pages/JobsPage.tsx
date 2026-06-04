import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, ChevronUp, FileArchive, Pause, Play, Plus, X } from 'lucide-react';
import { useJobStore } from '../stores/useJobStore';
import { usePromptStore } from '../stores/usePromptStore';
import { useReferenceStore } from '../stores/useReferenceStore';
import type { JobStatus, ImageRatio, Job, AppLog } from '../types';
import { toAssetUrl } from '../utils/assetUrl';

/**
 * 跑图任务页面
 * 提交新任务、查看任务状态、管理任务队列
 */
const JobsPage: React.FC = () => {
    const {
        jobs,
        isLoading,
        isQueuePaused,
        fetchJobs,
        submitJobs,
        pauseQueue,
        resumeQueue,
        cancelJobs,
        retryJobs,
        archiveCompletedJobs,
    } = useJobStore();

    const { prompts, fetchPrompts } = usePromptStore();
    const { references, fetchReferences } = useReferenceStore();

    const [showSubmitModal, setShowSubmitModal] = useState(false);
    const [selectedPromptIds, setSelectedPromptIds] = useState<string[]>([]);
    const [selectedReferenceIds, setSelectedReferenceIds] = useState<string[]>([]);
    const [selectedRatio, setSelectedRatio] = useState<ImageRatio>('16:9');
    const [selectedQuality, setSelectedQuality] = useState('medium');
    const [repeatCount, setRepeatCount] = useState(1);
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [checkedJobIds, setCheckedJobIds] = useState<Set<string>>(new Set());
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [promptsExpanded, setPromptsExpanded] = useState(true);
    const [referencesExpanded, setReferencesExpanded] = useState(false);
    const [detailJob, setDetailJob] = useState<Job | null>(null);
    const [detailLogs, setDetailLogs] = useState<AppLog[]>([]);

    useEffect(() => {
        fetchJobs();
        fetchPrompts();
        fetchReferences();
    }, [fetchJobs, fetchPrompts, fetchReferences]);

    // 状态筛选
    const filteredJobs = useMemo(() => {
        if (!statusFilter) return jobs;
        return jobs.filter((j) => j.status === statusFilter);
    }, [jobs, statusFilter]);

    // 统计
    const stats = useMemo(() => {
        const queued = jobs.filter((j) => j.status === 'queued').length;
        const running = jobs.filter((j) => j.status === 'running' || j.status === 'retrying').length;
        const succeeded = jobs.filter((j) => j.status === 'succeeded').length;
        const failed = jobs.filter((j) => j.status === 'failed').length;
        const canceled = jobs.filter((j) => j.status === 'canceled').length;
        return { queued, running, succeeded, failed, canceled };
    }, [jobs]);

    const togglePromptSelect = (id: string) => {
        setSelectedPromptIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const toggleReferenceSelect = (id: string) => {
        setSelectedReferenceIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleSubmitJobs = async () => {
        if (selectedPromptIds.length === 0) return;
        setIsSubmitting(true);
        try {
            await submitJobs({
                promptIds: selectedPromptIds,
                referenceImageIds: selectedReferenceIds,
                ratio: selectedRatio,
                quality: selectedQuality,
                maxRetries: 1,
                repeatCount,
            });
            setShowSubmitModal(false);
            setSelectedPromptIds([]);
            setSelectedReferenceIds([]);
            setRepeatCount(1);
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleJobCheck = (id: string) => {
        setCheckedJobIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const toggleAllJobs = () => {
        if (checkedJobIds.size === filteredJobs.length) {
            setCheckedJobIds(new Set());
        } else {
            setCheckedJobIds(new Set(filteredJobs.map((j) => j.id)));
        }
    };

    const handleBatchCancel = async () => {
        const ids = Array.from(checkedJobIds);
        if (ids.length === 0) return;
        if (!window.confirm(`确定取消 ${ids.length} 个任务吗？`)) return;
        await cancelJobs(ids);
        setCheckedJobIds(new Set());
    };

    const handleBatchRetry = async () => {
        const ids = Array.from(checkedJobIds);
        if (ids.length === 0) return;
        if (!window.confirm(`确定重试 ${ids.length} 个任务吗？`)) return;
        await retryJobs(ids);
        setCheckedJobIds(new Set());
    };

    const openDetail = async (job: Job) => {
        setDetailJob(job);
        const response = await fetch(`http://localhost:3000/api/logs?jobId=${job.id}`);
        const data = await response.json();
        setDetailLogs(data.success ? data.data : []);
    };

    const getStatusBadge = (status: JobStatus) => {
        const config: Record<string, { bg: string; text: string; label: string }> = {
            queued: { bg: 'bg-gray-100', text: 'text-gray-700', label: '排队中' },
            running: { bg: 'bg-blue-100', text: 'text-blue-700', label: '运行中' },
            retrying: { bg: 'bg-yellow-100', text: 'text-yellow-700', label: '重试中' },
            succeeded: { bg: 'bg-green-100', text: 'text-green-700', label: '成功' },
            failed: { bg: 'bg-red-100', text: 'text-red-700', label: '失败' },
            canceled: { bg: 'bg-gray-100', text: 'text-gray-500', label: '已取消' },
            interrupted: { bg: 'bg-orange-100', text: 'text-orange-700', label: '已中断' },
        };
        const c = config[status] || config.queued;
        return (
            <span className={`px-2 py-0.5 ${c.bg} ${c.text} rounded-full text-xs font-medium`}>
                {c.label}
            </span>
        );
    };

    const truncate = (text: string, maxLen: number) => {
        return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
    };

    const formatDate = (dateStr: string) => {
        if (!dateStr) return '-';
        return new Date(dateStr).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="p-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold">跑图任务</h2>
                <div className="flex gap-2">
                    <button
                        onClick={() => setShowSubmitModal(true)}
                        className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
                    >
                        <Plus size={16} className="inline mr-2" />提交任务
                    </button>
                    <button
                        onClick={isQueuePaused ? resumeQueue : pauseQueue}
                        className={`px-4 py-2 rounded-lg transition-colors ${
                            isQueuePaused
                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                : 'bg-gray-600 text-white hover:bg-gray-700'
                        }`}
                    >
                        {isQueuePaused ? <Play size={16} className="inline mr-2" /> : <Pause size={16} className="inline mr-2" />}
                        {isQueuePaused ? '恢复队列' : '暂停队列'}
                    </button>
                </div>
            </div>

            {/* 状态统计 */}
            <div className="grid grid-cols-5 gap-3 mb-4">
                <div className="bg-gray-50 p-3 rounded-lg text-center">
                    <p className="text-2xl font-bold text-gray-700">{stats.queued}</p>
                    <p className="text-xs text-gray-500">排队中</p>
                </div>
                <div className="bg-blue-50 p-3 rounded-lg text-center">
                    <p className="text-2xl font-bold text-blue-700">{stats.running}</p>
                    <p className="text-xs text-blue-500">运行中</p>
                </div>
                <div className="bg-green-50 p-3 rounded-lg text-center">
                    <p className="text-2xl font-bold text-green-700">{stats.succeeded}</p>
                    <p className="text-xs text-green-500">成功</p>
                </div>
                <div className="bg-red-50 p-3 rounded-lg text-center">
                    <p className="text-2xl font-bold text-red-700">{stats.failed}</p>
                    <p className="text-xs text-red-500">失败</p>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg text-center">
                    <p className="text-2xl font-bold text-gray-500">{stats.canceled}</p>
                    <p className="text-xs text-gray-400">已取消</p>
                </div>
            </div>

            {/* 任务筛选 + 批量操作 */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="flex gap-4 items-center">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">所有状态</option>
                        <option value="queued">排队中</option>
                        <option value="running">运行中</option>
                        <option value="retrying">重试中</option>
                        <option value="succeeded">成功</option>
                        <option value="failed">失败</option>
                        <option value="canceled">已取消</option>
                        <option value="interrupted">已中断</option>
                    </select>
                    {checkedJobIds.size > 0 && (
                        <div className="flex gap-2 items-center">
                            <span className="text-sm text-gray-500">已选 {checkedJobIds.size} 个</span>
                            <button
                                onClick={handleBatchCancel}
                                className="px-3 py-1.5 text-sm border border-red-300 text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                            >
                                批量取消
                            </button>
                            <button
                                onClick={handleBatchRetry}
                                className="px-3 py-1.5 text-sm border border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
                            >
                                批量重试
                            </button>
                            <button
                                onClick={() => setCheckedJobIds(new Set())}
                                className="px-3 py-1.5 text-sm border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                取消选择
                            </button>
                        </div>
                    )}
                    <button
                        onClick={() => { if (window.confirm('归档已完成、失败和取消的任务展示？成图和日志会保留。')) archiveCompletedJobs(); }}
                        className="ml-auto px-3 py-2 border border-gray-300 rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        <FileArchive size={16} />清理已完成展示
                    </button>
                </div>
            </div>

            {/* 任务列表 */}
            {isLoading ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">加载中...</div>
            ) : filteredJobs.length === 0 ? (
                <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                    暂无任务，点击"提交任务"开始跑图
                </div>
            ) : (
                <div className="bg-white rounded-lg shadow overflow-hidden">
                    <table className="w-full">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-4 py-3 text-left">
                                    <input
                                        type="checkbox"
                                        checked={checkedJobIds.size === filteredJobs.length && filteredJobs.length > 0}
                                        onChange={toggleAllJobs}
                                        className="rounded border-gray-300"
                                    />
                                </th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">提示词</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">比例</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {filteredJobs.map((job) => (
                                <tr key={job.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3">
                                        <input
                                            type="checkbox"
                                            checked={checkedJobIds.has(job.id)}
                                            onChange={() => toggleJobCheck(job.id)}
                                            className="rounded border-gray-300"
                                        />
                                    </td>
                                    <td className="px-4 py-3 text-sm text-gray-500 font-mono">
                                        {job.id.slice(0, 8)}
                                    </td>
                                    <td onClick={() => openDetail(job)} className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate cursor-pointer hover:text-teal-700">
                                        {job.promptTitleSnapshot || truncate(job.promptSnapshot, 60)}
                                    </td>
                                    <td className="px-4 py-3">{getStatusBadge(job.status)}</td>
                                    <td className="px-4 py-3 text-sm text-gray-600">{job.ratio}</td>
                                    <td className="px-4 py-3 text-sm text-gray-500">{formatDate(job.createdAt)}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            {(job.status === 'queued' || job.status === 'running' || job.status === 'retrying') && (
                                                <button
                                                    onClick={() => cancelJobs([job.id])}
                                                    className="px-2 py-1 text-xs border border-red-300 text-red-600 rounded hover:bg-red-50 transition-colors"
                                                >
                                                    取消
                                                </button>
                                            )}
                                            {(job.status === 'failed' || job.status === 'canceled' || job.status === 'interrupted') && (
                                                <button
                                                    onClick={() => retryJobs([job.id])}
                                                    className="px-2 py-1 text-xs border border-blue-300 text-blue-600 rounded hover:bg-blue-50 transition-colors"
                                                >
                                                    重试
                                                </button>
                                            )}
                                            <button onClick={() => openDetail(job)} className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50">详情</button>
                                            {job.error && (
                                                <span className="text-xs text-red-500" title={job.error}>错误</span>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* 提交任务弹窗 */}
            {showSubmitModal && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
                    onClick={() => setShowSubmitModal(false)}
                >
                    <div
                        className="bg-white rounded-lg p-6 w-full max-w-2xl shadow-xl max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-lg font-bold mb-4">提交跑图任务</h3>

                        {/* 选择提示词 */}
                        <div className="mb-4">
                            <button onClick={() => setPromptsExpanded(!promptsExpanded)} className="w-full flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                                <span>
                                选择提示词 <span className="text-red-500">*</span>
                                {selectedPromptIds.length > 0 && <span className="text-teal-700 ml-2">已选 {selectedPromptIds.length} 条</span>}
                                </span>
                                {promptsExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                            </button>
                            {promptsExpanded && (prompts.length === 0 ? (
                                <p className="text-gray-400 text-sm">暂无提示词，请先创建</p>
                            ) : (
                                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1">
                                    {prompts.map((p) => (
                                        <label
                                            key={p.id}
                                            className={`flex items-center gap-2 p-2 rounded cursor-pointer transition-colors ${
                                                selectedPromptIds.includes(p.id)
                                                    ? 'bg-blue-50'
                                                    : 'hover:bg-gray-50'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedPromptIds.includes(p.id)}
                                                onChange={() => togglePromptSelect(p.id)}
                                                className="rounded border-gray-300"
                                            />
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-gray-900 truncate">{p.title}</p>
                                                <p className="text-xs text-gray-500 truncate">{truncate(p.content, 80)}</p>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            ))}
                            {selectedPromptIds.length > 0 && (
                                <p className="text-xs text-blue-600 mt-1">已选 {selectedPromptIds.length} 个提示词</p>
                            )}
                        </div>

                        {/* 选择参考图 */}
                        <div className="mb-4">
                            <button onClick={() => setReferencesExpanded(!referencesExpanded)} className="w-full flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                                <span>选择参考图 {selectedReferenceIds.length > 0 && <span className="text-teal-700 ml-2">已选 {selectedReferenceIds.length} 张</span>}</span>
                                {referencesExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                            </button>
                            {referencesExpanded && (references.length === 0 ? (
                                <p className="text-gray-400 text-sm">暂无参考图</p>
                            ) : (
                                <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2">
                                    {references.map((r) => (
                                        <label
                                            key={r.id}
                                            className={`relative rounded-lg overflow-hidden cursor-pointer border-2 transition-colors ${
                                                selectedReferenceIds.includes(r.id)
                                                    ? 'border-blue-500'
                                                    : 'border-transparent'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedReferenceIds.includes(r.id)}
                                                onChange={() => toggleReferenceSelect(r.id)}
                                                className="sr-only"
                                            />
                                            <img
                                                src={toAssetUrl(r.thumbnailPath || r.filePath)}
                                                alt={r.name}
                                                className="w-full aspect-square object-cover"
                                                loading="lazy"
                                            />
                                            {selectedReferenceIds.includes(r.id) && (
                                                <div className="absolute top-1 right-1 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center">
                                                    <span className="text-white text-xs">✓</span>
                                                </div>
                                            )}
                                            <p className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-xs p-1 truncate">
                                                {r.name}
                                            </p>
                                        </label>
                                    ))}
                                </div>
                            ))}
                        </div>

                        {/* 比例和质量 */}
                        <div className="grid grid-cols-3 gap-4 mb-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">图片比例</label>
                                <select
                                    value={selectedRatio}
                                    onChange={(e) => setSelectedRatio(e.target.value as ImageRatio)}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="16:9">16:9 横版</option>
                                    <option value="9:16">9:16 竖版</option>
                                    <option value="1:1">1:1 方形</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">质量</label>
                                <select
                                    value={selectedQuality}
                                    onChange={(e) => setSelectedQuality(e.target.value)}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="low">低 (low)</option>
                                    <option value="medium">中 (medium)</option>
                                    <option value="high">高 (high)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">每条次数</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    value={repeatCount}
                                    onChange={(e) => setRepeatCount(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => setShowSubmitModal(false)}
                                className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleSubmitJobs}
                                disabled={selectedPromptIds.length === 0 || isSubmitting}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                            >
                                {isSubmitting ? '提交中...' : `提交 ${selectedPromptIds.length * repeatCount} 个任务`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {detailJob && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setDetailJob(null)}>
                    <div className="bg-white rounded-lg p-6 w-[min(760px,calc(100vw-48px))] max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <div><h3 className="font-bold text-lg">{detailJob.promptTitleSnapshot || '任务详情'}</h3><p className="text-xs text-gray-500 font-mono">{detailJob.id}</p></div>
                            <button onClick={() => setDetailJob(null)} className="w-10 h-10 inline-flex items-center justify-center"><X size={20} /></button>
                        </div>
                        <div className="grid grid-cols-4 gap-3 text-sm mb-4">
                            <div className="border rounded-lg p-3">{getStatusBadge(detailJob.status)}</div>
                            <div className="border rounded-lg p-3">{detailJob.ratio}<p className="text-xs text-gray-500">比例</p></div>
                            <div className="border rounded-lg p-3">{detailJob.durationMs ? `${(detailJob.durationMs / 1000).toFixed(1)}s` : '-'}<p className="text-xs text-gray-500">耗时</p></div>
                            <div className="border rounded-lg p-3">{detailJob.attempt}/{detailJob.maxRetries + 1}<p className="text-xs text-gray-500">尝试</p></div>
                        </div>
                        <p className="text-xs text-gray-500 mb-1">提示词快照</p>
                        <div className="border bg-gray-50 rounded-lg p-3 max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm mb-4">{detailJob.promptSnapshot}</div>
                        {detailJob.error && <div className="border border-red-200 bg-red-50 text-red-700 rounded-lg p-3 text-sm mb-4 break-words">{detailJob.error}</div>}
                        <p className="text-xs text-gray-500 mb-2">任务日志</p>
                        <div className="border rounded-lg divide-y text-sm max-h-52 overflow-y-auto">
                            {detailLogs.length === 0 ? <p className="p-3 text-gray-400">暂无日志</p> : detailLogs.map((log) => <div key={log.id} className="p-2 flex gap-3"><span className="text-gray-400 whitespace-nowrap">{formatDate(log.createdAt)}</span><span className={log.level === 'error' ? 'text-red-600' : 'text-gray-700'}>{log.message}</span></div>)}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default JobsPage;
