import multer from 'multer';
import { AppError } from './errorHandler.js';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '../validators/reportValidators.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError(
          'Unsupported image format. Please upload a JPEG, PNG, or WebP image.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

/**
 * Wraps multer single-file upload so file size/type errors produce clean JSON AppErrors.
 */
export function uploadSingleItemImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('Image size exceeds the 5 MB limit.', 400, 'FILE_TOO_LARGE'));
    }
    return next(err instanceof AppError ? err : new AppError(err.message, 400, 'UPLOAD_ERROR'));
  });
}
