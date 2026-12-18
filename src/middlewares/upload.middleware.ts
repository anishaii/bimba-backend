import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { UPLOAD } from "../configs/upload";
import { HttpException } from "../exceptions/http-exception";
import { detectImageType } from "../utils/image.util";

// The image is first held in memory (never written to disk), so a file that fails the checks below
// leaves nothing behind. The 2 MB limit keeps memory use small.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD.maxPosterBytes, files: 1 },
});

// Expects a multipart/form-data request with the image in a field named "poster".
// After this runs: req.file.buffer is a checked image and res.locals.posterType says which kind.
export const uploadPoster = (req: Request, res: Response, next: NextFunction) => {
  upload.single("poster")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new HttpException(400, `Poster must be ${UPLOAD.maxPosterBytes / 1024 / 1024} MB or smaller`));
      }
      return next(new HttpException(400, 'Send one image in a form-data field named "poster"'));
    }
    if (err) return next(err);

    if (!req.file) {
      return next(new HttpException(400, 'Send the image in a form-data field named "poster"'));
    }
    const type = detectImageType(req.file.buffer);
    if (!type) return next(new HttpException(400, "Poster must be a JPEG, PNG or WebP image"));

    res.locals.posterType = type;
    next();
  });
};
