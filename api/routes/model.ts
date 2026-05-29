import express, { type Request, type Response } from 'express';
import { listModels, downloadModel } from '../services/pythonClient.js';

const router = express.Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const result = await listModels();
    res.json(result);
  } catch (error: any) {
    console.error('List models error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to list models',
      models: [],
    });
  }
});

router.get('/:modelId/download', async (req: Request, res: Response) => {
  try {
    const { modelId } = req.params;
    const data = await downloadModel(modelId);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${modelId}.npz"`);
    res.send(data);
  } catch (error: any) {
    console.error('Download model error:', error);
    if (error.response?.status === 404) {
      res.status(404).json({
        success: false,
        error: 'Model not found',
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to download model',
      });
    }
  }
});

export default router;
