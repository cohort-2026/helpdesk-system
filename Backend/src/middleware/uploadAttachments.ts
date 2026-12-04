import { Request, Response, NextFunction } from "express";
import multer from "multer";

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 5;

// Files are kept in memory (not on disk), then saved to the database.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: MAX_FILES_PER_MESSAGE },
}).array("files", MAX_FILES_PER_MESSAGE);

const UPLOAD_ERRORS: Record<string, { status: number; message: string }> = {
  LIMIT_FILE_SIZE: { status: 413, message: "Too large (max 5 MB)" },
  LIMIT_FILE_COUNT: { status: 400, message: "Too many files (max 5 per message)." },
  LIMIT_UNEXPECTED_FILE: {
    status: 400,
    message: "Upload up to 5 files in a form field named 'files'.",
  },
};

export const uploadAttachments = (req: Request, res: Response, next: NextFunction) => {
  upload(req, res, (error: unknown) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      const known = UPLOAD_ERRORS[error.code] ?? { status: 400, message: "Upload failed." };
      return res.status(known.status).json({ message: known.message });
    }

    return next(error);
  });
};