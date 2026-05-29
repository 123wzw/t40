import { Link, useLocation } from 'react-router-dom';
import { Home, Camera, Image, Github } from 'lucide-react';

export default function Navbar() {
  const location = useLocation();

  const links = [
    { path: '/', label: '首页', icon: Home },
    { path: '/train', label: '训练', icon: Camera },
    { path: '/gallery', label: '模型库', icon: Image },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-neon-purple/20">
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-neon-purple to-neon-cyan flex items-center justify-center group-hover:scale-105 transition-transform">
              <span className="text-xl">🏺</span>
            </div>
            <div>
              <h1 className="text-xl font-display font-semibold gradient-text">
                NeRF Studio
              </h1>
              <p className="text-xs text-gray-400 font-mono">文物三维重建平台</p>
            </div>
          </Link>

          <div className="flex items-center gap-6">
            {links.map(({ path, label, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-300 ${
                  location.pathname === path
                    ? 'bg-neon-purple/20 text-neon-purple'
                    : 'text-gray-400 hover:text-white hover:bg-space-800/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-sm font-medium">{label}</span>
              </Link>
            ))}

            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 text-gray-400 hover:text-white transition-colors"
            >
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </div>
    </nav>
  );
}
