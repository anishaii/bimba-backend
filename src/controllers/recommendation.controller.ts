import { Request, Response } from "express";
import { RecommendationService } from "../services/recommendation.service";
import { ApiResponseHelper } from "../utils/api-response.util";
import { SimilarQueryDTO } from "../dtos/recommendation.dto";

const recommendationService = new RecommendationService();

export class RecommendationController {
  // films similar to one film; logged-in users also get userState on each card
  async similar(req: Request, res: Response) {
    const { limit } = res.locals.query as SimilarQueryDTO;
    const data = await recommendationService.getSimilar(
      String(req.params.movieId),
      limit,
      req.user?._id.toString(),
    );
    return ApiResponseHelper.success(res, data, "Similar movies fetched successfully");
  }
}
