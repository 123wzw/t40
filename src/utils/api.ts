import axios from 'axios';
import type {
  UploadResponse,
  TrainRequest,
  TrainResponse,
  TrainStatus,
  RenderRequest,
  RenderResponse,
  ModelsResponse,
} from '../../shared/types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3003/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

export async function createUploadSession(): Promise<{ success: boolean; uploadId: string }> {
  const response = await apiClient.post('/upload/session');
  return response.data;
}

export async function uploadImages(
  uploadId: string,
  files: File[]
): Promise<UploadResponse> {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('images', file);
  });

  const response = await apiClient.post(`/upload/${uploadId}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
}

export async function startTraining(
  request: TrainRequest
): Promise<TrainResponse> {
  const response = await apiClient.post('/train/start', request);
  return response.data;
}

export async function getTrainingStatus(taskId: string): Promise<TrainStatus> {
  const response = await apiClient.get(`/train/status/${taskId}`);
  return response.data;
}

export async function renderImage(request: RenderRequest): Promise<RenderResponse> {
  const response = await apiClient.post('/render', request);
  return response.data;
}

export async function listModels(): Promise<ModelsResponse> {
  try {
    const response = await apiClient.get('/model');
    return response.data;
  } catch (error) {
    return {
      success: false,
      models: [],
      error: 'Failed to load models',
    };
  }
}

export async function downloadModel(modelId: string): Promise<Blob> {
  const response = await apiClient.get(`/model/${modelId}/download`, {
    responseType: 'blob',
  });
  return response.data;
}

export async function preloadModel(modelId: string): Promise<{ success: boolean }> {
  const response = await apiClient.get(`/render/preload/${modelId}`);
  return response.data;
}

export async function checkHealth(): Promise<{ success: boolean; pythonHealth: boolean }> {
  try {
    const response = await apiClient.get('/health');
    return response.data;
  } catch (error) {
    return {
      success: false,
      pythonHealth: false,
    };
  }
}
