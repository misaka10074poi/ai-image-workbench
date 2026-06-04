# AI 跑图工作台 - 系统架构设计文档

> 架构师：高建远  
> 日期：2026-05-13  
> 版本：v1.0

---

## Part A: 系统设计

### 1. 实现方案（Implementation Approach）

#### 1.1 技术选型与理由

| 技术 | 用途 | 理由 |
|------|------|------|
| **Electron** | 桌面应用框架 | 跨平台、生态成熟、可打包为 EXE、支持 Node.js 后端能力 |
| **React 18** | 前端 UI 框架 | 组件化、生态丰富、适合复杂状态管理 |
| **TypeScript** | 类型安全 | 减少运行时错误、提升可维护性 |
| **SQLite (better-sqlite3)** | 本地数据库 | 单文件、零配置、支持复杂查询、适合本地应用 |
| **Express** | 本地后端服务 | 提供 REST API、与 Electron 主进程解耦 |
| **React Router** | 前端路由 | SPA 页面切换 |
| **Zustand** | 状态管理 | 轻量级、TypeScript 友好、适合 React |
| **Tailwind CSS** | 样式方案 | 快速开发、一致性设计 |
| **Sharp** | 图像处理 | 生成缩略图、高效处理大图 |
| **Axios** | HTTP 客户端 | API 调用、支持拦截器 |

#### 1.2 架构模式

采用 **Electron + Express 本地后端 + React 前端** 的三层架构：

```
┌─────────────────────────────────────────────────────────────┐
│                      Electron 主进程                        │
│  - 窗口管理                                                │
│  - 原生功能（文件选择、资源管理器打开等）                   │
│  - IPC 通信桥接                                           │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ IPC / HTTP
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Express 本地后端服务                     │
│  - REST API (localhost:3000)                              │
│  - SQLite 数据库操作                                       │
│  - 任务队列调度器                                          │
│  - API 调用封装（gpt-image-2）                            │
│  - 文件操作（复制、缩略图生成）                           │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      React 前端应用                         │
│  - 页面组件（总览、提示词库、参考图库等）                  │
│  - 状态管理（Zustand）                                     │
│  - UI 组件库                                              │
└─────────────────────────────────────────────────────────────┘
```

#### 1.3 核心难点分析

1. **多 Key 并发调度**：需要精确控制任务状态，避免多 Key 抢同一任务
2. **参考图多文件上传**：multipart/form-data 动态构建、重复 append image 字段
3. **重启恢复机制**：running/retrying → interrupted 状态转换
4. **缩略图性能**：大量 4K 图片的缩略图生成和缓存策略
5. **数据一致性**：提示词快照、参考图快照在删除后的可追溯性

---

### 2. 项目目录结构（File List）

