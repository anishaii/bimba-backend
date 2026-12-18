import { Request, Response } from "express";
import { MovieService } from "../../services/movie.service";
import { PosterService } from "../../services/poster.service";
import { ApiResponseHelper } from "../../utils/api-response.util";
import { ImageType } from "../../utils/image.util";

const movieService = new MovieService();
const posterService = new PosterService();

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

  // poster image for a film that TMDB has no poster for (checked by uploadPoster before this runs)
  async uploadPoster(req: Request, res: Response) {
    const { ext } = res.locals.posterType as ImageType;
    const movie = await posterService.setPoster(String(req.params.id), req.file!.buffer, ext);
    return ApiResponseHelper.success(res, movie, "Poster uploaded successfully");
  }
}
