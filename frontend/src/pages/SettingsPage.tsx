import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, KeyRound, Plus } from 'lucide-react';
import { useSettingStore } from '../stores/useSettingStore';
import type { ApiKey } from '../types';

const API_BASE = 'http://localhost:3000';

/**
 * 设置页面
 * 配置 API 地址、Key 管理、应用设置等
 */
const SettingsPage: React.FC = () => {
    const { settings, isLoading, fetchSettings, updateSettings } = useSettingStore();

    // 本地表单状态
    const [formApiBase, setFormApiBase] = useState(settings.apiBase);
    const [formModel, setFormModel] = useState(settings.model);
    const [formQuality, setFormQuality] = useState(settings.quality);
    const [formMaxConcurrency, setFormMaxConcurrency] = useState(settings.maxConcurrency);
    const [formMaxRetries, setFormMaxRetries] = useState(settings.maxRetries);
    const [formMaxReferences, setFormMaxReferences] = useState(settings.maxReferences);
    const [formThumbnailQuality, setFormThumbnailQuality] = useState(settings.thumbnailQuality);
    const [formAutoStartQueue, setFormAutoStartQueue] = useState(settings.autoStartQueue);

    // Key 管理状态
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const [keysLoading, setKeysLoading] = useState(false);
    const [showAddKeyModal, setShowAddKeyModal] = useState(false);
    const [newKeyName, setNewKeyName] = useState('');
    const [newKeyValue, setNewKeyValue] = useState('');
    const [testingKeyId, setTestingKeyId] = useState<string | null>(null);
    const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string }>>({});
    const [showApiKeys, setShowApiKeys] = useState(false);
    const [keysExpanded, setKeysExpanded] = useState(false);

    // 保存提示 + timeout 清理（修复8）
    const [saveMessage, setSaveMessage] = useState('');
    const saveMessageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const testResultTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

    useEffect(() => {
        return () => {
            // 清理 saveMessage timer
            if (saveMessageTimerRef.current) {
                clearTimeout(saveMessageTimerRef.current);
            }
            // 清理所有 testResult timers
            Object.values(testResultTimersRef.current).forEach(timer => clearTimeout(timer));
        };
    }, []);

    // 同步 store 数据到本地表单
    useEffect(() => {
        setFormApiBase(settings.apiBase);
        setFormModel(settings.model);
        setFormQuality(settings.quality);
        setFormMaxConcurrency(settings.maxConcurrency);
        setFormMaxRetries(settings.maxRetries);
        setFormMaxReferences(settings.maxReferences);
        setFormThumbnailQuality(settings.thumbnailQuality);
        setFormAutoStartQueue(settings.autoStartQueue);
    }, [settings]);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    const fetchApiKeys = useCallback(async () => {
        setKeysLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/keys${showApiKeys ? '?reveal=1' : ''}`);
            const data = await res.json();
            if (data.success) {
                setApiKeys(data.data);
            }
        } catch (err) {
            console.error('Failed to fetch API keys:', err);
        } finally {
            setKeysLoading(false);
        }
    }, [showApiKeys]);

    useEffect(() => {
        fetchApiKeys();
    }, [fetchApiKeys]);

    const handleSaveSettings = async () => {
        await updateSettings({
            apiBase: formApiBase,
            model: formModel,
            quality: formQuality,
            maxConcurrency: formMaxConcurrency,
            maxRetries: formMaxRetries,
            maxReferences: formMaxReferences,
            thumbnailQuality: formThumbnailQuality,
            autoStartQueue: formAutoStartQueue,
        });
        setSaveMessage('设置已保存');
        if (saveMessageTimerRef.current) {
            clearTimeout(saveMessageTimerRef.current);
        }
        saveMessageTimerRef.current = setTimeout(() => setSaveMessage(''), 3000);
    };

    const handleAddKey = async () => {
        if (!newKeyName.trim() || !newKeyValue.trim()) return;
        try {
            const res = await fetch(`${API_BASE}/api/keys`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newKeyName, keyValue: newKeyValue }),
            });
            const data = await res.json();
            if (data.success) {
                setShowAddKeyModal(false);
                setNewKeyName('');
                setNewKeyValue('');
                await fetchApiKeys();
            }
        } catch (err) {
            console.error('Failed to add key:', err);
        }
    };

    const handleDeleteKey = async (id: string) => {
        if (!window.confirm('确定要删除此 Key 吗？')) return;
        try {
            const res = await fetch(`${API_BASE}/api/keys/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                await fetchApiKeys();
            }
        } catch (err) {
            console.error('Failed to delete key:', err);
        }
    };

    const handleToggleKey = async (key: ApiKey) => {
        try {
            const res = await fetch(`${API_BASE}/api/keys/${key.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ enabled: !key.enabled }),
            });
            const data = await res.json();
            if (data.success) {
                await fetchApiKeys();
            }
        } catch (err) {
            console.error('Failed to toggle key:', err);
        }
    };

    // 修复1: Key测试API路径改为 /api/keys/:id/test，id在URL中
    const handleTestKey = async (id: string) => {
        setTestingKeyId(id);
        try {
            const res = await fetch(`${API_BASE}/api/keys/${id}/test`, {
                method: 'POST',
            });
            const data = await res.json();
            setTestResults(prev => ({
                ...prev,
                [id]: {
                    success: data.success,
                    message: data.message || (data.success ? '连接成功' : '连接失败'),
                },
            }));
        } catch (err) {
            setTestResults(prev => ({
                ...prev,
                [id]: { success: false, message: '请求失败' },
            }));
        } finally {
            setTestingKeyId(null);
            // 修复8: 用 ref 存储 timer，便于清理
            if (testResultTimersRef.current[id]) {
                clearTimeout(testResultTimersRef.current[id]);
            }
            testResultTimersRef.current[id] = setTimeout(() => {
                setTestResults(prev => {
                    const next = { ...prev };
                    delete next[id];
                    return next;
                });
                delete testResultTimersRef.current[id];
            }, 5000);
        }
    };

    const handleImportKeyTxt = async () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt';
        input.multiple = false;
        input.onchange = async (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (!file) return;
            const text = await file.text();
            const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            for (const line of lines) {
                try {
                    const name = `Key-${Date.now().toString(36)}`;
                    await fetch(`${API_BASE}/api/keys`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name, keyValue: line }),
                    });
                } catch (err) {
                    console.error('Failed to import key:', err);
                }
            }
            await fetchApiKeys();
        };
        input.click();
    };

    return (
        <div className="p-6 max-w-4xl">
            <h2 className="text-2xl font-bold mb-6">设置</h2>

            {/* API 配置 */}
            <div className="bg-white p-6 rounded-lg shadow mb-6">
                <h3 className="text-xl font-bold mb-4">API 配置</h3>
                {isLoading ? (
                    <p className="text-gray-500">加载中...</p>
                ) : (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">API 地址</label>
                            <input
                                type="text"
                                value={formApiBase}
                                onChange={(e) => setFormApiBase(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">模型名称</label>
                            <input
                                type="text"
                                value={formModel}
                                onChange={(e) => setFormModel(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">默认质量</label>
                            <select
                                value={formQuality}
                                onChange={(e) => setFormQuality(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="low">低 (low)</option>
                                <option value="medium">中 (medium)</option>
                                <option value="high">高 (high)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">最大并发 Key 数</label>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={formMaxConcurrency}
                                onChange={(e) => setFormMaxConcurrency(parseInt(e.target.value) || 1)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* API Key 管理 */}
            <div className="bg-white p-6 rounded-lg shadow mb-6">
                <div className={`flex items-center justify-between ${keysExpanded ? 'mb-4' : ''}`}>
                    <button onClick={() => setKeysExpanded(!keysExpanded)} className="flex items-center gap-3 text-left">
                        <KeyRound size={20} className="text-teal-700" />
                        <span className="text-xl font-bold">API Key 管理</span>
                        <span className="text-sm text-gray-500">已配置 {apiKeys.length} 个</span>
                        {keysExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                    </button>
                    {keysExpanded && (
                    <div className="flex gap-2">
                        <button
                            onClick={() => setShowApiKeys((value) => !value)}
                            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                        >
                            {showApiKeys ? <EyeOff size={16} className="inline mr-2" /> : <Eye size={16} className="inline mr-2" />}
                            {showApiKeys ? '隐藏 Key' : '显示 Key'}
                        </button>
                        <button
                            onClick={handleImportKeyTxt}
                            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                        >
                            从 key.txt 导入
                        </button>
                        <button
                            onClick={() => setShowAddKeyModal(true)}
                            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm"
                        >
                            <Plus size={16} className="inline mr-2" />添加 Key
                        </button>
                    </div>
                    )}
                </div>

                {keysExpanded && (keysLoading ? (
                    <p className="text-gray-500">加载中...</p>
                ) : apiKeys.length === 0 ? (
                    <p className="text-gray-500 text-center py-4">暂无 API Key，请添加或从 key.txt 导入</p>
                ) : (
                    <div className="space-y-3">
                        {apiKeys.map((key) => (
                            <div
                                key={key.id}
                                className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                            >
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <button
                                        onClick={() => handleToggleKey(key)}
                                        className={`w-10 h-5 rounded-full relative transition-colors ${key.enabled ? 'bg-green-500' : 'bg-gray-300'}`}
                                    >
                                        <span
                                            className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${key.enabled ? 'left-5' : 'left-0.5'}`}
                                        />
                                    </button>
                                    <div className="min-w-0">
                                        <p className="font-medium text-sm truncate">{key.name}</p>
                                        {/* 修复4: 后端已脱敏，直接显示 key.keyValue，不再调用 maskKey */}
                                        <p className="text-xs text-gray-500 font-mono truncate">{key.keyValue}</p>
                                    </div>
                                    {key.lastError && (
                                        <span className="text-xs text-red-500 truncate">{key.lastError}</span>
                                    )}
                                    {testResults[key.id] && (
                                        <span className={`text-xs ${testResults[key.id].success ? 'text-green-600' : 'text-red-600'}`}>
                                            {testResults[key.id].message}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 ml-2">
                                    <button
                                        onClick={() => handleTestKey(key.id)}
                                        disabled={testingKeyId === key.id}
                                        className="px-3 py-1 text-xs border border-blue-300 text-blue-600 rounded hover:bg-blue-50 transition-colors disabled:opacity-50"
                                    >
                                        {testingKeyId === key.id ? '测试中...' : '测试'}
                                    </button>
                                    <button
                                        onClick={() => handleDeleteKey(key.id)}
                                        className="px-3 py-1 text-xs border border-red-300 text-red-600 rounded hover:bg-red-50 transition-colors"
                                    >
                                        删除
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>

            {/* 应用设置 */}
            <div className="bg-white p-6 rounded-lg shadow mb-6">
                <h3 className="text-xl font-bold mb-4">应用设置</h3>
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-gray-700">最大重试次数</label>
                        <input
                            type="number"
                            min={0}
                            max={10}
                            value={formMaxRetries}
                            onChange={(e) => setFormMaxRetries(parseInt(e.target.value) || 0)}
                            className="w-24 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-gray-700">最大参考图数量</label>
                        <input
                            type="number"
                            min={1}
                            max={20}
                            value={formMaxReferences}
                            onChange={(e) => setFormMaxReferences(parseInt(e.target.value) || 1)}
                            className="w-24 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-gray-700">缩略图质量</label>
                        <input
                            type="number"
                            min={10}
                            max={100}
                            value={formThumbnailQuality}
                            onChange={(e) => setFormThumbnailQuality(parseInt(e.target.value) || 80)}
                            className="w-24 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-gray-700">自动启动队列</label>
                        <button
                            onClick={() => setFormAutoStartQueue(!formAutoStartQueue)}
                            className={`w-10 h-5 rounded-full relative transition-colors ${formAutoStartQueue ? 'bg-green-500' : 'bg-gray-300'}`}
                        >
                            <span
                                className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${formAutoStartQueue ? 'left-5' : 'left-0.5'}`}
                            />
                        </button>
                    </div>
                </div>
            </div>

            {/* 保存按钮 */}
            <div className="flex justify-end items-center gap-3">
                {saveMessage && (
                    <span className="text-green-600 text-sm">{saveMessage}</span>
                )}
                <button
                    onClick={handleSaveSettings}
                    className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                    保存设置
                </button>
            </div>

            {/* 添加 Key 弹窗 */}
            {showAddKeyModal && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
                    onClick={() => setShowAddKeyModal(false)}
                >
                    <div
                        className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-lg font-bold mb-4">添加 API Key</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">名称</label>
                                <input
                                    type="text"
                                    value={newKeyName}
                                    onChange={(e) => setNewKeyName(e.target.value)}
                                    placeholder="例如：主用 Key"
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Key 值</label>
                                <input
                                    type="text"
                                    value={newKeyValue}
                                    onChange={(e) => setNewKeyValue(e.target.value)}
                                    placeholder="sk-..."
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => setShowAddKeyModal(false)}
                                className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleAddKey}
                                disabled={!newKeyName.trim() || !newKeyValue.trim()}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                            >
                                添加
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SettingsPage;