```
ai-image-workbench/
├── electron/
│   ├── main.js                    # Electron 主进程入口
│   ├── preload.js                 # 预加载脚本（IPC 桥接）
│   └── ipc-handlers.js           # IPC 通信处理
├── backend/
│   ├── server.js                  # Express 服务入口
│   ├── api/
│   │   ├── prompts.js            # 提示词 API 路由
│   │   ├── references.js         # 参考图 API 路由
│   │   ├── jobs.js               # 任务 API 路由
│   │   ├── results.js            # 结果图 API 路由
│   │   ├── logs.js               # 日志 API 路由
│   │   ├── keys.js               # API Key API 路由
│   │   └── settings.js           # 设置 API 路由
│   ├── services/
│   │   ├── api-client.js         # gpt-image-2 API 封装
│   │   ├── queue-manager.js      # 任务队列调度器
│   │   ├── thumbnail-service.js  # 缩略图生成服务
│   │   ├── file-service.js       # 文件操作服务
│   │   └── log-service.js        # 日志服务
│   └── db/
│       ├── database.js            # SQLite 连接和初始化
│       ├── prompts-dao.js        # 提示词数据访问对象
│       ├── references-dao.js     # 参考图数据访问对象
│       ├── jobs-dao.js           # 任务数据访问对象
│       ├── results-dao.js        # 结果图数据访问对象
│       ├── logs-dao.js           # 日志数据访问对象
│       ├── keys-dao.js           # Key 数据访问对象
│       └── settings-dao.js      # 设置数据访问对象
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.tsx               # 应用根组件
│   │   ├── main.tsx              # React 入口
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx     # 总览页
│   │   │   ├── PromptsPage.tsx   # 提示词库页
│   │   │   ├── ReferencesPage.tsx # 参考图库页
│   │   │   ├── JobsPage.tsx      # 跑图任务页
│   │   │   ├── QueuePage.tsx     # 队列日志页
│   │   │   ├── ResultsPage.tsx   # 结果图库页
│   │   │   └── SettingsPage.tsx  # 设置页
│   │   ├── components/
│   │   │   ├── common/
│   │   │   │   ├── PageHeader.tsx
│   │   │   │   ├── SearchBar.tsx
│   │   │   │   ├── TagSelector.tsx
│   │   │   │   ├── FolderTree.tsx
│   │   │   │   ├── ConfirmDialog.tsx
│   │   │   │   ├── ImagePreview.tsx
│   │   │   │   └── Pagination.tsx
│   │   │   ├── prompts/
│   │   │   │   ├── PromptCard.tsx
│   │   │   │   ├── PromptEditor.tsx
│   │   │   │   ├── PromptImport.tsx
│   │   │   │   └── PromptBatchActions.tsx
│   │   │   ├── references/
│   │   │   │   ├── ReferenceCard.tsx
│   │   │   │   ├── ReferenceUpload.tsx
│   │   │   │   └── ReferencePreview.tsx
│   │   │   ├── jobs/
│   │   │   │   ├── JobSubmitDialog.tsx
│   │   │   │   ├── JobCard.tsx
│   │   │   │   └── JobLogViewer.tsx
│   │   │   ├── results/
│   │   │   │   ├── ResultCard.tsx
│   │   │   │   ├── ResultDetail.tsx
│   │   │   │   └── ResultBatchActions.tsx
│   │   │   └── queue/
│   │   │       ├── QueueControls.tsx
│   │   │       └── QueueStatusBadge.tsx
│   │   ├── stores/
│   │   │   ├── usePromptStore.ts
│   │   │   ├── useReferenceStore.ts
│   │   │   ├── useJobStore.ts
│   │   │   ├── useResultStore.ts
│   │   │   ├── useLogStore.ts
│   │   │   └── useSettingStore.ts
│   │   ├── hooks/
│   │   │   ├── useApi.ts
│   │   │   ├── usePagination.ts
│   │   │   └── useSelection.ts
│   │   ├── types/
│   │   │   ├── prompt.ts
│   │   │   ├── reference.ts
│   │   │   ├── job.ts
│   │   │   ├── result.ts
│   │   │   ├── log.ts
│   │   │   └── api.ts
│   │   └── utils/
│   │       ├── format.ts
│   │       └── constants.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── app-data/                      # 数据目录（运行时创建）
│   ├── config/
│   │   └── settings.json         # 应用配置
│   ├── database/
│   │   └── app.db               # SQLite 数据库
│   ├── references/               # 参考图存储
│   ├── results/                  # 结果图存储
│   ├── thumbnails/               # 缩略图缓存
│   └── logs/                    # 日志文件
├── package.json                  # 根 package.json（统一脚本）
├── electron-builder.json        # Electron 打包配置
├── tsconfig.json                # 根 TypeScript 配置
└── README.md
```

---

### 3. 数据结构与接口（Data Structures and Interfaces）

```mermaid
classDiagram
    class Prompt {
        +string id
        +string title
        +string content
        +string folderId
        +string[] tags
        +Date createdAt
        +Date updatedAt
    }
    
    class ReferenceImage {
        +string id
        +string name
        +string file
        +string thumbnail
        +string folderId
        +string[] tags
        +number width
        +number height
        +number byteLength
        +string hash
        +Date createdAt
    }
    
    class Job {
        +string id
        +string promptId
        +string promptSnapshot
        +string[] referenceImageIds
        +string ratio
        +string size
        +string model
        +string quality
        +JobStatus status
        +number attempt
        +number maxRetries
        +string keyId
        +Date createdAt
        +Date startedAt
        +Date completedAt
        +number durationMs
        +string error
        +string resultImageId
    }
    
    class ResultImage {
        +string id
        +string file
        +string thumbnail
        +string promptId
        +string jobId
        +string promptSnapshot
        +string[] referenceImageIds
        +ReferenceSnapshot[] referenceSnapshots
        +string[] tags
        +string ratio
        +number width
        +number height
        +string model
        +string quality
        +string remoteUrl
        +Date createdAt
        +number durationMs
        +number attemptCount
    }
    
    class ReferenceSnapshot {
        +string id
        +string name
        +string thumbnail
    }
    
    class ApiKey {
        +string id
        +string name
        +string keyValue
        +boolean enabled
        +Date lastUsedAt
        +string lastError
        +boolean busy
    }
    
    class ApiService {
        +string id
        +string name
        +string apiBase
        +string model
        +string quality
        +boolean enabled
        +number maxConcurrency
    }
    
    class AppLog {
        +string id
        +string level
        +string source
        +string message
        +string details
        +Date createdAt
    }
    
    class Folder {
        +string id
        +string name
        +string parentId
        +string type
    }
    
    Prompt "1" --> "*" Job : creates
    Job "1" --> "0..1" ResultImage : produces
    ReferenceImage "*" --> "*" Job : used by
    ResultImage --> ReferenceSnapshot : snapshots
```

