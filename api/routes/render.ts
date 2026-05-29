import express, { type Request, type Response } from 'express';
import { renderImage, preloadModel } from '../services/pythonClient.js';

const router = express.Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const result = await renderImage(req.body);
    res.json(result);
  } catch (error: any) {
    console.error('Render error:', error);
    if (error.response?.status === 404) {
      res.status(404).json({
        success: false,
        error: 'Model not found',
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to render image',
      });
    }
  }
});

router.get('/preload/:modelId', async (req: Request, res: Response) => {
  try {
    const { modelId } = req.params;
    const success = await preloadModel(modelId);
    res.json({ success });
  } catch (error: any) {
    console.error('Preload error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to preload model',
    });
  }
});

export default router;
