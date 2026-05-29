import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const UPLOAD_DIR = path.join(PROJECT_ROOT, 'data', 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export interface UploadedFile {
  id: string;
  filename: string;
  originalName: string;
  path: string;
  size: number;
  mimetype: string;
  width?: number;
  height?: number;
}

const uploadedFiles = new Map<string, UploadedFile>();

export function saveUploadedFile(
  file: Express.Multer.File,
  uploadId: string
): UploadedFile {
  const fileId = `${uploadId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const ext = path.extname(file.originalname);
  const filename = `${fileId}${ext}`;
  const filePath = path.join(UPLOAD_DIR, filename);

  fs.writeFileSync(filePath, file.buffer);

  const uploadedFile: UploadedFile = {
    id: fileId,
    filename,
    originalName: file.originalname,
    path: filePath,
    size: file.size,
    mimetype: file.mimetype,
  };

  uploadedFiles.set(fileId, uploadedFile);
  return uploadedFile;
}

export function getUploadedFile(fileId: string): UploadedFile | undefined {
  return uploadedFiles.get(fileId);
}

export function createUploadSession(): string {
  const uploadId = `upload_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const sessionDir = path.join(UPLOAD_DIR, uploadId);
  fs.mkdirSync(sessionDir, { recursive: true });
  return uploadId;
}

export function getUploadDir(uploadId: string): string {
  return path.join(UPLOAD_DIR, uploadId);
}

export function listFilesInSession(uploadId: string): string[] {
  const sessionDir = getUploadDir(uploadId);
  if (!fs.existsSync(sessionDir)) return [];
  return fs.readdirSync(sessionDir);
}
