# AI 跑图工作台

一个利用 AI 开发的绘图 API 调用跑图工具。它把提示词、参考图、批量任务、队列日志和结果图库放在同一个本地桌面工作台里，适合反复调试提示词、批量提交绘图任务、整理生成结果。

![首页总览](docs/images/dashboard.png)

## 功能亮点

- **提示词库管理**：保存常用提示词，支持分组、标签、收藏和批量整理。
- **参考图库管理**：上传参考图，支持去重、分组、标签、管理模式和批量软删除。
- **批量跑图任务**：选择多个提示词和参考图，批量提交绘图 API 调用。
- **队列与日志**：本地队列调度，多 Key 并发，查看任务状态和运行日志。
- **结果图库**：按提示词或批次查看成图，支持收藏、标签、分组、预览、重跑和批量删除。
- **本地优先**：配置、数据库、参考图、结果图都保存在程序同级的 `app-data/` 目录。

## 界面预览

### 批量任务

![批量任务](docs/images/jobs.png)

### 参考图库

![参考图库](docs/images/references.png)

### 结果图库

![结果图库](docs/images/results.png)

## 技术栈

- Electron
- React 18 + TypeScript
- Vite
- Express
- SQLite / better-sqlite3
- Tailwind CSS
- Zustand

## 开发运行

```bash
npm install
npm run dev
```

开发模式会启动：

- Vite 前端服务：`http://localhost:5173`
- Express 本地 API：`http://localhost:3000`
- Electron 桌面窗口

## 构建

```bash
npm run build:vite
npm run electron:build
```

当前 Windows 便携版发布包见 GitHub Releases：

```text
AI跑图工作台-v1.0.1-win-x64-portable.zip
```

下载后解压，运行 `AI跑图工作台.exe` 即可。

## 配置

首次运行会自动创建 `app-data/`：

```text
app-data/
  config/       配置文件
  database/     SQLite 数据库
  references/   参考图
  results/      结果图
  thumbnails/   缩略图
  logs/         日志
```

请在设置页配置绘图 API 地址、模型、质量、最大参考图数量和 API Key。不要把 `app-data/`、数据库、API Key、参考图或结果图提交到公开仓库。

## 版本

- `v1.0.1`：首次公开发布；新增参考图批量软删除和管理模式点击选中优化。

## License

MIT
