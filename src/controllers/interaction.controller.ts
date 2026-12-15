import { Request, Response } from "express";
import { InteractionService } from "../services/interaction.service";
import { ApiResponseHelper } from "../utils/api-response.util";
import { MineQueryDTO } from "../dtos/interaction.dto";

const interactionService = new InteractionService();

export class InteractionController {
  // bookmark / heart / rating, from a movie card or the detail popup
  async setState(req: Request, res: Response) {
    const state = await interactionService.setState(
      req.user!._id.toString(),
      String(req.params.movieId),
      req.body,
    );
    return ApiResponseHelper.success(res, state, "Saved");
  }

  async getState(req: Request, res: Response) {
    const state = await interactionService.getState(
      req.user!._id.toString(),
      String(req.params.movieId),
    );
    return ApiResponseHelper.success(res, state, "State fetched successfully");
  }

  async mine(req: Request, res: Response) {
    const query = res.locals.query as MineQueryDTO;
    const { data, meta } = await interactionService.getMine(req.user!._id.toString(), query);
    return ApiResponseHelper.success(res, data, "Fetched successfully", 200, meta);
  }
}
