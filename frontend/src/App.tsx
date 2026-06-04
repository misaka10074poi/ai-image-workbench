import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/common/Sidebar';
import Dashboard from './pages/Dashboard';
import PromptsPage from './pages/PromptsPage';
import ReferencesPage from './pages/ReferencesPage';
import QuickRunPage from './pages/QuickRunPage';
import JobsPage from './pages/JobsPage';
import QueuePage from './pages/QueuePage';
import ResultsPage from './pages/ResultsPage';
import SettingsPage from './pages/SettingsPage';

/**
 * 应用根组件
 * 包含侧边栏导航和页面路由
 */
const App: React.FC = () => {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    
    return (
        <div className="app-shell flex h-screen">
            {/* 侧边栏导航 */}
            <Sidebar 
                collapsed={sidebarCollapsed} 
                onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} 
            />
            
            {/* 主内容区域 */}
            <main className={`app-main flex-1 overflow-auto transition-all duration-300 ${sidebarCollapsed ? 'ml-16' : 'ml-64'}`}>
                <Routes>
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/prompts" element={<PromptsPage />} />
                    <Route path="/references" element={<ReferencesPage />} />
                    <Route path="/quick" element={<QuickRunPage />} />
                    <Route path="/jobs" element={<JobsPage />} />
                    <Route path="/queue" element={<QueuePage />} />
                    <Route path="/results" element={<ResultsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                </Routes>
            </main>
        </div>
    );
};

export default App;
