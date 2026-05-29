import { create } from 'zustand';
import type { TrainStatus, ModelInfo } from '../../shared/types';

interface TrainState {
  uploadId: string | null;
  uploadedFiles: File[];
  uploadedImageIds: string[];
  taskId: string | null;
  trainStatus: TrainStatus | null;
  models: ModelInfo[];
  isPolling: boolean;
  error: string | null;

  setUploadId: (id: string) => void;
  addUploadedFiles: (files: File[], imageIds: string[]) => void;
  clearUploads: () => void;
  setTaskId: (id: string) => void;
  setTrainStatus: (status: TrainStatus) => void;
  setModels: (models: ModelInfo[]) => void;
  setIsPolling: (polling: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

export const useTrainStore = create<TrainState>((set) => ({
  uploadId: null,
  uploadedFiles: [],
  uploadedImageIds: [],
  taskId: null,
  trainStatus: null,
  models: [],
  isPolling: false,
  error: null,

  setUploadId: (id) => set({ uploadId: id }),
  addUploadedFiles: (files, imageIds) =>
    set((state) => ({
      uploadedFiles: [...state.uploadedFiles, ...files],
      uploadedImageIds: [...state.uploadedImageIds, ...imageIds],
    })),
  clearUploads: () => set({ uploadedFiles: [], uploadedImageIds: [] }),
  setTaskId: (id) => set({ taskId: id }),
  setTrainStatus: (status) => set({ trainStatus: status }),
  setModels: (models) => set({ models }),
  setIsPolling: (polling) => set({ isPolling: polling }),
  setError: (error) => set({ error }),
  reset: () =>
    set({
      uploadId: null,
      uploadedFiles: [],
      uploadedImageIds: [],
      taskId: null,
      trainStatus: null,
      isPolling: false,
      error: null,
    }),
}));
