import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePromptStore } from '../stores/usePromptStore';
import { useReferenceStore } from '../stores/useReferenceStore';
import { useJobStore } from '../stores/useJobStore';
import { useResultStore } from '../stores/useResultStore';
import type { JobStatus } from '../types';

/**
 * 总览页面
 * 显示任务统计、队列状态、最近结果等概览信息
 */
const Dashboard: React.FC = () => {
    const navigate = useNavigate();

    const { prompts, fetchPrompts } = usePromptStore();
    const { references, fetchReferences } = useReferenceStore();
    const { jobs, isQueuePaused, fetchJobs } = useJobStore();
    const { results, fetchResults } = useResultStore();

    useEffect(() => {
        fetchPrompts();
        fetchReferences();
        fetchJobs();
        fetchResults();
    }, [fetchPrompts, fetchReferences, fetchJobs, fetchResults]);

    // 队列统计
    const queueStats = useMemo(() => {
        const queued = jobs.filter((j) => j.status === 'queued').length;
        const running = jobs.filter((j) => j.status === 'running' || j.status === 'retrying').length;
        const failed = jobs.filter((j) => j.status === 'failed').length;
        return { queued, running, failed };
    }, [jobs]);

    // 最近5条任务
    const recentJobs = useMemo(() => {
        return [...jobs]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 5);
    }, [jobs]);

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
        return new Date(dateStr).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="p-8">
            <div className="flex items-end justify-between mb-6">
                <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-slate-900">总览</h2>
                    <p className="text-sm text-slate-500 mt-2">查看素材、任务队列和最近生成结果的整体状态。</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${isQueuePaused ? 'bg-amber-100 text-amber-700' : 'bg-teal-100 text-teal-700'}`}>
                    队列{isQueuePaused ? '已暂停' : '运行中'}
                </span>
            </div>

            {/* 统计卡片 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div
                    className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow cursor-pointer border border-slate-200/70"
                    onClick={() => navigate('/prompts')}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-slate-500 text-sm mb-2">提示词总数</h3>
                            <p className="text-4xl font-semibold text-slate-950">{prompts.length}</p>
                        </div>
                        <div className="w-12 h-12 bg-blue-50 text-blue-700 rounded-lg flex items-center justify-center font-semibold border border-blue-100">
                            T
                        </div>
                    </div>
                </div>
                <div
                    className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow cursor-pointer border border-slate-200/70"
                    onClick={() => navigate('/references')}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-slate-500 text-sm mb-2">参考图总数</h3>
                            <p className="text-4xl font-semibold text-slate-950">{references.length}</p>
                        </div>
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-lg flex items-center justify-center font-semibold border border-emerald-100">
                            R
                        </div>
                    </div>
                </div>
                <div
                    className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow cursor-pointer border border-slate-200/70"
                    onClick={() => navigate('/jobs')}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-slate-500 text-sm mb-2">任务总数</h3>
                            <p className="text-4xl font-semibold text-slate-950">{jobs.length}</p>
                        </div>
                        <div className="w-12 h-12 bg-violet-50 text-violet-700 rounded-lg flex items-center justify-center font-semibold border border-violet-100">
                            Q
                        </div>
                    </div>
                </div>
                <div
                    className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow cursor-pointer border border-slate-200/70"
                    onClick={() => navigate('/results')}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-slate-500 text-sm mb-2">结果图总数</h3>
                            <p className="text-4xl font-semibold text-slate-950">{results.length}</p>
                        </div>
                        <div className="w-12 h-12 bg-orange-50 text-orange-700 rounded-lg flex items-center justify-center font-semibold border border-orange-100">
                            G
                        </div>
                    </div>
                </div>
            </div>

            {/* 队列状态 */}
            <div className="bg-white p-6 rounded-lg shadow mb-8 border border-slate-200/70">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold">队列状态</h3>
                    <button
                        onClick={() => navigate('/queue')}
                        className="text-blue-600 text-sm hover:underline"
                    >
                        查看详情 →
                    </button>
                </div>
                <div className="grid grid-cols-4 gap-4">
                    <div className="text-center">
                        <p className="text-2xl font-bold text-gray-700">{queueStats.queued}</p>
                        <p className="text-sm text-gray-500">排队中</p>
                    </div>
                    <div className="text-center">
                        <p className="text-2xl font-bold text-blue-700">{queueStats.running}</p>
                        <p className="text-sm text-blue-500">运行中</p>
                    </div>
                    <div className="text-center">
                        <p className="text-2xl font-bold text-red-700">{queueStats.failed}</p>
                        <p className="text-sm text-red-500">失败</p>
                    </div>
                    <div className="text-center">
                        <span
                            className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                                isQueuePaused
                                    ? 'bg-yellow-100 text-yellow-700'
                                    : 'bg-green-100 text-green-700'
                            }`}
                        >
                            {isQueuePaused ? '已暂停' : '运行中'}
                        </span>
                        <p className="text-sm text-gray-500 mt-1">调度器</p>
                    </div>
                </div>
            </div>

            {/* 最近任务 */}
            <div className="bg-white p-6 rounded-lg shadow mb-8 border border-slate-200/70">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold">最近任务</h3>
                    <button
                        onClick={() => navigate('/jobs')}
                        className="text-blue-600 text-sm hover:underline"
                    >
                        查看全部 →
                    </button>
                </div>
                {recentJobs.length === 0 ? (
                    <p className="text-gray-500">暂无任务记录</p>
                ) : (
                    <div className="divide-y divide-gray-100">
                        {recentJobs.map((job) => (
                            <div key={job.id} className="py-3 flex items-center justify-between">
                                <div className="flex-1 min-w-0 mr-4">
                                    <p className="text-sm text-gray-900 truncate">
                                        {truncate(job.promptSnapshot, 80)}
                                    </p>
                                    <p className="text-xs text-gray-400 mt-0.5">
                                        {job.id.slice(0, 8)} · {job.ratio} · {job.quality}
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    {getStatusBadge(job.status)}
                                    <span className="text-xs text-gray-400 whitespace-nowrap">
                                        {formatDate(job.createdAt)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 快捷操作 */}
            <div className="flex gap-4">
                <button
                    onClick={() => navigate('/prompts')}
                    className="flex-1 bg-slate-900 text-white py-4 rounded-lg hover:bg-slate-800 transition-colors font-medium text-lg"
                >
                    新建提示词
                </button>
                <button
                    onClick={() => navigate('/jobs')}
                    className="flex-1 bg-teal-600 text-white py-4 rounded-lg hover:bg-teal-700 transition-colors font-medium text-lg"
                >
                    提交任务
                </button>
            </div>
        </div>
    );
};

export default Dashboard;
