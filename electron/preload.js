const { contextBridge, ipcRenderer } = require('electron');

/**
 * 暴露安全的 API 给渲染进程
 * 所有 IPC 调用都通过这里进行封装
 */
contextBridge.exposeInMainWorld('electronAPI', {
    // 文件对话框
    openFileDialog: (options) => ipcRenderer.invoke('dialog:openFile', options),
    
    // 资源管理器定位文件
    showItemInFolder: (filePath) => ipcRenderer.invoke('shell:showItemInFolder', filePath),
    
    // 打开外部链接
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
    
    // 获取应用数据目录
    getAppDataPath: () => ipcRenderer.invoke('app:getAppDataPath'),
    
    // 获取应用版本
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    
    // 通用的 IPC 调用方法
    invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
    
    // 监听主进程消息
    on: (channel, callback) => {
        ipcRenderer.on(channel, (event, ...args) => callback(...args));
    },
    
    // 移除监听器
    removeListener: (channel, callback) => {
        ipcRenderer.removeListener(channel, callback);
    }
});
