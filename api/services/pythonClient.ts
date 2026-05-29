import axios from 'axios';

const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://localhost:8000';

export const pythonClient = axios.create({
  baseURL: PYTHON_API_URL,
  timeout: 300000,
});

export async function checkPythonHealth(): Promise<boolean> {
  try {
    const response = await pythonClient.get('/api/health');
    return response.data.status === 'ok';
  } catch {
    return false;
  }
}

export async function startTraining(
  imageIds: string[],
  params: any,
  uploadDir?: string,
  shapeType: string = 'vase'
): Promise<{ success: boolean; taskId: string }> {
  try {
    const response = await pythonClient.post('/api/train/start', {
      imageIds,
      params,
      uploadDir,
      shapeType,
    });
    return response.data;
  } catch (error: any) {
    throw new Error(error.message || 'Failed to start training');
  }
}

export async function getTrainingStatus(taskId: string): Promise<any> {
  try {
    const response = await pythonClient.get(`/api/train/status/${taskId}`);
    return response.data;
  } catch (error: any) {
    throw new Error(error.message || 'Failed to get training status');
  }
}

export async function renderImage(request: any): Promise<any> {
  try {
    const response = await pythonClient.post('/api/render', request);
    return response.data;
  } catch (error: any) {
    throw new Error(error.message || 'Failed to render image');
  }
}

export async function listModels(): Promise<any> {
  try {
    const response = await pythonClient.get('/api/model');
    return response.data;
  } catch (error) {
    return {
      success: false,
      models: [],
      error: 'Python service unavailable'
    };
  }
}

export async function downloadModel(modelId: string): Promise<any> {
  try {
    const response = await pythonClient.get(`/api/model/${modelId}/download`, {
      responseType: 'arraybuffer',
    });
    return response.data;
  } catch (error: any) {
    throw error;
  }
}

export async function preloadModel(modelId: string): Promise<boolean> {
  try {
    const response = await pythonClient.get(`/api/model/${modelId}/preload`);
    return response.data.success;
  } catch {
    return false;
  }
}