**枚举类型定义**：

```typescript
// JobStatus
type JobStatus = 'queued' | 'running' | 'retrying' | 'succeeded' | 'failed' | 'canceled' | 'interrupted';

// LogLevel
type LogLevel = 'info' | 'warn' | 'error';

// ImageRatio
type ImageRatio = '16:9' | '9:16' | '1:1';

// ImageSize
type ImageSize = '3840x2160' | '2160x3840' | '2880x2880';
```

---

### 4. 程序调用流程（Program Call Flow）

#### 4.1 提交跑图任务流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant UI as JobsPage
    participant API as Express API
    participant QM as QueueManager
    participant AC as ApiClient
    participant DB as SQLite
    participant EXT as gpt-image-2 API

    U->>UI: 选择提示词和参考图，点击提交
    UI->>UI: 显示确认对话框（任务数、比例、并发数）
    U->>UI: 确认提交
    UI->>API: POST /api/jobs/batch-create
    API->>DB: 批量插入 Job 记录（status=queued）
    DB-->>API: 返回创建的 Job 列表
    API->>QM: 触发 schedule()
    QM->>DB: 查询 queued 任务和空闲 Key
    loop 每个空闲 Key
        QM->>DB: 更新 Job.status = running, 分配 keyId
        QM->>AC: runJob(job, key)
        AC->>EXT: POST /v1/images/generations 或 /v1/images/edits
        EXT-->>AC: 返回 url 或 b64_json
        AC->>AC: 下载图片或解码 base64
        AC->>DB: 保存 ResultImage 记录
        AC->>QM: 标记任务成功，触发下一个 schedule()
    end
    QM-->>API: 返回任务状态
    API-->>UI: 返回提交结果
    UI->>UI: 刷新队列日志页面
```

#### 4.2 参考图上传流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant UI as ReferencesPage
    participant API as Express API
    participant FS as FileService
    participant TS as ThumbnailService
    participant DB as SQLite

    U->>UI: 选择参考图文件
    UI->>API: POST /api/references/upload（multipart）
    API->>FS: 计算文件 hash（SHA-256）
    FS-->>API: 返回 hash
    API->>DB: 查询相同 hash 的参考图
    alt 已存在
        API-->>UI: 返回已存在提示
    else 不存在
        API->>FS: 复制文件到 references/ 目录
        FS-->>API: 返回新文件路径
        API->>TS: 生成缩略图（保存到 thumbnails/）
        TS-->>API: 返回缩略图路径
        API->>DB: 插入 ReferenceImage 记录
        DB-->>API: 返回新记录
        API-->>UI: 返回成功
        UI->>UI: 刷新参考图库
    end
```

#### 4.3 应用启动恢复流程

```mermaid
sequenceDiagram
    participant Main as Electron Main
    participant Server as Express Server
    participant DB as SQLite
    participant QM as QueueManager

    Main->>Server: 启动 Express 服务
    Server->>DB: 初始化数据库（创建表如果不存在）
    DB-->>Server: 数据库就绪
    Server->>DB: 查询 running 和 retrying 状态的任务
    DB-->>Server: 返回中断的任务列表
    Server->>DB: 将这些任务状态更新为 interrupted
    Server->>QM: 初始化队列调度器
    QM->>DB: 加载 queued 任务
    QM->>QM: 开始监听队列事件
    Server-->>Main: 服务启动完成
    Main->>Main: 创建浏览器窗口，加载前端
```

---

### 5. 任务队列调度设计（Queue Scheduler Design）

#### 5.1 核心调度逻辑

