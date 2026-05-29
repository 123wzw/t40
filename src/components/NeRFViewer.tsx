import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { renderImage, preloadModel } from '@/utils/api';
import type { RenderRequest, LightSource } from '../../shared/types';
import {
  Loader,
  Maximize2,
  Minimize2,
  RefreshCw,
  Download,
  Camera,
  Sun,
  ChevronDown,
  ChevronUp,
  Power,
  PowerOff,
} from 'lucide-react';

interface NeRFViewerProps {
  modelId: string;
  width?: number;
  height?: number;
}

const DEFAULT_LIGHTS: LightSource[] = [
  {
    name: 'key',
    position: [2.0, 2.0, 2.0],
    color: '#ffffff',
    intensity: 1.0,
    enabled: true,
  },
  {
    name: 'fill',
    position: [-2.0, 0.5, -1.0],
    color: '#6366f1',
    intensity: 0.5,
    enabled: true,
  },
  {
    name: 'rim',
    position: [0.0, 2.0, -2.0],
    color: '#f59e0b',
    intensity: 0.3,
    enabled: true,
  },
];

function alphaBlend(
  rgbData: ImageData,
  alphaData: ImageData,
  bgColor: [number, number, number] = [10, 15, 28]
): ImageData {
  const pixels = rgbData.data;
  const alpha = alphaData.data;
  const out = new ImageData(rgbData.width, rgbData.height);
  const od = out.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const a = alpha[i] / 255.0;
    const ia = 1.0 - a;
    od[i] = Math.round(pixels[i] * a + bgColor[0] * ia);
    od[i + 1] = Math.round(pixels[i + 1] * a + bgColor[1] * ia);
    od[i + 2] = Math.round(pixels[i + 2] * a + bgColor[2] * ia);
    od[i + 3] = 255;
  }
  return out;
}

function loadBase64AsImageData(base64: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, img.width, img.height));
    };
    img.onerror = reject;
    img.src = `data:image/png;base64,${base64}`;
  });
}

