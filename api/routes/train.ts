import express, { type Request, type Response } from 'express';
import { startTraining, getTrainingStatus } from '../services/pythonClient.js';

const router = express.Router();

router.post('/start', async (req: Request, res: Response) => {
  try {
    const { imageIds, params, uploadDir, shapeType } = req.body;

    if (!imageIds || imageIds.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No images provided',
      });
      return;
    }

    const result = await startTraining(
      imageIds,
      params || {},
      uploadDir,
      shapeType || 'vase'
    );

    res.json(result);
  } catch (error: any) {
    console.error('Train start error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to start training',
    });
  }
});

router.get('/status/:taskId', async (req: Request, res: Response) => {
  try {
    const { taskId } = req.params;
    const status = await getTrainingStatus(taskId);
    res.json(status);
  } catch (error: any) {
    console.error('Train status error:', error);
    if (error.response?.status === 404) {
      res.status(404).json({
        success: false,
        error: 'Task not found',
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get training status',
      });
    }
  }
});

export default router;
