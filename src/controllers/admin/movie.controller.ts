import { Request, Response } from "express";
import { MovieService } from "../../services/movie.service";
import { ApiResponseHelper } from "../../utils/api-response.util";

const movieService = new MovieService();

export class AdminMovieController {
  async create(req: Request, res: Response) {
    const movie = await movieService.createMovie(req.body);
    return ApiResponseHelper.success(res, movie, "Movie created successfully", 201);
  }

  async update(req: Request, res: Response) {
    const movie = await movieService.updateMovie(String(req.params.id), req.body);
    return ApiResponseHelper.success(res, movie, "Movie updated successfully");
  }

  async delete(req: Request, res: Response) {
    await movieService.deleteMovie(String(req.params.id));
    return ApiResponseHelper.success(res, null, "Movie deleted successfully");
  }
}
