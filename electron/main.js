const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs-extra');

let mainWindow = null;
let backendProcess = null;

/**
 * 获取数据目录路径（EXE 同级目录的 app-data/）
 */
function getAppDataPath() {
    const exePath = app.getPath('exe');
    const exeDir = path.dirname(exePath);
    return path.join(exeDir, 'app-data');
}

/**
 * 初始化应用数据目录结构
 */
async function initAppDataDirectory() {
    const appDataPath = getAppDataPath();
    
    const directories = [
        'config',
        'database',
        'references',
        'results',
        'thumbnails',
        'logs'
    ];
    
    for (const dir of directories) {
        const dirPath = path.join(appDataPath, dir);
        await fs.ensureDir(dirPath);
    }
    
    // 创建默认配置文件
    const settingsPath = path.join(appDataPath, 'config', 'settings.json');
    if (!await fs.pathExists(settingsPath)) {
        const defaultSettings = {
            apiBase: 'https://ai.t8star.cn',
            model: 'gpt-image-2',
            quality: 'medium',
            maxRetries: 1,
            maxReferences: 4,
            thumbnailQuality: 80,
            autoStartQueue: false
        };
        await fs.writeJson(settingsPath, defaultSettings, { spaces: 2 });
    }
    
    console.log(`App data directory initialized at: ${appDataPath}`);
    return appDataPath;
}

/**
 * 创建中文应用菜单
 */
function createAppMenu() {
    const template = [
        {
            label: '文件(F)',
            submenu: [
                {
                    label: '新建任务',
                    accelerator: 'CmdOrCtrl+N',
                    click: () => {
                        if (mainWindow) {
                            mainWindow.webContents.send('menu:new-job');
                        }
                    }
                },
                {
                    label: '设置',
                    accelerator: 'CmdOrCtrl+,',
                    click: () => {
                        if (mainWindow) {
                            mainWindow.webContents.send('menu:settings');
                        }
                    }
                },
                { type: 'separator' },
                {
                    label: '退出',
                    accelerator: 'CmdOrCtrl+Q',
                    click: () => {
                        app.quit();
                    }
                }
            ]
        },
        {
            label: '编辑(E)',
            submenu: [
                { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
                { label: '重做', accelerator: 'CmdOrCtrl+Shift+Z', role: 'redo' },
                { type: 'separator' },
                { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
                { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
                { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' },
                { label: '全选', accelerator: 'CmdOrCtrl+A', role: 'selectAll' }
            ]
        },
        {
            label: '视图(V)',
            submenu: [
                {
                    label: '重新加载',
                    accelerator: 'CmdOrCtrl+R',
                    click: () => {
                        if (mainWindow) mainWindow.reload();
                    }
                },
                {
                    label: '切换开发者工具',
                    accelerator: 'F12',
                    click: () => {
                        if (mainWindow) mainWindow.webContents.toggleDevTools();
                    }
                },
                { type: 'separator' },
                {
                    label: '放大',
                    accelerator: 'CmdOrCtrl+Plus',
                    click: () => {
                        if (mainWindow) {
                            const level = mainWindow.webContents.getZoomLevel();
                            mainWindow.webContents.setZoomLevel(level + 0.5);
                        }
                    }
                },
                {
                    label: '缩小',
                    accelerator: 'CmdOrCtrl+-',
                    click: () => {
                        if (mainWindow) {
                            const level = mainWindow.webContents.getZoomLevel();
                            mainWindow.webContents.setZoomLevel(level - 0.5);
                        }
                    }
                },
                {
                    label: '重置缩放',
                    accelerator: 'CmdOrCtrl+0',
                    click: () => {
                        if (mainWindow) mainWindow.webContents.setZoomLevel(0);
                    }
                },
                { type: 'separator' },
                {
                    label: '全屏',
                    accelerator: 'F11',
                    click: () => {
                        if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
                    }
                }
            ]
        },
        {
            label: '帮助(H)',
            submenu: [
                {
                    label: '关于 AI 跑图工作台',
                    click: () => {
                        dialog.showMessageBox(mainWindow, {
                            type: 'info',
                            title: '关于',
                            message: 'AI 跑图工作台',
                            detail: `版本：${app.getVersion()}\n基于 gpt-image-2 的批量出图桌面工具\n\n技术栈：Electron + React + Express + SQLite`,
                            buttons: ['确定']
                        });
                    }
                }
            ]
        }
    ];
    
    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

/**
 * 创建浏览器窗口
 */
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        icon: path.join(__dirname, '../frontend/public/icon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    
    // 根据环境加载不同的 URL
    if (process.env.NODE_ENV === 'development') {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    } else {
        mainWindow.loadFile(path.join(__dirname, '../frontend/dist/index.html'));
    }
    
    // 设置中文菜单
    createAppMenu();
    
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

/**
 * 启动后端 Express 服务
 */
async function startBackendServer() {
    const { spawn } = require('child_process');
    const backendPath = path.join(__dirname, '../backend/server.js');
    
    backendProcess = spawn(process.execPath, [backendPath], {
        env: {
            ...process.env,
            APP_DATA_PATH: getAppDataPath(),
            NODE_ENV: process.env.NODE_ENV || 'production',
            ELECTRON_RUN_AS_NODE: '1'
        },
        stdio: 'inherit'
    });
    
    backendProcess.on('close', (code) => {
        console.log(`Backend server exited with code ${code}`);
    });
}

/**
 * IPC 通信处理
 */
function setupIPC() {
    // 打开文件选择器
    ipcMain.handle('dialog:openFile', async (event, options) => {
        const result = await dialog.showOpenDialog(mainWindow, options);
        return result;
    });
    
    // 打开资源管理器并定位文件
    ipcMain.handle('shell:showItemInFolder', (event, filePath) => {
        shell.showItemInFolder(filePath);
    });
    
    // 打开外部链接
    ipcMain.handle('shell:openExternal', (event, url) => {
        shell.openExternal(url);
    });
    
    // 获取数据目录路径
    ipcMain.handle('app:getAppDataPath', () => {
        return getAppDataPath();
    });
    
    // 获取应用版本
    ipcMain.handle('app:getVersion', () => {
        return app.getVersion();
    });
}

/**
 * 应用生命周期管理
 */
app.whenReady().then(async () => {
    try {
        // 初始化数据目录
        await initAppDataDirectory();
        
        // 启动后端服务
        await startBackendServer();
        
        // 等待后端服务启动
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // 设置 IPC 通信
        setupIPC();
        
        // 创建浏览器窗口
        createWindow();
    } catch (error) {
        console.error('Failed to start application:', error);
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        if (backendProcess) {
            backendProcess.kill();
        }
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

app.on('before-quit', () => {
    if (backendProcess) {
        backendProcess.kill();
    }
});
