import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Image, Eye, Download, Clock, TrendingDown, Plus, Loader2 } from 'lucide-react';
import { listModels } from '@/utils/api';
import type { ModelInfo } from '../../shared/types';

export default function Gallery() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadModels = async () => {
      try {
        const response = await listModels();
        if (response.success) {
          setModels(response.models);
        }
      } catch (error) {
        console.error('Load models error:', error);
      } finally {
        setIsLoading(false);
      }
    };
    loadModels();
  }, []);

  const formatDate = (timestamp: number) => {
    if (!timestamp) return '未知';
    return new Date(timestamp * 1000).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getShapeEmoji = (name: string) => {
    switch (name) {
      case 'vase': return '🏺';
      case 'buddha': return '🗿';
      case 'pot': return '🫖';
      case 'sphere': return '⚱️';
      default: return '🏺';
    }
  };

  const getShapeName = (name: string) => {
    switch (name) {
      case 'vase': return '青铜瓶';
      case 'buddha': return '佛像';
      case 'pot': return '陶罐';
      case 'sphere': return '通用球体';
      default: return name;
    }
  };

  return (
    <div className="min-h-screen pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-display font-bold mb-2">
              <span className="gradient-text">模型库</span>
            </h1>
            <p className="text-gray-400 font-mono">
              浏览已训练的 NeRF 模型，点击查看 3D 渲染效果
            </p>
          </div>
          <Link to="/train" className="btn-primary flex items-center gap-2">
            <Plus className="w-5 h-5" />
            训练新模型
          </Link>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-neon-purple animate-spin" />
          </div>
        ) : models.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-24 h-24 mx-auto mb-6 rounded-full glass flex items-center justify-center">
              <Image className="w-12 h-12 text-gray-500" />
            </div>
            <h3 className="text-2xl font-display font-semibold mb-2">暂无模型</h3>
            <p className="text-gray-400 font-mono mb-6">
              还没有训练任何模型，点击下方按钮开始训练
            </p>
            <Link to="/train" className="btn-primary inline-flex items-center gap-2">
              <Plus className="w-5 h-5" />
              训练第一个模型
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {models.map((model) => (
              <div key={model.modelId} className="card group hover:-translate-y-1 transition-all duration-300">
                <div className="aspect-video mb-4 rounded-xl bg-gradient-to-br from-space-800 to-space-900 flex items-center justify-center overflow-hidden relative">
                  <span className="text-6xl group-hover:scale-110 transition-transform duration-300">
                    {getShapeEmoji(model.name)}
                  </span>
                  <div className="absolute inset-0 bg-gradient-to-t from-space-900/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                <div className="mb-4">
                  <h3 className="text-xl font-display font-semibold mb-1 flex items-center gap-2">
                    <span>{getShapeEmoji(model.name)}</span>
                    {getShapeName(model.name)}
                  </h3>
                  <p className="text-gray-500 font-mono text-xs">
                    ID: {model.modelId.slice(0, 16)}...
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="p-3 bg-space-800/50 rounded-lg">
                    <div className="flex items-center gap-1 text-gray-500 text-xs mb-1">
                      <TrendingDown className="w-3 h-3" />
                      最终 Loss
                    </div>
                    <p className="text-neon-purple font-mono text-sm font-semibold">
                      {model.finalLoss.toFixed(6)}
                    </p>
                  </div>
                  <div className="p-3 bg-space-800/50 rounded-lg">
                    <div className="flex items-center gap-1 text-gray-500 text-xs mb-1">
                      <Clock className="w-3 h-3" />
                      迭代次数
                    </div>
                    <p className="text-neon-cyan font-mono text-sm font-semibold">
                      {model.iterationsTrained}
                    </p>
                  </div>
                </div>

                <p className="text-gray-500 font-mono text-xs mb-4">
                  创建于 {formatDate(model.createdAt)}
                </p>

                <div className="flex gap-3">
                  <Link
                    to={`/render/${model.modelId}`}
                    className="flex-1 btn-primary flex items-center justify-center gap-2 text-sm py-2"
                  >
                    <Eye className="w-4 h-4" />
                    查看
                  </Link>
                  <a
                    href={`/api/model/${model.modelId}/download`}
                    download
                    className="px-4 py-2 btn-secondary flex items-center gap-2 text-sm"
                  >
                    <Download className="w-4 h-4" />
                    权重
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
