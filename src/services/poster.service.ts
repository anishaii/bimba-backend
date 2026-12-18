import fs from "fs/promises";
import path from "path";
import { UPLOAD } from "../configs/upload";
import { HttpException } from "../exceptions/http-exception";
import { IMovie } from "../models/movie.model";
import { MovieMongoRepository } from "../repositories/movie.repository";

const movieRepository = new MovieMongoRepository();

const removeFile = async (fileName: string) => {
  try {
    // basename: only ever touches files inside the posters folder
    await fs.unlink(path.join(UPLOAD.postersDir, path.basename(fileName)));
  } catch {
    // already gone: nothing to do
  }
};

export class PosterService {
  // Saves the image under a name the server chooses (never the uploaded file's name) and points the
  // movie's posterUrl at it. If the old poster was one of our own files it is deleted.
  async setPoster(movieId: string, image: Buffer, ext: string): Promise<IMovie> {
    const movie = await movieRepository.getMovieById(movieId);
    if (!movie) throw new HttpException(404, "Movie not found");

    await fs.mkdir(UPLOAD.postersDir, { recursive: true });
    const fileName = `${movieId}-${Date.now()}.${ext}`;
    await fs.writeFile(path.join(UPLOAD.postersDir, fileName), image);

    const updated = await movieRepository.update(movieId, { posterUrl: `${UPLOAD.publicPrefix}/${fileName}` });
    if (!updated) {
      await removeFile(fileName);
      throw new HttpException(404, "Movie not found");
    }

    if (movie.posterUrl?.startsWith(`${UPLOAD.publicPrefix}/`)) await removeFile(movie.posterUrl);
    return updated;
  }
}
