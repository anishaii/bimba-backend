import { NextFunction, Request, Response } from "express";
import { ZodType } from "zod";
import { HttpException } from "../exceptions/http-exception";

// Validates req.body against a DTO. On success, req.body is replaced with the
// parsed (typed, stripped, defaulted) data. On failure a ZodError is thrown and
// the error middleware turns it into a 400 response.
export const validateBody =
  (schema: ZodType) => (req: Request, _res: Response, next: NextFunction) => {
    req.body = schema.parse(req.body);
    next();
  };

// Validates req.query. In Express 5 req.query is read-only, so the parsed result is
// stored in res.locals.query and controllers read it from there.
export const validateQuery =
  (schema: ZodType) => (req: Request, res: Response, next: NextFunction) => {
    res.locals.query = schema.parse(req.query);
    next();
  };

// Rejects malformed ids with a clean 400 instead of a database cast error.
export const validateObjectId =
  (...paramNames: string[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    for (const name of paramNames) {
      if (!/^[a-f\d]{24}$/i.test(String(req.params[name]))) {
        throw new HttpException(400, `Invalid ${name}`);
      }
    }
    next();
  };
