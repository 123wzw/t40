import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Image as ImageIcon,
  Settings,
  Play,
  X,
  Trash2,
  Loader2,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { createUploadSession, uploadImages, startTraining, getTrainingStatus } from '@/utils/api';
import { useTrainStore } from '@/store/useTrainStore';
import type { TrainStatus } from '../../shared/types';

const SHAPE_TYPES = [
  { id: 'vase', name: '青铜瓶', emoji: '🏺' },
  { id: 'buddha', name: '佛像', emoji: '🗿' },
  { id: 'pot', name: '陶罐', emoji: '🫖' },
  { id: 'sphere', name: '通用球体', emoji: '⚱️' },
];

const TRAIN_PARAMS = [
  { key: 'maxIterations', label: '最大迭代次数', min: 100, max: 2000, step: 100, default: 500 },
  { key: 'batchSize', label: '批次大小', min: 256, max: 4096, step: 256, default: 1024 },
  { key: 'learningRate', label: '学习率', min: 0.001, max: 0.05, step: 0.001, default: 0.01 },
  { key: 'resolution', label: '训练分辨率', min: 64, max: 256, step: 32, default: 128 },
];

export default function Train() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollIntervalRef = useRef<number | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedShape, setSelectedShape] = useState('vase');
  const [params, setParams] = useState<Record<string, number>>(
    TRAIN_PARAMS.reduce((acc, p) => ({ ...acc, [p.key]: p.default }), {})
  );

  const {
    uploadId,
    uploadedFiles,
    uploadedImageIds,
    taskId,
    trainStatus,
    setUploadId,
    addUploadedFiles,
    clearUploads,
    setTaskId,
    setTrainStatus,
    setIsPolling,
    setError,
    reset,
  } = useTrainStore();

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  const startPolling = useCallback(async (id: string) => {
    setIsPolling(true);

    const poll = async () => {
      try {
        const status = await getTrainingStatus(id);
        setTrainStatus(status);

        if (status.status === 'completed' && status.modelId) {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
          }
          setIsPolling(false);
          setTimeout(() => {
            navigate(`/render/${status.modelId}`);
          }, 2000);
        } else if (status.status === 'error') {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
          }
          setIsPolling(false);
          setError(status.error || '训练失败');
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    };

    poll();
    pollIntervalRef.current = window.setInterval(poll, 2000);
  }, [navigate, setTrainStatus, setIsPolling, setError]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      await handleFileUpload(files);
    }
  }, []);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      await handleFileUpload(files);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleFileUpload = async (files: File[]) => {
    try {
      if (!uploadId) {
        const session = await createUploadSession();
        setUploadId(session.uploadId);
      }

      const currentUploadId = uploadId || (await createUploadSession()).uploadId;
      if (!uploadId) setUploadId(currentUploadId);

      const response = await uploadImages(currentUploadId, files);
      addUploadedFiles(files, response.imageIds);
    } catch (err: any) {
      setError(err.message || '上传失败');
    }
  };

  const removeFile = (index: number) => {
    const newFiles = [...uploadedFiles];
    const newIds = [...uploadedImageIds];
    newFiles.splice(index, 1);
    newIds.splice(index, 1);
    clearUploads();
    newFiles.forEach((_, i) => addUploadedFiles([newFiles[i]], [newIds[i]]));
  };

  const handleStartTraining = async () => {
    if (uploadedImageIds.length === 0) {
      setError('请至少上传一张照片');
      return;
    }

    try {
      setError(null);
      const response = await startTraining({
        imageIds: uploadedImageIds,
        params: {
          maxIterations: params.maxIterations,
          batchSize: params.batchSize,
          learningRate: params.learningRate,
          resolution: params.resolution,
          numViews: Math.min(20, uploadedFiles.length || 20),
        },
        uploadDir: uploadId || undefined,
        shapeType: selectedShape,
      });

      setTaskId(response.taskId);
      startPolling(response.taskId);
    } catch (err: any) {
      setError(err.message || '开始训练失败');
    }
  };

  const handleReset = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }
    reset();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-400';
      case 'training': return 'text-neon-purple';
      case 'error': return 'text-red-400';
      default: return 'text-gray-400';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="w-5 h-5 text-green-400" />;
      case 'training': return <Loader2 className="w-5 h-5 text-neon-purple animate-spin" />;
      case 'error': return <AlertCircle className="w-5 h-5 text-red-400" />;
      default: return null;
    }
  };

  const chartData = trainStatus?.lossHistory?.map((loss, idx) => ({
    iteration: idx + 1,
    loss: Math.log10(loss + 1e-8),
  })) || [];

  return (
    <div className="min-h-screen pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-6">
        <div className="mb-8">
          <h1 className="text-4xl font-display font-bold mb-2">
            <span className="gradient-text">训练模型</span>
          </h1>
          <p className="text-gray-400 font-mono">
            上传文物多角度照片，配置训练参数，开始训练 NeRF 模型
          </p>
        </div>

        {useTrainStore.getState().error && (
          <div className="mb-6 p-4 glass border border-red-500/30 rounded-lg flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-red-400 font-mono text-sm">{useTrainStore.getState().error}</p>
            <button
              onClick={() => setError(null)}
              className="ml-auto p-1 hover:bg-red-500/20 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            {!trainStatus && (
              <>
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300 ${
                    isDragOver
                      ? 'border-neon-purple bg-neon-purple/10'
                      : 'border-space-700 hover:border-neon-purple/50 hover:bg-space-800/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-neon-purple/20 flex items-center justify-center">
                    <Upload className="w-8 h-8 text-neon-purple" />
                  </div>
                  <h3 className="text-xl font-display font-semibold mb-2">拖拽照片到此处</h3>
                  <p className="text-gray-400 font-mono text-sm mb-4">
                    或点击选择文件，支持 JPG、PNG 格式
                  </p>
                  <p className="text-xs text-gray-500 font-mono">
                    建议上传 20+ 张不同角度的照片，覆盖全方位视角
                  </p>
                </div>

                {uploadedFiles.length > 0 && (
                  <div className="card">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-display font-semibold flex items-center gap-2">
                        <ImageIcon className="w-5 h-5 text-neon-cyan" />
                        已上传 {uploadedFiles.length} 张照片
                      </h3>
                      <button
                        onClick={clearUploads}
                        className="text-red-400 hover:text-red-300 text-sm font-mono flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        清空
                      </button>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 max-h-60 overflow-y-auto p-2">
                      {uploadedFiles.map((file, idx) => (
                        <div key={idx} className="relative group aspect-square">
                          <img
                            src={URL.createObjectURL(file)}
                            alt={file.name}
                            className="w-full h-full object-cover rounded-lg"
                          />
                          <button
                            onClick={() => removeFile(idx)}
                            className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {trainStatus && (
              <div className="card">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-display font-semibold flex items-center gap-3">
                    {getStatusIcon(trainStatus.status)}
                    <span className={getStatusColor(trainStatus.status)}>
                      {trainStatus.status === 'pending' && '等待训练'}
                      {trainStatus.status === 'training' && '训练中...'}
                      {trainStatus.status === 'completed' && '训练完成'}
                      {trainStatus.status === 'error' && '训练失败'}
                    </span>
                  </h3>
                  <span className="text-gray-400 font-mono text-sm">
                    任务 ID: {trainStatus.taskId.slice(0, 8)}...
                  </span>
                </div>

                <div className="mb-6">
                  <div className="flex justify-between text-sm font-mono mb-2">
                    <span className="text-gray-400">训练进度</span>
                    <span className={getStatusColor(trainStatus.status)}>
                      {trainStatus.currentIteration} / {trainStatus.maxIterations}
                    </span>
                  </div>
                  <div className="h-3 bg-space-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-neon-purple to-neon-cyan transition-all duration-500 relative"
                      style={{ width: `${trainStatus.progress}%` }}
                    >
                      <div className="absolute inset-0 bg-white/20 animate-pulse" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="p-4 glass rounded-lg">
                    <p className="text-gray-400 font-mono text-xs mb-1">当前 Loss</p>
                    <p className="text-2xl font-display font-bold text-neon-purple">
                      {trainStatus.loss.toFixed(6)}
                    </p>
                  </div>
                  <div className="p-4 glass rounded-lg">
                    <p className="text-gray-400 font-mono text-xs mb-1">完成度</p>
                    <p className="text-2xl font-display font-bold text-neon-cyan">
                      {trainStatus.progress.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {chartData.length > 1 && (
                  <div className="h-48">
                    <p className="text-gray-400 font-mono text-xs mb-2">Loss 曲线 (log 刻度)</p>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <XAxis
                          dataKey="iteration"
                          stroke="#64748b"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke="#64748b"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => v.toFixed(1)}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#1e293b',
                            border: '1px solid #6366f133',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          formatter={(value: number) => [Math.pow(10, value).toFixed(6), 'Loss']}
                        />
                        <Line
                          type="monotone"
                          dataKey="loss"
                          stroke="#6366f1"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {trainStatus.status === 'completed' && trainStatus.modelId && (
                  <div className="mt-6 p-4 border border-green-500/30 rounded-lg bg-green-500/10">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-green-400 font-semibold mb-1">🎉 训练完成！</p>
                        <p className="text-gray-400 font-mono text-sm">
                          即将跳转到 3D 渲染页面...
                        </p>
                      </div>
                      <button
                        onClick={() => navigate(`/render/${trainStatus.modelId}`)}
                        className="btn-primary flex items-center gap-2"
                      >
                        立即查看
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {trainStatus.status === 'error' && (
                  <button onClick={handleReset} className="btn-secondary w-full mt-4">
                    重新开始
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="card">
              <h3 className="text-lg font-display font-semibold mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5 text-amber-400" />
                文物类型
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {SHAPE_TYPES.map((type) => (
                  <button
                    key={type.id}
                    onClick={() => setSelectedShape(type.id)}
                    disabled={!!trainStatus}
                    className={`p-4 rounded-lg border-2 transition-all duration-300 ${
                      selectedShape === type.id
                        ? 'border-neon-purple bg-neon-purple/20'
                        : 'border-space-700 hover:border-space-600'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    <span className="text-2xl block mb-1">{type.emoji}</span>
                    <span className="text-sm font-medium">{type.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 className="text-lg font-display font-semibold mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5 text-neon-cyan" />
                训练参数
              </h3>
              <div className="space-y-5">
                {TRAIN_PARAMS.map((param) => (
                  <div key={param.key}>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-300 font-mono">{param.label}</span>
                      <span className="text-neon-purple font-mono">{params[param.key]}</span>
                    </div>
                    <input
                      type="range"
                      min={param.min}
                      max={param.max}
                      step={param.step}
                      value={params[param.key]}
                      onChange={(e) => setParams({ ...params, [param.key]: Number(e.target.value) })}
                      disabled={!!trainStatus}
                      className="w-full h-2 bg-space-800 rounded-lg appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: `linear-gradient(to right, #6366f1 0%, #6366f1 ${((params[param.key] - param.min) / (param.max - param.min)) * 100}%, #1e293b ${((params[param.key] - param.min) / (param.max - param.min)) * 100}%, #1e293b 100%)`,
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {!trainStatus && (
              <button
                onClick={handleStartTraining}
                disabled={uploadedImageIds.length === 0}
                className="btn-gold w-full flex items-center justify-center gap-2 text-lg"
              >
                <Play className="w-5 h-5" />
                开始训练
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
