import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { UPLOAD } from "../configs/upload";
import { HttpException } from "../exceptions/http-exception";
import { detectImageType } from "../utils/image.util";

interface ImageUploadOptions {
  field: string; // name of the form-data field that holds the image
  label: string; // used in error messages, e.g. "Poster"
  maxBytes: number;
  localsKey: string; // the detected image type is stored in res.locals[localsKey]
}

// The image is first held in memory (never written to disk), so a file that fails the checks below
// leaves nothing behind. The size limit keeps memory use small.
// After the middleware runs: req.file.buffer is a checked image and res.locals[localsKey] says which kind.
const imageUpload = ({ field, label, maxBytes, localsKey }: ImageUploadOptions) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
  });

  return (req: Request, res: Response, next: NextFunction) => {
    upload.single(field)(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(new HttpException(400, `${label} must be ${maxBytes / 1024 / 1024} MB or smaller`));
        }
        return next(new HttpException(400, `Send one image in a form-data field named "${field}"`));
      }
      if (err) return next(err);

      if (!req.file) {
        return next(new HttpException(400, `Send the image in a form-data field named "${field}"`));
      }
      const type = detectImageType(req.file.buffer);
      if (!type) return next(new HttpException(400, `${label} must be a JPEG, PNG or WebP image`));

      res.locals[localsKey] = type;
      next();
    });
  };
};

// Film poster: multipart/form-data with the image in a field named "poster".
export const uploadPoster = imageUpload({
  field: "poster",
  label: "Poster",
  maxBytes: UPLOAD.maxPosterBytes,
  localsKey: "posterType",
});

// Profile picture: multipart/form-data with the image in a field named "avatar".
export const uploadAvatar = imageUpload({
  field: "avatar",
  label: "Profile picture",
  maxBytes: UPLOAD.maxAvatarBytes,
  localsKey: "avatarType",
});