function imageDataToBase64(imageData: ImageData): string {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

function LightPanelItem({
  light,
  onChange,
}: {
  light: LightSource;
  onChange: (light: LightSource) => void;
}) {
  const labels: Record<string, string> = {
    key: '主光源 (Key)',
    fill: '填充光 (Fill)',
    rim: '轮廓光 (Rim)',
  };

  return (
    <div className="space-y-3 py-3 border-b border-space-700 last:border-b-0">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-4 h-4 rounded-full border border-space-600"
            style={{ backgroundColor: light.color, opacity: light.enabled ? 1 : 0.3 }}
          />
          <span className="text-sm font-medium text-gray-200">{labels[light.name]}</span>
        </div>
        <button
          onClick={() => onChange({ ...light, enabled: !light.enabled })}
          className={`p-1.5 rounded transition-colors ${
            light.enabled
              ? 'bg-neon-purple/20 text-neon-purple hover:bg-neon-purple/30'
              : 'bg-space-700/50 text-gray-500 hover:bg-space-700'
          }`}
        >
          {light.enabled ? <Power className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-400 mb-1 block">颜色</label>
          <input
            type="color"
            value={light.color}
            onChange={(e) => onChange({ ...light, color: e.target.value })}
            disabled={!light.enabled}
            className="w-full h-8 rounded cursor-pointer bg-transparent disabled:opacity-50"
          />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1 block">强度: {light.intensity.toFixed(2)}</label>
          <input
            type="range"
            min="0"
            max="3"
            step="0.1"
            value={light.intensity}
            onChange={(e) => onChange({ ...light, intensity: parseFloat(e.target.value) })}
            disabled={!light.enabled}
            className="w-full h-8 accent-neon-purple disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-gray-400 mb-1 block">
          位置: ({light.position.map((p) => p.toFixed(1)).join(', ')})
        </label>
        <div className="grid grid-cols-3 gap-2">
          {['X', 'Y', 'Z'].map((axis, idx) => (
            <div key={axis}>
              <span className="text-xs text-gray-500">{axis}</span>
              <input
                type="range"
                min="-5"
                max="5"
                step="0.1"
                value={light.position[idx]}
                onChange={(e) => {
                  const newPos = [...light.position] as [number, number, number];
                  newPos[idx] = parseFloat(e.target.value);
                  onChange({ ...light, position: newPos });
                }}
                disabled={!light.enabled}
                className="w-full h-6 accent-neon-purple disabled:opacity-50"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function NeRFViewer({ modelId, width = 800, height = 600 }: NeRFViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const animationIdRef = useRef<number | null>(null);
  const frameIdRef = useRef<number>(0);
  const lightHelpersRef = useRef<THREE.PointLight[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRendering, setIsRendering] = useState(false);
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [renderResolution, setRenderResolution] = useState({ w: 400, h: 300 });
  const [showLightPanel, setShowLightPanel] = useState(false);
  const [lights, setLights] = useState<LightSource[]>(DEFAULT_LIGHTS);
  const [useLighting, setUseLighting] = useState(true);

  const cameraStateRef = useRef({
    position: [2.0, 0.5, 2.0] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
    fov: 50,
  });

  const isDraggingRef = useRef(false);
  const pendingRenderRef = useRef(false);

  const updateLightHelpers = useCallback(() => {
    if (!sceneRef.current) return;

    lightHelpersRef.current.forEach((l) => sceneRef.current?.remove(l));
    lightHelpersRef.current = [];

    lights.forEach((light) => {
      if (!light.enabled) return;
      const pointLight = new THREE.PointLight(light.color, light.intensity * 2, 10);
      pointLight.position.set(...light.position);
      sceneRef.current?.add(pointLight);
      lightHelpersRef.current.push(pointLight);
    });
  }, [lights]);

  useEffect(() => {
    updateLightHelpers();
  }, [lights, updateLightHelpers]);

  const fetchRender = useCallback(async () => {
    if (!cameraRef.current || isRendering) return;

    const camera = cameraRef.current;
    const target = new THREE.Vector3();
    target.copy(controlsRef.current?.target || new THREE.Vector3());

    const request: RenderRequest = {
      modelId,
      camera: {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [target.x, target.y, target.z],
        fov: camera.fov,
        width: renderResolution.w,
        height: renderResolution.h,
      },
      lights: useLighting ? lights : undefined,
    };

    setIsRendering(true);
    try {
      const response = await renderImage(request);
      if (response.success && response.imageData) {
        if (response.alphaData) {
          try {
            const [rgbImgData, alphaImgData] = await Promise.all([
              loadBase64AsImageData(response.imageData),
              loadBase64AsImageData(response.alphaData),
            ]);
            const blended = alphaBlend(rgbImgData, alphaImgData, [10, 15, 28]);
            setCurrentImage(imageDataToBase64(blended));
          } catch {
            setCurrentImage(`data:image/png;base64,${response.imageData}`);
          }
        } else {
          setCurrentImage(`data:image/png;base64,${response.imageData}`);
        }
      }
    } catch (error) {
      console.error('Render error:', error);
    } finally {
      setIsRendering(false);
    }
  }, [modelId, renderResolution.w, renderResolution.h, isRendering, lights, useLighting]);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1c);
    scene.fog = new THREE.FogExp2(0x0a0f1c, 0.1);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      cameraStateRef.current.fov,
      width / height,
      0.1,
      1000
    );
    camera.position.set(...cameraStateRef.current.position);
    camera.lookAt(...cameraStateRef.current.target);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 1.0;
    controls.maxDistance = 5.0;
    controls.target.set(...cameraStateRef.current.target);
    controls.update();
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0x404080, 0.2);
    scene.add(ambientLight);

    const gridHelper = new THREE.GridHelper(4, 20, 0x334155, 0x1e293b);
    gridHelper.position.y = -1.0;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(0.5);
    axesHelper.position.y = -0.99;
    scene.add(axesHelper);

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.3,
      0.4,
      0.85
    );
    composer.addPass(bloomPass);
    composerRef.current = composer;

    const animate = () => {
      animationIdRef.current = requestAnimationFrame(animate);
      controls.update();
      composer.render();

      if (!isDraggingRef.current && !isRendering && pendingRenderRef.current) {
        pendingRenderRef.current = false;
        frameIdRef.current++;
        if (frameIdRef.current % 3 === 0) {
          fetchRender();
        }
      }
    };
    animate();

    const onStart = () => {
      isDraggingRef.current = true;
    };

    const onEnd = () => {
      isDraggingRef.current = false;
      pendingRenderRef.current = true;
    };

    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);

    const preload = async () => {
      try {
        await preloadModel(modelId);
        setIsLoading(false);
        fetchRender();
      } catch (error) {
        console.error('Preload error:', error);
        setIsLoading(false);
      }
    };
    preload();

    return () => {
      if (animationIdRef.current) {
        cancelAnimationFrame(animationIdRef.current);
      }
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
      renderer.dispose();
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, [modelId, width, height, fetchRender]);

  const handleResetView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(2.0, 0.5, 2.0);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
      pendingRenderRef.current = true;
    }
  };

  const handleScreenshot = () => {
    if (!currentImage) return;
    const link = document.createElement('a');
    link.download = `nerf-${modelId}-${Date.now()}.png`;
    link.href = currentImage;
    link.click();
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!isFullscreen) {
      containerRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
    setIsFullscreen(!isFullscreen);
  };

  const handleLightChange = (index: number, newLight: LightSource) => {
    const newLights = [...lights];
    newLights[index] = newLight;
    setLights(newLights);
    setTimeout(() => {
      pendingRenderRef.current = true;
    }, 100);
  };

  const handleResetLights = () => {
    setLights(DEFAULT_LIGHTS);
    setTimeout(() => {
      pendingRenderRef.current = true;
    }, 100);
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full rounded-lg overflow-hidden" />

      {currentImage && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <img
            src={currentImage}
            alt="NeRF Render"
            className="max-w-[90%] max-h-[90%] object-contain rounded-lg shadow-2xl shadow-neon-purple/20 border border-neon-purple/30"
            style={{
              width: `${renderResolution.w}px`,
              height: `${renderResolution.h}px`,
            }}
          />
        </div>
      )}

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-space-900/80 backdrop-blur-sm">
          <div className="text-center">
            <Loader className="w-12 h-12 text-neon-purple animate-spin mx-auto mb-4" />
            <p className="text-gray-300 font-mono text-sm">加载模型中...</p>
          </div>
        </div>
      )}

      {isRendering && (
        <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-2 glass rounded-lg text-sm">
          <Loader className="w-4 h-4 text-neon-cyan animate-spin" />
          <span className="text-gray-300">渲染中...</span>
        </div>
      )}

      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          onClick={() => setShowLightPanel(!showLightPanel)}
          className={`p-2 glass rounded-lg transition-colors ${
            showLightPanel ? 'bg-neon-purple/30 text-neon-purple' : 'hover:bg-space-700/50'
          }`}
          title="光照控制"
        >
          <Sun className="w-5 h-5" />
        </button>
        <button
          onClick={handleResetView}
          className="p-2 glass rounded-lg hover:bg-space-700/50 transition-colors"
          title="重置视角"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
        <button
          onClick={handleScreenshot}
          className="p-2 glass rounded-lg hover:bg-space-700/50 transition-colors"
          title="截图"
        >
          <Camera className="w-5 h-5" />
        </button>
        <button
          onClick={toggleFullscreen}
          className="p-2 glass rounded-lg hover:bg-space-700/50 transition-colors"
          title="全屏"
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
      </div>

      {showLightPanel && (
        <div className="absolute top-16 right-4 w-72 max-h-[60vh] overflow-y-auto glass rounded-lg p-4 z-10">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Sun className="w-4 h-4 text-neon-yellow" />
              光照控制
            </h3>
            <button
              onClick={() => setShowLightPanel(false)}
              className="p-1 hover:bg-space-700/50 rounded"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between mb-3 pb-2 border-b border-space-700">
            <label className="text-xs text-gray-400">启用光照着色</label>
            <button
              onClick={() => {
                setUseLighting(!useLighting);
                setTimeout(() => {
                  pendingRenderRef.current = true;
                }, 100);
              }}
              className={`relative w-10 h-5 rounded-full transition-colors ${
                useLighting ? 'bg-neon-purple' : 'bg-space-700'
              }`}
            >
              <div
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                  useLighting ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {useLighting && (
            <>
              {lights.map((light, index) => (
                <LightPanelItem
                  key={light.name}
                  light={light}
                  onChange={(newLight) => handleLightChange(index, newLight)}
                />
              ))}

              <button
                onClick={handleResetLights}
                className="w-full mt-3 py-2 text-xs text-gray-400 hover:text-gray-200 border border-dashed border-space-600 rounded transition-colors"
              >
                重置灯光
              </button>
            </>
          )}
        </div>
      )}

      <div className="absolute bottom-4 left-4 glass rounded-lg px-4 py-3 text-sm">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-gray-400">分辨率: </span>
            <select
              value={`${renderResolution.w}x${renderResolution.h}`}
              onChange={(e) => {
                const [w, h] = e.target.value.split('x').map(Number);
                setRenderResolution({ w, h });
                setTimeout(() => {
                  pendingRenderRef.current = true;
                }, 100);
              }}
              className="bg-space-800 border border-space-700 rounded px-2 py-1 text-sm"
            >
              <option value="300x225">300 x 225</option>
              <option value="400x300">400 x 300</option>
              <option value="512x384">512 x 384</option>
              <option value="800x600">800 x 600</option>
            </select>
          </div>
          <a
            href={`/api/model/${modelId}/download`}
            download
            className="flex items-center gap-2 px-3 py-1.5 btn-secondary text-sm"
          >
            <Download className="w-4 h-4" />
            下载权重
          </a>
        </div>
      </div>

      <div className="absolute bottom-4 right-4 glass rounded-lg px-4 py-3 text-xs text-gray-400">
        <p>🖱️ 左键旋转 | 滚轮缩放 | 右键平移</p>
      </div>
    </div>
  );
}