```mermaid
stateDiagram-v2
    [*] --> Idle: 队列初始化
    Idle --> Scheduling: 有新任务 / Key 空闲
    Scheduling --> HasFreeKey: 检查可用 Key
    HasFreeKey --> HasQueuedJob: 有空闲 Key
    HasFreeKey --> Idle: 无空闲 Key
    HasQueuedJob --> AssignJob: 有排队任务
    HasQueuedJob --> Idle: 无排队任务
    AssignJob --> Running: 标记任务 running，分配 Key
    Running --> Success: API 调用成功
    Running --> ShouldRetry: API 调用失败
    ShouldRetry --> Retry: attempt < maxRetries
    ShouldRetry --> Failed: attempt >= maxRetries
    Retry --> Queued: 重新入队（status=queued, attempt+1）
    Queued --> Scheduling: 重新调度
    Success --> Scheduling: 触发下一次调度
    Failed --> Scheduling: 触发下一次调度
    Idle --> Paused: 用户暂停队列
    Paused --> Scheduling: 用户继续队列
```

#### 5.2 并发控制伪代码

```javascript
class QueueManager {
    constructor() {
        this.isPaused = false;
        this.activeJobs = new Map(); // keyId -> jobId
    }

    async schedule() {
        if (this.isPaused) return;

        while (this.hasFreeKey() && this.hasQueuedJob()) {
            const freeKey = this.getFirstFreeKey();
            const job = this.getFirstQueuedJob();

            // 先标记 running，防止其他 Key 抢任务
            await this.db.updateJob(job.id, {
                status: 'running',
                keyId: freeKey.id,
                startedAt: new Date(),
                attempt: job.attempt + 1
            });

            this.activeJobs.set(freeKey.id, job.id);
            freeKey.busy = true;

            // 异步执行，不阻塞调度器
            this.runJobAsync(job, freeKey);
        }
    }

    async runJobAsync(job, key) {
        try {
            const result = await this.apiClient.generateImage({
                prompt: job.promptSnapshot,
                referenceImageIds: job.referenceImageIds,
                size: job.size,
                apiKey: key.keyValue
            });

            await this.handleSuccess(job, result);
        } catch (error) {
            await this.handleFailure(job, error);
        } finally {
            key.busy = false;
            this.activeJobs.delete(key.id);
            this.schedule(); // 继续调度
        }
    }

    async handleFailure(job, error) {
        if (job.attempt < job.maxRetries) {
            // 重试：重新入队
            await this.db.updateJob(job.id, {
                status: 'queued',
                error: error.message,
                keyId: null
            });
        } else {
            // 最终失败
            await this.db.updateJob(job.id, {
                status: 'failed',
                error: error.message,
                completedAt: new Date()
            });
        }
    }
}
```

---

### 6. API 接口封装设计（API Client Design）

#### 6.1 ApiClient 类设计

```mermaid
classDiagram
    class ApiClient {
        -string apiBase
        -string model
        -string quality
        +generateImage(request: GenerateRequest): Promise~GenerateResponse~
        +testConnection(apiKey: string): Promise~boolean~
        +listModels(apiKey: string): Promise~string[]~
    }
    
    class GenerateRequest {
        +string prompt
        +string[] referenceImageIds
        +string size
        +string quality
        +string apiKey
    }
    
    class GenerateResponse {
        +string imageUrl
        +string b64Json
        +number width
        +number height
    }
    
    ApiClient --> GenerateRequest : creates
    ApiClient --> GenerateResponse : returns
```

#### 6.2 API 调用封装（关键代码逻辑）

