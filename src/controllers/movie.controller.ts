import { Request, Response } from "express";
import { MovieService } from "../services/movie.service";
import { ApiResponseHelper } from "../utils/api-response.util";
import { MovieQueryDTO } from "../dtos/movie.dto";
import { GENRES } from "../configs/genres";

const movieService = new MovieService();

export class MovieController {
  // public list; logged-in users also get userState on each card
  async list(req: Request, res: Response) {
    const query = res.locals.query as MovieQueryDTO;
    const { data, meta } = await movieService.list(query, req.user?._id.toString());
    return ApiResponseHelper.success(res, data, "Movies fetched successfully", 200, meta);
  }

  async getById(req: Request, res: Response) {
    const movie = await movieService.getById(String(req.params.id), req.user?._id.toString());
    return ApiResponseHelper.success(res, movie, "Movie fetched successfully");
  }

  // genre tiles for the onboarding page and the filter bar
  async genres(_req: Request, res: Response) {
    return ApiResponseHelper.success(res, GENRES, "Genres fetched successfully");
  }
}
