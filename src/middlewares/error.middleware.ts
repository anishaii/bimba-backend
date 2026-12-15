import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { HttpException } from "../exceptions/http-exception";
import { ApiResponseHelper } from "../utils/api-response.util";
import { formatZodError } from "../utils/zod-error.util";

export const notFoundMiddleware = (_req: Request, res: Response) => {
  return ApiResponseHelper.error(res, "API not found", 404);
};

// Express 5 forwards errors thrown in async handlers here automatically,
// so controllers stay free of repeated try/catch blocks.
export const errorMiddleware = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (err instanceof HttpException) {
    return ApiResponseHelper.error(res, err.message, err.status);
  }
  if (err instanceof z.ZodError) {
    return ApiResponseHelper.error(res, formatZodError(err), 400);
  }

  const known = err as { type?: string; code?: number; keyPattern?: object };

  // malformed JSON body, e.g. { "rating": }
  if (known?.type === "entity.parse.failed") {
    return ApiResponseHelper.error(res, "Invalid JSON in request body", 400);
  }
  if (known?.type === "entity.too.large") {
    return ApiResponseHelper.error(res, "Request body is too large", 413);
  }

  // MongoDB unique-index violation (e.g. two people registering the same username at once)
  if (known?.code === 11000) {
    const field = Object.keys(known.keyPattern ?? {})[0] ?? "value";
    return ApiResponseHelper.error(
      res,
      `${field.charAt(0).toUpperCase()}${field.slice(1)} already exists`,
      409,
    );
  }

  console.error("Unhandled error:", err);
  return ApiResponseHelper.error(res, "Internal Server Error", 500);
};
