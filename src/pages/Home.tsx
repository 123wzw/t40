import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Upload, Brain, Eye, ChevronRight, Sparkles, Zap, Globe } from 'lucide-react';
import { listModels, checkHealth } from '@/utils/api';
import type { ModelInfo } from '../../shared/types';

export default function Home() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [pythonHealth, setPythonHealth] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const health = await checkHealth();
        setPythonHealth(health.pythonHealth);
        const response = await listModels();
        if (response.success) {
          setModels(response.models.slice(0, 3));
        }
      } catch (error) {
        console.error('Load data error:', error);
      }
    };
    loadData();
  }, []);

  const features = [
    {
      icon: Upload,
      title: '照片上传',
      description: '拖拽上传文物多角度照片，支持批量处理，自动识别格式',
      gradient: 'from-neon-purple to-neon-blue',
    },
    {
      icon: Brain,
      title: 'AI 训练',
      description: '基于 Instant-NGP 算法，快速训练高质量神经辐射场模型',
      gradient: 'from-amber-500 to-amber-600',
    },
    {
      icon: Eye,
      title: '3D 渲染',
      description: '实时 3D 交互查看，支持自由视角旋转缩放，丝滑体验',
      gradient: 'from-neon-cyan to-neon-blue',
    },
  ];

  const steps = [
    { num: '01', title: '上传照片', desc: '上传 20+ 张不同角度的文物照片' },
    { num: '02', title: '训练模型', desc: 'AI 自动训练 NeRF 模型，约需 5-10 分钟' },
    { num: '03', title: '自由浏览', desc: '3D 交互查看，下载 .npz 权重文件' },
  ];

  const artifactTypes = [
    { id: 'vase', name: '青铜瓶', emoji: '🏺', color: 'from-amber-600 to-amber-800' },
    { id: 'buddha', name: '佛像', emoji: '🗿', color: 'from-stone-400 to-stone-600' },
    { id: 'pot', name: '陶罐', emoji: '🫖', color: 'from-orange-600 to-red-800' },
  ];

  return (
    <div className="min-h-screen noise-overlay">
      <section className="relative min-h-screen flex items-center justify-center pt-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-neon-purple/5 via-transparent to-neon-cyan/5" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-purple/20 rounded-full blur-3xl animate-pulse-slow" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neon-cyan/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '1.5s' }} />

        <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 glass rounded-full mb-8 animate-float">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span className="text-sm text-gray-300 font-mono">基于 Instant-NGP 的神经辐射场技术</span>
          </div>

          <h1 className="text-7xl font-display font-bold mb-6 leading-tight">
            <span className="gradient-text">让文物</span>
            <br />
            <span className="gold-gradient-text">在数字世界重生</span>
          </h1>

          <p className="text-xl text-gray-400 max-w-2xl mx-auto mb-10 font-mono">
            上传文物多角度照片，AI 自动训练 NeRF 模型，
            <br className="hidden md:block" />
            生成可自由交互的 3D 数字文物，支持 .npz 权重导出
          </p>

          <div className="flex items-center justify-center gap-4 mb-16">
            <Link to="/train" className="btn-primary flex items-center gap-2 text-lg">
              开始创建
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link to="/gallery" className="btn-secondary flex items-center gap-2 text-lg">
              浏览模型库
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          <div className="flex items-center justify-center gap-8">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${pythonHealth ? 'bg-green-500' : 'bg-red-500'} animate-pulse`} />
              <span className="text-sm text-gray-500 font-mono">
                Python 服务: {pythonHealth ? '在线' : '离线'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-neon-purple" />
              <span className="text-sm text-gray-500 font-mono">PyTorch 2.0</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-neon-cyan" />
              <span className="text-sm text-gray-500 font-mono">Three.js WebGL</span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <ChevronRight className="w-6 h-6 text-gray-500 rotate-90" />
        </div>
      </section>

      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-display font-bold mb-4">
              <span className="gradient-text">核心功能</span>
            </h2>
            <p className="text-gray-400 font-mono">三步完成文物数字化，简单高效</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {features.map(({ icon: Icon, title, description, gradient }, idx) => (
              <div
                key={idx}
                className="card group hover:-translate-y-2 transition-all duration-500"
              >
                <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                  <Icon className="w-7 h-7 text-white" />
                </div>
                <h3 className="text-2xl font-display font-semibold mb-3">{title}</h3>
                <p className="text-gray-400 font-mono text-sm leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-display font-bold mb-4">
              <span className="gold-gradient-text">工作流程</span>
            </h2>
            <p className="text-gray-400 font-mono">从照片到 3D 模型的完整流程</p>
          </div>

          <div className="flex md:flex-row flex-col items-center justify-center gap-8">
            {steps.map((step, idx) => (
              <div key={idx} className="flex items-center gap-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full glass flex items-center justify-center border-2 border-neon-purple/30">
                    <span className="text-3xl font-display font-bold gradient-text">{step.num}</span>
                  </div>
                  {idx < steps.length - 1 && (
                    <div className="absolute top-1/2 left-full w-24 h-0.5 bg-gradient-to-r from-neon-purple/50 to-transparent hidden md:block" />
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-display font-semibold mb-1">{step.title}</h3>
                  <p className="text-gray-400 font-mono text-sm">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-display font-bold mb-4">
              <span className="gradient-text">支持文物类型</span>
            </h2>
            <p className="text-gray-400 font-mono">选择对应类型获得最佳训练效果</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-12">
            {artifactTypes.map((type) => (
              <div
                key={type.id}
                className="card text-center group cursor-pointer hover:-translate-y-2 transition-all duration-300"
              >
                <div className={`w-24 h-24 mx-auto mb-6 rounded-full bg-gradient-to-br ${type.color} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                  <span className="text-5xl">{type.emoji}</span>
                </div>
                <h3 className="text-2xl font-display font-semibold mb-2">{type.name}</h3>
                <p className="text-gray-500 font-mono text-sm">推荐上传 20+ 张不同角度照片</p>
              </div>
            ))}
          </div>

          {models.length > 0 && (
            <div className="text-center">
              <p className="text-gray-400 mb-6 font-mono">已训练 {models.length} 个模型</p>
              <Link to="/gallery" className="btn-secondary inline-flex items-center gap-2">
                查看全部模型
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      <footer className="py-12 border-t border-space-700">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <span className="text-2xl">🏺</span>
            <span className="text-xl font-display font-semibold gradient-text">NeRF Studio</span>
          </div>
          <p className="text-gray-500 font-mono text-sm">
            基于 Instant-NGP 的文物三维重建平台 | Powered by PyTorch + Three.js
          </p>
        </div>
      </footer>
    </div>
  );
}
