import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import NeRFViewer from '@/components/NeRFViewer';
import { useEffect, useState } from 'react';
import { listModels } from '@/utils/api';
import type { ModelInfo } from '../../shared/types';

export default function Render() {
  const { modelId } = useParams<{ modelId: string }>();
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);

  useEffect(() => {
    const loadModelInfo = async () => {
      try {
        const response = await listModels();
        if (response.success && modelId) {
          const info = response.models.find((m) => m.modelId === modelId);
          setModelInfo(info || null);
        }
      } catch (error) {
        console.error('Load model info error:', error);
      }
    };
    loadModelInfo();
  }, [modelId]);

  if (!modelId) {
    return (
      <div className="min-h-screen pt-24 pb-12 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 font-mono mb-4">未指定模型 ID</p>
          <Link to="/gallery" className="btn-primary inline-flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            返回模型库
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-20">
      <div className="h-[calc(100vh-5rem)]">
        <div className="absolute top-24 left-6 z-20">
          <Link
            to="/gallery"
            className="inline-flex items-center gap-2 px-4 py-2 glass rounded-lg hover:bg-space-700/50 transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            返回模型库
          </Link>
        </div>

        {modelInfo && (
          <div className="absolute top-24 right-6 z-20 glass rounded-lg px-4 py-3 max-w-xs">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-4 h-4 text-neon-cyan" />
              <span className="font-display font-semibold">模型信息</span>
            </div>
            <div className="space-y-1 text-sm font-mono">
              <p className="text-gray-300">
                <span className="text-gray-500">名称:</span> {modelInfo.name}
              </p>
              <p className="text-gray-300">
                <span className="text-gray-500">迭代次数:</span> {modelInfo.iterationsTrained}
              </p>
              <p className="text-gray-300">
                <span className="text-gray-500">最终 Loss:</span> {modelInfo.finalLoss.toFixed(6)}
              </p>
              <p className="text-gray-300">
                <span className="text-gray-500">模型 ID:</span> {modelInfo.modelId.slice(0, 12)}...
              </p>
            </div>
          </div>
        )}

        <NeRFViewer modelId={modelId} width={1200} height={800} />
      </div>
    </div>
  );
}
