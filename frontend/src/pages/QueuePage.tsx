import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Download, Hourglass, Pause, Play, Trash2, XCircle } from 'lucide-react';
import { useJobStore } from '../stores/useJobStore';
import { useLogStore } from '../stores/useLogStore';
import type { LogLevel } from '../types';

/**
 * 队列日志页面
 * 显示队列调度器的实时日志
 */
const QueuePage: React.FC = () => {
    const { jobs, isQueuePaused, fetchJobs, pauseQueue, resumeQueue } = useJobStore();
    const { logs, isLoading, fetchLogs, clearLogs } = useLogStore();

    const [levelFilter, setLevelFilter] = useState<string>('');
    const [searchQuery, setSearchQuery] = useState('');
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => {
        fetchJobs();
        fetchLogs();
    }, [fetchJobs, fetchLogs]);

    // 5秒轮询自动刷新
    useEffect(() => {
        intervalRef.current = setInterval(() => {
            fetchLogs();
            fetchJobs();
        }, 5000);
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
        };
    }, [fetchLogs, fetchJobs]);

    // 统计
    const stats = useMemo(() => {
        const queued = jobs.filter((j) => j.status === 'queued').length;
        const running = jobs.filter((j) => j.status === 'running' || j.status === 'retrying').length;
        const failed = jobs.filter((j) => j.status === 'failed').length;
        return { queued, running, failed };
    }, [jobs]);

    // 筛选日志
    const filteredLogs = useMemo(() => {
        let result = logs;
        if (levelFilter) {
            result = result.filter((l) => l.level === levelFilter);
        }
        if (searchQuery) {
            const keyword = searchQuery.toLowerCase();
            result = result.filter(
                (l) =>
                    l.message.toLowerCase().includes(keyword) ||
                    l.source.toLowerCase().includes(keyword)
            );
        }
        return result;
    }, [logs, levelFilter, searchQuery]);

    const handleClearLogs = async () => {
        if (!window.confirm('确定清空所有日志吗？')) return;
        await clearLogs();
    };

    const handleExportLogs = () => {
        const text = filteredLogs
            .map((l) => `[${new Date(l.createdAt).toISOString()}] [${l.level.toUpperCase()}] [${l.source}] ${l.message}${l.details ? '\n  ' + l.details : ''}`)
            .join('\n');
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `queue-logs-${new Date().toISOString().slice(0, 10)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const getLevelBadge = (level: LogLevel) => {
        const config: Record<string, { bg: string; text: string }> = {
            info: { bg: 'bg-blue-100', text: 'text-blue-700' },
            warn: { bg: 'bg-yellow-100', text: 'text-yellow-700' },
            error: { bg: 'bg-red-100', text: 'text-red-700' },
        };
        const c = config[level] || config.info;
        return (
            <span className={`px-2 py-0.5 ${c.bg} ${c.text} rounded text-xs font-medium uppercase`}>
                {level}
            </span>
        );
    };

    const formatTime = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    };

    return (
        <div className="p-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold">队列日志</h2>
                <div className="flex gap-2">
                    <button
                        onClick={handleClearLogs}
                        className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors"
                    >
                        <Trash2 size={16} className="inline mr-2" />清空日志
                    </button>
                    <button
                        onClick={handleExportLogs}
                        className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
                    >
                        <Download size={16} className="inline mr-2" />导出日志
                    </button>
                </div>
            </div>

            {/* 队列状态卡片 */}
            <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg shadow">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">排队中</p>
                            <p className="text-2xl font-bold text-gray-700">{stats.queued}</p>
                        </div>
                        <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                            <Hourglass size={18} className="text-gray-500" />
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-lg shadow">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">运行中</p>
                            <p className="text-2xl font-bold text-blue-700">{stats.running}</p>
                        </div>
                        <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                            <Play size={18} className="text-blue-500" />
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-lg shadow">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">失败</p>
                            <p className="text-2xl font-bold text-red-700">{stats.failed}</p>
                        </div>
                        <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                            <XCircle size={18} className="text-red-500" />
                        </div>
                    </div>
                </div>
            </div>

            {/* 队列控制 */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <span className="font-medium">队列状态：</span>
                        {isQueuePaused ? (
                            <span className="px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-sm font-medium">
                                已暂停
                            </span>
                        ) : (
                            <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                                运行中
                            </span>
                        )}
                    </div>
                    <div className="flex gap-2">
                        {isQueuePaused ? (
                            <button
                                onClick={resumeQueue}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                            >
                                <Play size={16} className="inline mr-2" />启动队列
                            </button>
                        ) : (
                            <button
                                onClick={pauseQueue}
                                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                            >
                                <Pause size={16} className="inline mr-2" />暂停队列
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* 日志筛选 */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="flex gap-4">
                    <input
                        type="text"
                        placeholder="搜索日志..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <select
                        value={levelFilter}
                        onChange={(e) => setLevelFilter(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">所有级别</option>
                        <option value="info">Info</option>
                        <option value="warn">Warn</option>
                        <option value="error">Error</option>
                    </select>
                </div>
            </div>

            {/* 日志列表 */}
            <div className="bg-white rounded-lg shadow overflow-hidden">
                {isLoading && logs.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">加载中...</div>
                ) : filteredLogs.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">
                        暂无日志，启动队列后此处将显示调度日志
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100 max-h-[600px] overflow-y-auto">
                        {filteredLogs.map((log) => (
                            <div key={log.id} className="px-4 py-3 hover:bg-gray-50 transition-colors">
                                <div className="flex items-start gap-3">
                                    <span className="text-xs text-gray-400 whitespace-nowrap font-mono mt-0.5">
                                        {formatTime(log.createdAt)}
                                    </span>
                                    {getLevelBadge(log.level)}
                                    <span className="text-xs text-gray-500 whitespace-nowrap mt-0.5">
                                        [{log.source}]
                                    </span>
                                    <p className="text-sm text-gray-900 flex-1 min-w-0">
                                        {log.message}
                                    </p>
                                </div>
                                {log.details && (
                                    <p className="text-xs text-gray-500 mt-1 ml-[280px] whitespace-pre-wrap break-all">
                                        {log.details}
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 日志数量提示 */}
            {filteredLogs.length > 0 && (
                <div className="mt-4 text-center text-xs text-gray-400">
                    共 {filteredLogs.length} 条日志 · 自动刷新间隔 5 秒
                </div>
            )}
        </div>
    );
};

export default QueuePage;
