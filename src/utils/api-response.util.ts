import { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  status: number;
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

// One response shape for the whole API, so the frontend only handles one format.
export class ApiResponseHelper {
  static success<T>(
    res: Response,
    data: T,
    message = "Success",
    status = 200,
    meta?: PaginationMeta,
  ): Response {
    const body: ApiResponse<T> = { status, success: true, message, data, meta };
    return res.status(status).json(body);
  }

  static error(res: Response, message = "Error", status = 500): Response {
    const body: ApiResponse<null> = { status, success: false, message, data: null };
    return res.status(status).json(body);
  }
}
