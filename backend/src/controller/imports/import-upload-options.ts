import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { UPLOAD_TMP_DIR } from '../files/upload-options.js';

export const importUploadOptions = {
  storage: multer.diskStorage({ destination: UPLOAD_TMP_DIR, filename: (_req, _file, cb) => cb(null, randomUUID()) }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 20, fieldSize: 8192, parts: 25 },
};