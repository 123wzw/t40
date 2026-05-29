# NeRF Studio - 文物三维重建平台

基于 Instant-NGP 算法的 NeRF 训练与推理平台，实现文物的 3D 数字化重建与交互展示。

## 技术架构

### 后端
- **AI 引擎**: Python 3.10 + PyTorch 2.0 + FastAPI
- **API 网关**: Node.js + Express.js
- **核心算法**: 简化版 Instant-NGP（哈希编码 + MLP + 体渲染）

### 前端
- **框架**: React 18 + TypeScript + Vite
- **3D 渲染**: Three.js + @react-three/fiber + @react-three/drei
- **状态管理**: Zustand
- **样式**: TailwindCSS 3
- **图表**: Recharts

## 功能特性

### 核心功能
1. **照片上传**: 拖拽上传文物多角度照片，支持批量处理
2. **AI 训练**: 基于 Instant-NGP 算法训练神经辐射场模型
3. **3D 渲染**: 实时 3D 交互查看，支持自由视角旋转缩放
4. **模型导出**: 训练完成后导出 `.npz` 权重文件

### 支持文物类型
- 🏺 青铜瓶
- 🗿 佛像
- 🫖 陶罐
- ⚱️ 通用球体

## 快速开始

### 环境要求
- Node.js >= 18
- Python >= 3.10
- PyTorch >= 2.0 (推荐 CUDA 版本)

### 一键启动（Windows）

```bash
# 安装前端依赖
npm install

# 安装 Python 依赖
cd python
pip install -r requirements.txt
cd ..

# 启动所有服务
start_all.bat
```

### 手动启动

**1. 启动 Python AI 服务**
```bash
cd python
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**2. 启动 Node.js API 服务**
```bash
npm run server:dev
```

**3. 启动前端开发服务器**
```bash
npm run client:dev
```

### 访问地址
- 前端界面: http://localhost:5173
- Node.js API: http://localhost:3001
- Python API: http://localhost:8000
- API 文档: http://localhost:8000/docs

## 项目结构

```
t40/
├── src/                    # 前端源码
│   ├── components/         # React 组件
│   │   ├── Navbar.tsx      # 导航栏
│   │   └── NeRFViewer.tsx  # 3D 渲染组件
│   ├── pages/              # 页面组件
│   │   ├── Home.tsx        # 首页
│   │   ├── Train.tsx       # 训练页
│   │   ├── Render.tsx      # 渲染页
│   │   └── Gallery.tsx     # 模型库
│   ├── store/              # Zustand 状态管理
│   ├── utils/              # 工具函数
│   └── types/              # TypeScript 类型
├── api/                    # Node.js 后端
│   ├── controllers/        # 控制器
│   ├── services/           # 业务逻辑
│   └── routes/             # 路由定义
├── python/                 # Python AI 服务
│   ├── models/             # Instant-NGP 模型实现
│   │   ├── hash_encoder.py    # 哈希编码
│   │   ├── nerf_mlp.py        # MLP 网络
│   │   ├── instant_ngp.py     # 主模型
│   │   └── volume_renderer.py # 体渲染器
│   ├── services/           # 训练/推理服务
│   └── main.py             # FastAPI 入口
├── data/
│   ├── uploads/            # 用户上传图片
│   ├── models/             # 训练好的 .npz 权重
│   └── checkpoints/        # 训练检查点
├── shared/                 # 前后端共享类型
└── .trae/documents/        # 项目文档
    ├── prd.md              # 产品需求文档
    └── architecture.md     # 技术架构文档
```

## API 接口

### Node.js API (端口 3001)

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/upload/session` | 创建上传会话 |
| POST | `/api/upload/:uploadId` | 上传照片 |
| POST | `/api/train/start` | 开始训练 |
| GET | `/api/train/status/:taskId` | 查询训练状态 |
| POST | `/api/render` | 渲染请求 |
| GET | `/api/model` | 获取模型列表 |
| GET | `/api/model/:modelId/download` | 下载模型权重 |

### Python API (端口 8000)

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |
| POST | `/api/train/start` | 开始训练 |
| GET | `/api/train/status/:taskId` | 查询训练状态 |
| POST | `/api/render` | 渲染图像 |
| GET | `/api/model` | 获取模型列表 |
| GET | `/api/model/:modelId/download` | 下载权重 |

## 模型权重格式 (.npz)

训练完成后导出的 `.npz` 文件包含：

```
- hash_embeddings:    [num_levels, num_entries, feature_dim] 哈希表嵌入
- mlp_weights:       MLP 各层权重数组
- mlp_biases:        MLP 各层偏置数组
- dir_encoder_weights: 方向编码器权重
- dir_encoder_biases:  方向编码器偏置
- meta_info:         元信息（训练参数、分辨率等）
```

## 训练参数说明

| 参数 | 默认值 | 范围 | 说明 |
|------|--------|------|------|
| maxIterations | 500 | 100-2000 | 最大训练迭代次数 |
| batchSize | 1024 | 256-4096 | 批次大小 |
| learningRate | 0.01 | 0.001-0.05 | 学习率 |
| resolution | 128 | 64-256 | 训练分辨率 |

## 操作说明

1. **上传照片**: 在训练页拖拽或点击上传文物多角度照片（建议 20+ 张）
2. **选择类型**: 选择文物类型（青铜瓶、佛像、陶罐等）
3. **配置参数**: 调整训练参数（迭代次数、学习率等）
4. **开始训练**: 点击"开始训练"，实时查看训练进度和 Loss 曲线
5. **查看结果**: 训练完成后自动跳转到渲染页，可自由拖拽旋转查看 3D 模型
6. **导出权重**: 点击"下载权重"导出 `.npz` 格式模型文件

## 核心算法

### Instant-NGP 简化实现
- **多分辨率哈希编码**: 16 级分辨率，从 16 到 512
- **哈希表大小**: 2^14 条目，每级 2 维特征
- **MLP 结构**: 3 层隐藏层，64 维隐藏单元
- **体渲染**: 分层采样 + 重要性重采样，64 + 32 采样点

### 合成数据生成
为了快速演示，系统内置合成数据生成器，可生成：
- 参数化 3D 形状（花瓶、佛像、陶罐等）
- 自动生成多角度相机位姿
- 实时渲染训练图像

## 开发命令

```bash
npm run dev          # 同时启动前端和后端
npm run client:dev   # 仅启动前端
npm run server:dev   # 仅启动后端
npm run build        # 构建生产版本
npm run check        # TypeScript 类型检查
npm run lint         # ESLint 检查
```

## 许可证

MIT License
