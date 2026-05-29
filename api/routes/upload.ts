import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { saveUploadedFile, createUploadSession } from '../services/fileService.js';

const router = express.Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 50,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPG and PNG are allowed.'));
    }
  },
});

router.post('/session', (req: Request, res: Response) => {
  const uploadId = createUploadSession();
  res.json({
    success: true,
    uploadId,
  });
});

router.post('/:uploadId', upload.array('images', 50), (req: Request, res: Response) => {
  const { uploadId } = req.params;
  const files = req.files as Express.Multer.File[];

  if (!files || files.length === 0) {
    res.status(400).json({
      success: false,
      error: 'No files uploaded',
    });
    return;
  }

  const uploadedIds: string[] = [];
  for (const file of files) {
    const uploaded = saveUploadedFile(file, uploadId);
    uploadedIds.push(uploaded.id);
  }

  res.json({
    success: true,
    imageIds: uploadedIds,
    uploadDir: uploadId,
    count: files.length,
  });
});

router.get('/:uploadId', (req: Request, res: Response) => {
  const { uploadId } = req.params;
  const files = createUploadSession();
  res.json({
    success: true,
    uploadId,
  });
});

export default router;
