import { Request, Response } from "express";
import { AdminStatsService } from "../../services/admin-stats.service";
import { ApiResponseHelper } from "../../utils/api-response.util";

const adminStatsService = new AdminStatsService();

export class AdminStatsController {
  async get(_req: Request, res: Response) {
    const stats = await adminStatsService.getStats();
    return ApiResponseHelper.success(res, stats, "Stats retrieved successfully");
  }
}
