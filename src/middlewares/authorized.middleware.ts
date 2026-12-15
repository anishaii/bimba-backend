import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../configs/env";
import { HttpException } from "../exceptions/http-exception";
import { IUser } from "../models/user.model";
import { UserMongoRepository } from "../repositories/user.repository";

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

const userRepository = new UserMongoRepository();

// Requires a valid "Authorization: Bearer <token>" header and attaches the user to req.user.
export const authorizedMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    throw new HttpException(401, "Unauthorized: token missing");
  }

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(header.split(" ")[1], env.JWT_SECRET) as jwt.JwtPayload;
  } catch {
    throw new HttpException(401, "Unauthorized: token invalid or expired");
  }

  const user = payload.id ? await userRepository.getUserById(payload.id) : null;
  if (!user) throw new HttpException(401, "Unauthorized: user not found");

  req.user = user;
  next();
};

// Use after authorizedMiddleware on admin-only routes.
export const adminMiddleware = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) throw new HttpException(401, "Unauthorized");
  if (req.user.role !== "admin") throw new HttpException(403, "Forbidden: admin only");
  next();
};

// For public routes that can show extra info to logged-in users (e.g. heart/bookmark state on
// movie cards). Never blocks the request: a missing or invalid token simply means "guest".
export const optionalAuthMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith("Bearer ")) {
      const payload = jwt.verify(header.split(" ")[1], env.JWT_SECRET) as jwt.JwtPayload;
      const user = payload.id ? await userRepository.getUserById(payload.id) : null;
      if (user) req.user = user;
    }
  } catch {
    // treat as guest
  }
  next();
};
