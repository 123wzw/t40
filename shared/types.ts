export interface UploadResponse {
  success: boolean;
  imageIds: string[];
  uploadDir: string;
}

export interface TrainRequest {
  imageIds: string[];
  params: {
    maxIterations: number;
    batchSize: number;
    learningRate: number;
    resolution: number;
    numViews?: number;
  };
  uploadDir?: string;
  shapeType?: string;
}

export interface TrainResponse {
  success: boolean;
  taskId: string;
}

export interface TrainStatus {
  taskId: string;
  status: 'pending' | 'training' | 'completed' | 'error';
  progress: number;
  currentIteration: number;
  maxIterations: number;
  loss: number;
  modelId?: string;
  error?: string;
  lossHistory?: number[];
}

export interface LightSource {
  name: 'key' | 'fill' | 'rim';
  position: [number, number, number];
  color: string;
  intensity: number;
  enabled: boolean;
}

export interface RenderRequest {
  modelId: string;
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
    width: number;
    height: number;
  };
  lights?: LightSource[];
}

export interface RenderResponse {
  success: boolean;
  imageData: string;
  alphaData?: string;
  depthData?: string;
  width: number;
  height: number;
  error?: string;
}

export interface ModelInfo {
  modelId: string;
  name: string;
  iterationsTrained: number;
  finalLoss: number;
  createdAt: number;
}

export interface ModelsResponse {
  success: boolean;
  models: ModelInfo[];
  error?: string;
}
