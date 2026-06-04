import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    ChevronLeft,
    ChevronRight,
    FileText,
    Images,
    LayoutDashboard,
    Library,
    ListChecks,
    PlayCircle,
    Settings,
    Sparkles,
} from 'lucide-react';

const Sidebar: React.FC<{ collapsed: boolean; onToggle: () => void }> = ({
    collapsed,
    onToggle,
}) => {
    const navItems = [
        { path: '/dashboard', label: '总览', icon: LayoutDashboard },
        { path: '/prompts', label: '提示词库', icon: FileText },
        { path: '/references', label: '参考图库', icon: Library },
        { path: '/quick', label: '快速跑图', icon: Sparkles },
        { path: '/jobs', label: '跑图任务', icon: PlayCircle },
        { path: '/queue', label: '队列日志', icon: ListChecks },
        { path: '/results', label: '结果图库', icon: Images },
        { path: '/settings', label: '设置', icon: Settings },
    ];

    return (
        <aside className={`app-sidebar fixed left-0 top-0 h-screen flex flex-col transition-all duration-300 ${collapsed ? 'w-16' : 'w-64'}`}>
            <div className="p-4 flex items-center justify-between border-b border-white/10">
                {!collapsed && (
                    <div>
                        <h1 className="text-lg font-semibold tracking-wide truncate">AI 跑图工作台</h1>
                        <p className="text-xs text-teal-100/60 mt-1">Local image queue</p>
                    </div>
                )}
                <button
                    onClick={onToggle}
                    className="w-8 h-8 rounded border border-white/10 bg-white/5 hover:bg-white/10 transition-colors"
                    title={collapsed ? '展开侧边栏' : '收起侧边栏'}
                >
                    {collapsed ? <ChevronRight size={18} className="mx-auto" /> : <ChevronLeft size={18} className="mx-auto" />}
                </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-4">
                <ul className="space-y-2 px-2">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        return (
                            <li key={item.path}>
                                <NavLink
                                    to={item.path}
                                    className={({ isActive }) =>
                                        `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${isActive ? 'bg-teal-500 text-white shadow-md' : 'text-teal-50/72 hover:bg-white/8 hover:text-white'}`
                                    }
                                    title={collapsed ? item.label : ''}
                                >
                                    <span className="w-8 h-8 rounded bg-white/8 border border-white/10 flex items-center justify-center flex-shrink-0"><Icon size={18} /></span>
                                    {!collapsed && <span className="font-medium">{item.label}</span>}
                                </NavLink>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            {!collapsed && (
                <div className="p-4 border-t border-white/10 text-xs text-teal-100/55">
                    v1.0.1 · desktop
                </div>
            )}
        </aside>
    );
};

export default Sidebar;
