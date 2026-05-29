## 1. 架构设计

本项目采用前后端分离架构，前端负责用户交互与 3D 渲染，后端负责 NeRF 模型训练与推理。后端分为 Python 服务（PyTorch 训练）和 Node.js 服务（API 网关与文件管理），通过共享文件系统进行模型权重交换。

```mermaid
flowchart TD
    subgraph "前端层"
        A["React + TypeScript"] --> B["Three.js 3D 渲染器"]
        A --> C["上传/训练管理界面"]
    end
    
    subgraph "API 网关层"
        D["Express.js API 服务"]
    end
    
    subgraph "AI 引擎层"
        E["PyTorch Instant-NGP 训练"]
        F["模型推理服务"]
    end
    
    subgraph "数据层"
        G["文件系统（上传图片）"]
        H[".npz 权重文件"]
        I["训练日志/状态"]
    end
    
    C --> D
    B --> F
    D --> E
    D --> G
    E --> H
    F --> H
    E --> I
```

## 2. 技术描述

- **前端**：React@18 + TypeScript + Vite + TailwindCSS@3 + Zustand + Three.js + @react-three/fiber + @react-three/drei + @react-three/postprocessing
- **初始化工具**：vite-init
- **后端 API**：Express@4 (Node.js) - 负责文件上传、训练任务调度、状态查询
- **AI 引擎**：Python 3.10 + PyTorch 2.0 + FastAPI - 实现 Instant-NGP 简化版算法
- **数据存储**：本地文件系统，无需数据库
- **状态管理**：Zustand 管理前端训练状态、渲染参数

### 技术栈说明
1. **Instant-NGP 简化实现**：
   - 多层感知机（MLP）+ 哈希编码（Hash Encoding）
   - 体渲染（Volume Rendering）使用数值积分
   - 支持导出 .npz 格式权重文件

2. **前端渲染方案**：
   - 方案 A：后端推理 API - 前端发送相机参数，后端返回渲染图像（兼容性好）
   - 方案 B：前端 WebGL 直接加载权重 - 使用 Three.js ShaderMaterial 实现体渲染（性能好）
   - 本项目实现方案 A，确保浏览器兼容性

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 首页，平台介绍与快速入口 |
| /train | 训练页，照片上传与训练管理 |
| /render/:modelId | 渲染页，3D 文物查看器 |
| /api/upload | POST 上传训练照片 |
| /api/train/start | POST 开始训练任务 |
| /api/train/status/:taskId | GET 查询训练状态 |
| /api/model/:modelId | GET 下载模型权重 |
| /api/render | POST 推理请求，返回渲染图像 |

## 4. API 定义

### TypeScript 类型定义
```typescript
// 照片上传
interface UploadResponse {
  success: boolean;
  imageIds: string[];
  uploadDir: string;
}

// 训练请求
interface TrainRequest {
  imageIds: string[];
  params: {
    maxIterations: number;
    batchSize: number;
    learningRate: number;
    resolution: number;
  };
}

interface TrainResponse {
  success: boolean;
  taskId: string;
}

// 训练状态
interface TrainStatus {
  taskId: string;
  status: 'pending' | 'training' | 'completed' | 'error';
  progress: number;
  currentIteration: number;
  maxIterations: number;
  loss: number;
  modelId?: string;
  error?: string;
}

// 渲染请求
interface RenderRequest {
  modelId: string;
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
    width: number;
    height: number;
  };
}

interface RenderResponse {
  success: boolean;
  imageData: string; // base64 编码的 PNG
}
```

### Python API (FastAPI)
```python
# POST /api/train/start
# 接收图像目录和参数，启动训练进程

# GET /api/train/status/{task_id}
# 返回训练进度和 Loss

# POST /api/render
# 接收相机参数，执行推理返回图像

# GET /api/model/{model_id}/download
# 下载 .npz 权重文件
```

## 5. 服务器架构图

```mermaid
flowchart LR
    subgraph "Node.js API 服务"
        A["UploadController"] --> B["FileService"]
        C["TrainController"] --> D["TaskScheduler"]
        E["RenderController"] --> F["PythonClient"]
    end
    
    subgraph "Python AI 服务"
        G["FastAPI 入口"] --> H["TrainService"]
        G --> I["RenderService"]
        H --> J["InstantNGP 模型"]
        I --> J
        J --> K["HashEncoder"]
        J --> L["VolumeRenderer"]
    end
    
    subgraph "文件系统"
        M["uploads/"]
        N["models/"]
        O["checkpoints/"]
    end
    
    B --> M
    D --> G
    F --> G
    H --> N
    H --> O
    I --> N
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    TRAIN_TASK {
        string taskId PK
        string status
        int currentIteration
        int maxIterations
        float loss
        string uploadDir
        string modelId FK
        datetime createdAt
        datetime updatedAt
    }
    
    MODEL {
        string modelId PK
        string name
        string weightsPath
        int iterationsTrained
        float finalLoss
        string[] imageIds
        datetime createdAt
    }
    
    UPLOADED_IMAGE {
        string imageId PK
        string filename
        string filepath
        int width
        int height
        string taskId FK
    }
    
    TRAIN_TASK ||--o{ UPLOADED_IMAGE : contains
    TRAIN_TASK ||--o| MODEL : produces
```

### 6.2 模型权重格式 (.npz)
```
保存内容:
  - hash_embeddings: 哈希表嵌入向量 [num_levels, num_entries, feature_dim]
  - mlp_weights: MLP 各层权重
  - mlp_biases: MLP 各层偏置
  - meta_info: 元信息（训练参数、分辨率、边界框等）
```

### 6.3 项目目录结构
```
t40/
├── src/                    # 前端源码
│   ├── components/         # React 组件
│   ├── pages/              # 页面组件
│   ├── hooks/              # 自定义 Hooks
│   ├── utils/              # 工具函数
│   ├── store/              # Zustand 状态管理
│   └── types/              # TypeScript 类型定义
├── api/                    # Node.js 后端
│   ├── controllers/        # 控制器
│   ├── services/           # 业务逻辑
│   └── routes/             # 路由定义
├── python/                 # Python AI 服务
│   ├── models/             # Instant-NGP 模型实现
│   ├── services/           # 训练/推理服务
│   └── main.py             # FastAPI 入口
├── data/
│   ├── uploads/            # 用户上传图片
│   ├── models/             # 训练好的 .npz 权重
│   └── checkpoints/        # 训练检查点
└── shared/                 # 前后端共享类型
```
