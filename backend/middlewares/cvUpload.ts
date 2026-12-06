import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { formatByteLimit, uploadLimits } from "../config/uploadLimits";
import { CustomError, HttpStatusCode } from "../utils/error-handler";

class TotalUploadTooLarge extends Error {
  readonly code = "LIMIT_UPLOAD_BYTES";
}

type CountedRequest = Request & { uploadBytes?: number };

// memoryStorage holds every file until the handler returns. Count bytes as they
// arrive and stop the stream before the request can grow past maxBufferedBytes.
function byteLimitedMemoryStorage(maxBytes: number): multer.StorageEngine {
  return {
    _handleFile(req, file, cb) {
      const chunks: Buffer[] = [];
      let fileBytes = 0;
      let failed = false;
      const fail = (error: Error) => {
        if (failed) return;
        failed = true;
        cb(error);
      };
      file.stream.on("data", (chunk: Buffer | string) => {
        if (failed) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        fileBytes += buf.length;
        const used = (req as CountedRequest).uploadBytes ?? 0;
        if (used + fileBytes > maxBytes) {
          file.stream.pause();
          file.stream.destroy();
          fail(new TotalUploadTooLarge());
          return;
        }
        chunks.push(buf);
      });
      file.stream.on("error", (error) => fail(error));
      file.stream.on("end", () => {
        if (failed) return;
        const buffer = Buffer.concat(chunks);
        const state = req as CountedRequest;
        state.uploadBytes = (state.uploadBytes ?? 0) + buffer.length;
        cb(null, { buffer, size: buffer.length });
      });
    },
    _removeFile(_req, _file, cb) {
      cb(null);
    },
  };
}

const upload = multer({
  storage: byteLimitedMemoryStorage(uploadLimits.maxBufferedBytes),
  limits: {
    fileSize: uploadLimits.maxZipBytes,
    files: uploadLimits.maxFilesPerBatch,
  },
});

export function uploadCvs(req: Request, res: Response, next: NextFunction): void {
  upload.array("files", uploadLimits.maxFilesPerBatch)(req, res, (error: unknown) => {
    if (error instanceof TotalUploadTooLarge) {
      next(new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        `This upload is larger than ${formatByteLimit(uploadLimits.maxBufferedBytes)}.`,
        true,
      ));
      return;
    }
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      next(new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        `Each file must be ${formatByteLimit(uploadLimits.maxZipBytes)} or smaller. A single CV must be ${formatByteLimit(uploadLimits.maxResumeBytes)} or smaller.`,
        true,
      ));
      return;
    }
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_COUNT") {
      next(new CustomError(
        "BAD REQUEST",
        HttpStatusCode.BAD_REQUEST,
        `A screening can include at most ${uploadLimits.maxFilesPerBatch} files.`,
        true,
      ));
      return;
    }
    next(error);
  });
}