```javascript
// services/api-client.js

class ApiClient {
    constructor(apiBase, model, quality) {
        this.apiBase = apiBase;
        this.model = model;
        this.quality = quality;
    }

    /**
     * 不带参考图：调用 /v1/images/generations
     */
    async generateWithoutReferences(request) {
        const response = await axios.post(
            `${this.apiBase}/v1/images/generations`,
            {
                model: this.model,
                prompt: request.prompt,
                size: request.size,
                quality: request.quality,
                n: 1
            },
            {
                headers: {
                    'Authorization': `Bearer ${request.apiKey}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        return this._processResponse(response.data);
    }

    /**
     * 带参考图：调用 /v1/images/edits
     * 使用 multipart/form-data
     */
    async generateWithReferences(request, referenceFiles) {
        const formData = new FormData();
        formData.append('model', this.model);
        formData.append('prompt', request.prompt);
        formData.append('size', request.size);
        formData.append('quality', request.quality);
        formData.append('n', '1');

        // 多张参考图：重复 append 同一个字段名
        for (const file of referenceFiles) {
            formData.append('image', file.buffer, file.originalname);
        }

        const response = await axios.post(
            `${this.apiBase}/v1/images/edits`,
            formData,
            {
                headers: {
                    'Authorization': `Bearer ${request.apiKey}`
                    // 不要手动设置 Content-Type，让 axios 自动生成 boundary
                },
                maxBodyLength: Infinity,
                maxContentLength: Infinity
            }
        );

        return this._processResponse(response.data);
    }

    /**
     * 兼容 url 和 b64_json 两种返回格式
     */
    async _processResponse(data) {
        const imageData = data.data[0];

        if (imageData.url) {
            // 下载远程图片
            const imageBuffer = await this._downloadImage(imageData.url);
            return {
                imageBuffer,
                source: 'url',
                remoteUrl: imageData.url
            };
        } else if (imageData.b64_json) {
            // 解码 base64
            const imageBuffer = Buffer.from(imageData.b64_json, 'base64');
            return {
                imageBuffer,
                source: 'b64_json',
                remoteUrl: null
            };
        } else {
            throw new Error('API 返回格式异常：既没有 url 也没有 b64_json');
        }
    }

    async _downloadImage(url) {
        const response = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 60000 // 60 秒超时
        });
        return Buffer.from(response.data);
    }

    /**
     * 测试 API 连通性
     */
    async testConnection(apiKey) {
        try {
            const response = await axios.get(
                `${this.apiBase}/v1/models`,
                {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`
                    }
                }
            );
            return response.data.data.some(m => m.id === this.model);
        } catch (error) {
            throw new Error(`API 测试失败：${error.message}`);
        }
    }
}
```

---

### 7. 数据库表设计（SQLite Schema）

```sql
-- prompts 表：提示词库
CREATE TABLE prompts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    folder_id TEXT,
    tags TEXT, -- JSON array
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    deleted_at DATETIME -- 软删除
);

-- references 表：参考图库
CREATE TABLE references (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    thumbnail_path TEXT NOT NULL,
    folder_id TEXT,
    tags TEXT, -- JSON array
    width INTEGER,
    height INTEGER,
    byte_length INTEGER,
    hash TEXT NOT NULL, -- SHA-256，用于去重
    created_at DATETIME NOT NULL,
    deleted_at DATETIME -- 软删除
);

-- jobs 表：跑图任务
CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    prompt_id TEXT NOT NULL,
    prompt_snapshot TEXT NOT NULL, -- 提交时的提示词快照
    reference_image_ids TEXT, -- JSON array
    ratio TEXT NOT NULL, -- 16:9 / 9:16 / 1:1
    size TEXT NOT NULL, -- 3840x2160 / 2160x3840 / 2880x2880
    model TEXT NOT NULL DEFAULT 'gpt-image-2',
    quality TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'queued',
    attempt INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 1,
    key_id TEXT,
    created_at DATETIME NOT NULL,
    started_at DATETIME,
    completed_at DATETIME,
    duration_ms INTEGER,
    error TEXT,
    result_image_id TEXT,
    FOREIGN KEY (prompt_id) REFERENCES prompts(id),
    FOREIGN KEY (key_id) REFERENCES keys(id)
);

-- results 表：结果图库
CREATE TABLE results (
    id TEXT PRIMARY KEY,
    file_path TEXT NOT NULL,
    thumbnail_path TEXT NOT NULL,
    prompt_id TEXT NOT NULL,
    job_id TEXT NOT NULL,
    prompt_snapshot TEXT NOT NULL, -- 提示词快照
    reference_image_ids TEXT, -- JSON array
    reference_snapshots TEXT, -- JSON array of {id, name, thumbnail}
    tags TEXT, -- JSON array
    ratio TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    model TEXT NOT NULL,
    quality TEXT NOT NULL,
    remote_url TEXT,
    created_at DATETIME NOT NULL,
    duration_ms INTEGER,
    attempt_count INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (prompt_id) REFERENCES prompts(id),
    FOREIGN KEY (job_id) REFERENCES jobs(id)
);

-- logs 表：任务日志
CREATE TABLE logs (
    id TEXT PRIMARY KEY,
    job_id TEXT,
    level TEXT NOT NULL, -- info / warn / error
    source TEXT NOT NULL, -- system / api / queue
    message TEXT NOT NULL,
    details TEXT,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (job_id) REFERENCES jobs(id)
);

-- keys 表：API Key 管理
CREATE TABLE keys (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    key_value TEXT NOT NULL, -- 完整 Key（仅在本地显示）
    enabled INTEGER NOT NULL DEFAULT 1,
    last_used_at DATETIME,
    last_error TEXT,
    created_at DATETIME NOT NULL
);

-- settings 表：应用设置
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL -- JSON 格式
);

-- folders 表：分组/文件夹
CREATE TABLE folders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_id TEXT,
    type TEXT NOT NULL, -- prompt / reference / result
    created_at DATETIME NOT NULL
);

-- 索引优化
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_jobs_prompt_id ON jobs(prompt_id);
CREATE INDEX idx_results_prompt_id ON results(prompt_id);
CREATE INDEX idx_results_job_id ON results(job_id);
CREATE INDEX idx_logs_job_id ON logs(job_id);
CREATE INDEX idx_logs_created_at ON logs(created_at);
CREATE INDEX idx_references_hash ON references(hash);
```

---

### 8. 前端页面结构与组件划分

#### 8.1 页面路由设计

```mermaid
graph TD
    A[App.tsx] --> B[Sidebar 导航]
    A --> C[Main Content]
    C --> D[Dashboard 总览]
    C --> E[PromptsPage 提示词库]
    C --> F[ReferencesPage 参考图库]
    C --> G[JobsPage 跑图任务]
    C --> H[QueuePage 队列日志]
    C --> I[ResultsPage 结果图库]
    C --> J[SettingsPage 设置]
```

#### 8.2 状态管理方案（Zustand Stores）

```typescript
// stores/useJobStore.ts
interface JobStore {
    jobs: Job[];
    isLoading: boolean;
    filter: JobFilter;
    
    // Actions
    fetchJobs: () => Promise<void>;
    submitJobs: (request: BatchJobRequest) => Promise<void>;
    pauseQueue: () => Promise<void>;
    resumeQueue: () => Promise<void>;
    cancelQueuedJobs: (jobIds: string[]) => Promise<void>;
    retryFailedJobs: (jobIds: string[]) => Promise<void>;
}

// stores/useResultStore.ts
interface ResultStore {
    results: ResultImage[];
    selectedIds: string[];
    viewMode: 'grid' | 'list';
    filter: ResultFilter;
    
    // Actions
    fetchResults: () => Promise<void>;
    toggleSelect: (id: string) => void;
    selectAll: () => void;
    clearSelection: () => void;
    addTags: (ids: string[], tags: string[]) => Promise<void>;
    removeTags: (ids: string[], tags: string[]) => Promise<void>;
    rerunJob: (resultId: string, options?: RerunOptions) => Promise<void>;
}
```

---

### 9. 缩略图生成和缓存机制

#### 9.1 缩略图规格

| 类型 | 尺寸 | 质量 | 用途 |
|------|------|------|------|
| 参考图缩略图 | 300x300 (cover) | 80 | 参考图库宫格 |
| 结果图缩略图 | 400x400 (contain) | 80 | 结果图库宫格 |
| 预览图 | 1200x1200 (contain) | 85 | 大图预览 |

#### 9.2 缓存策略

```javascript
// services/thumbnail-service.js

class ThumbnailService {
    /**
     * 生成缩略图（如果已存在则直接返回）
     */
    async generateThumbnail(sourcePath, thumbnailPath, options = {}) {
        // 检查缓存
        if (await fileExists(thumbnailPath)) {
            return thumbnailPath;
        }

        // 使用 Sharp 生成缩略图
        await sharp(sourcePath)
            .resize(options.width || 400, options.height || 400, {
                fit: options.fit || 'inside',
                withoutEnlargement: true
            })
            .jpeg({ quality: options.quality || 80 })
            .toFile(thumbnailPath);

        return thumbnailPath;
    }
}
```

---

### 10. Anything UNCLEAR（待明确事项）

1. **API 地址和模型名称**：需求文档中指定为 `https://ai.t8star.cn` 和 `gpt-image-2`，但用户可能更换，因此设置为可配置。

2. **参考图最大数量**：需求建议默认最多 4 张，已在设置中可配置。

3. **数据目录位置**：需求建议放在 EXE 同级目录的 `app-data/`，已按此实现。

4. **Electron 打包方案**：使用 `electron-builder`，需要确认是否需要代码签名。

5. **大量图片性能优化**：需求提到宫格不能卡顿，建议使用虚拟滚动（react-window）优化大列表。

---

## Part B: 任务分解（Task Decomposition）

### 11. 所需依赖包（Required Packages）

```
# Electron 相关
electron@^28.0.0
electron-builder@^24.0.0
concurrently@^8.0.0
wait-on@^7.0.0

# 前端相关
react@^18.2.0
react-dom@^18.2.0
react-router-dom@^6.20.0
typescript@^5.2.0
vite@^5.0.0
@vitejs/plugin-react@^4.2.0
tailwindcss@^3.3.0
zustand@^4.4.0
axios@^1.6.0

# 后端相关
express@^4.18.0
cors@^2.8.5
multer@^1.4.5-lts.1
form-data@^4.0.0

# 数据库和文件操作
better-sqlite3@^9.2.0
sharp@^0.33.0
uuid@^9.0.0
fs-extra@^11.1.0
jimp@^0.22.0

# 开发依赖
@types/react@^18.2.0
@types/node@^20.0.0
eslint@^8.0.0
prettier@^3.0.0
```

---

### 12. 任务列表（按依赖顺序排列，不超过 5 个任务）

#### **T01: 项目基础设施和配置**

| 属性 | 值 |
|------|-----|
| **Task ID** | T01 |
| **Task Name** | 项目基础设施搭建 |
| **Source Files** | `package.json`, `electron/main.js`, `electron/preload.js`, `backend/server.js`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `tsconfig.json`, `vite.config.ts`, `electron-builder.json` |
| **Dependencies** | 无 |
| **Priority** | P0 |

**具体工作**：
- 初始化 Electron + React + TypeScript 项目骨架
- 配置 Electron 主进程和预加载脚本
- 配置 Express 本地后端服务
- 配置 Vite 构建和开发服务器代理
- 配置 Electron 打包脚本（electron-builder）
- 实现 Electron 与主进程的 IPC 通信桥接
- 创建应用数据目录（`app-data/`）

---

#### **T02: 数据层和数据库设计**

| 属性 | 值 |
|------|-----|
| **Task ID** | T02 |
| **Task Name** | 数据库设计和数据访问层实现 |
| **Source Files** | `backend/db/database.js`, `backend/db/prompts-dao.js`, `backend/db/references-dao.js`, `backend/db/jobs-dao.js`, `backend/db/results-dao.js`, `backend/db/logs-dao.js`, `backend/db/keys-dao.js`, `backend/db/settings-dao.js`, `frontend/src/types/*.ts` |
| **Dependencies** | T01 |
| **Priority** | P0 |

**具体工作**：
- 实现 SQLite 数据库初始化（创建所有表）
- 实现各 DAO（数据访问对象）类
- 定义所有 TypeScript 类型（`Prompt`, `ReferenceImage`, `Job`, `ResultImage`, `ApiKey` 等）
- 实现软删除逻辑
- 实现参考图 hash 去重逻辑
- 实现数据迁移和备份功能

---

#### **T03: 核心前端页面和组件**

| 属性 | 值 |
|------|-----|
| **Task ID** | T03 |
| **Task Name** | 前端页面开发和状态管理 |
| **Source Files** | `frontend/src/pages/*.tsx`, `frontend/src/components/**/*.tsx`, `frontend/src/stores/*.ts`, `frontend/src/hooks/*.ts`, `frontend/src/utils/*.ts` |
| **Dependencies** | T01 |
| **Priority** | P0 |

**具体工作**：
- 实现所有页面组件（总览、提示词库、参考图库、跑图任务、队列日志、结果图库、设置）
- 实现通用组件（搜索栏、标签选择器、文件夹树、确认对话框、图片预览等）
- 实现 Zustand 状态管理（所有 stores）
- 实现自定义 Hooks（useApi, usePagination, useSelection）
- 实现宫格/列表视图切换
- 实现多选模式和批量操作
- 实现图片大图预览
- 实现标签和分组筛选

---

#### **T04: API 封装和任务队列调度**

| 属性 | 值 |
|------|-----|
| **Task ID** | T04 |
| **Task Name** | API 客户端和队列调度器实现 |
| **Source Files** | `backend/services/api-client.js`, `backend/services/queue-manager.js`, `backend/services/thumbnail-service.js`, `backend/services/file-service.js`, `backend/services/log-service.js`, `backend/api/*.js` |
| **Dependencies** | T02 |
| **Priority** | P0 |

**具体工作**：
- 实现 `ApiClient`（gpt-image-2 API 封装）
  - 支持无参考图文生图（`/v1/images/generations`）
  - 支持带参考图跑图（`/v1/images/edits`，multipart/form-data）
  - 兼容 `url` 和 `b64_json` 返回格式
- 实现 `QueueManager`（任务队列调度器）
  - 多 Key 并发控制
  - 任务状态精确管理（防止多 Key 抢任务）
  - 失败自动重试逻辑
  - 暂停/继续队列
  - 取消未开始任务
- 实现缩略图生成服务（使用 Sharp）
- 实现文件操作服务（复制、移动、hash 计算）
- 实现日志服务
- 实现所有 REST API 路由

---

#### **T05: 高级功能和打包交付**

| 属性 | 值 |
|------|-----|
| **Task ID** | T05 |
| **Task Name** | 高级功能、性能优化和打包 |
| **Source Files** | `frontend/src/components/**/*`, `backend/services/**/*`, `electron-builder.json`, `package.json` |
| **Dependencies** | T03, T04 |
| **Priority** | P1 |

**具体工作**：
- 实现参考图快照（结果图中保留参考图名称和缩略图）
- 实现提示词快照（结果图中保留生成时的提示词）
- 实现重启恢复机制（running → interrupted）
- 实现"定位本地文件"功能（Windows 资源管理器）
- 实现数据备份和迁移
- 实现虚拟滚动优化（大量图片宫格）
- 实现 API Key 显示/隐藏功能
- 完成 Electron 打包配置
- 编写自检脚本
- 编写用户使用说明

---

### 13. 共享知识（Shared Knowledge for Engineer）

```
1. API 响应格式统一：
   - 所有 API 响应使用 { success: boolean, data: any, message: string } 格式
   
2. 日期时间处理：
   - 所有日期使用 ISO 8601 UTC 格式存储
   - 前端显示时转换为本地时间
   
3. 文件路径处理：
   - 所有路径使用相对路径（相对于 app-data/）
   - 不使用绝对路径，确保数据目录可迁移
   
4. 错误处理：
   - API 调用失败时在 logs 表中记录详细错误信息
   - 不要在日志中打印完整 API Key（只显示前后 4 位）
   
5. 缩略图命名规则：
   - 参考图缩略图：thumbnails/ref-{id}.jpg
   - 结果图缩略图：thumbnails/result-{id}.jpg
   
6. 参考图去重：
   - 使用 SHA-256 hash 进行去重
   - 上传时先计算 hash，如果已存在则提示用户
   
7. 任务状态转换：
   - queued → running → succeeded/failed
   - queued → canceled
   - running → retrying → queued（重试）
   - running/retrying → interrupted（重启恢复）
   
8. 并发控制关键点：
   - 必须先更新任务状态为 running，再分配 Key
   - 使用数据库事务确保状态更新的原子性
   
9. Windows 特定功能：
   - 定位文件：explorer.exe /select,"文件路径"
   - 路径分隔符统一使用 path.join()
   
10. 性能优化：
    - 宫格视图使用虚拟滚动（react-window）
    - 缩略图生成后缓存，避免重复生成
    - 多选操作使用 useSelection Hook，避免整页重绘
```

---

### 14. 任务依赖图（Task Dependency Graph）

```mermaid
graph TD
    T01[T01: 项目基础设施] --> T02[T02: 数据层设计]
    T01 --> T03[T03: 前端页面开发]
    T02 --> T04[T04: API封装和队列调度]
    T03 --> T05[T05: 高级功能和打包]
    T04 --> T05
    
    style T01 fill:#f9d71c,stroke:#333,stroke-width:2px
    style T02 fill:#61dafb,stroke:#333,stroke-width:2px
    style T03 fill:#61dafb,stroke:#333,stroke-width:2px
    style T04 fill:#61dafb,stroke:#333,stroke-width:2px
    style T05 fill:#bbdefb,stroke:#333,stroke-width:2px
```

---

## 附录：关键流程图汇总

### A. 完整业务流程图

```mermaid
graph LR
    A[用户创建提示词] --> B[上传参考图]
    B --> C[提交跑图任务]
    C --> D[任务入队]
    D --> E{队列调度}
    E -->|有空闲Key| F[分配Key, 标记running]
    E -->|无空闲Key| G[等待]
    F --> H{API调用}
    H -->|成功| I[保存结果图]
    H -->|失败且可重试| J[重新入队]
    H -->|失败且不可重试| K[标记失败]
    I --> L[标记成功]
    J --> D
    L --> M[继续调度]
    K --> M
```

---

## 总结

本文档提供了 AI 跑图工作台的完整系统架构设计，包括：

1. ✅ 技术选型和理由
2. ✅ 完整项目目录结构
3. ✅ SQLite 数据库表设计
4. ✅ API 接口封装设计
5. ✅ 前端页面结构和组件划分
6. ✅ 状态管理方案
7. ✅ 任务队列调度设计
8. ✅ 按实现顺序排列的 5 个任务（符合最大任务数限制）

所有设计均严格遵循需求文档中的规范，特别是：
- API 地址：`https://ai.t8star.cn`
- 模型：`gpt-image-2`
- 三种尺寸：16:9 → 3840x2160，9:16 → 2160x3840，1:1 → 2880x2880
- 数据目录：`app-data/`
- 缩略图缓存机制
- 重启恢复机制
- 参考图快照

下一步：按照 T01 → T02 → T03 → T04 → T05 的顺序开始实施。
