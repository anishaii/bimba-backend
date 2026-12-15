import { HttpException } from "../exceptions/http-exception";
import { IMovie } from "../models/movie.model";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { InteractionMongoRepository } from "../repositories/interaction.repository";
import { CreateMovieDTO, MovieQueryDTO, UpdateMovieDTO } from "../dtos/movie.dto";
import { UserState } from "../types/interaction.type";
import { toUserState } from "./interaction.service";
import { PaginationMeta } from "../utils/api-response.util";

const movieRepository = new MovieMongoRepository();
const interactionRepository = new InteractionMongoRepository();

type MovieWithState = Record<string, unknown> & { userState?: UserState };

export class MovieService {
  // Movie list with search, filters and pagination. For a logged-in user every card also
  // carries userState (heart / bookmark / rating), fetched with a single extra query.
  async list(
    query: MovieQueryDTO,
    userId?: string,
  ): Promise<{ data: MovieWithState[]; meta: PaginationMeta }> {
    const { data, total } = await movieRepository.search(query);

    let stateByMovie = new Map<string, UserState>();
    if (userId && data.length > 0) {
      const interactions = await interactionRepository.getByUserAndMovies(
        userId,
        data.map((m) => m._id.toString()),
      );
      stateByMovie = new Map(
        interactions.map((i) => [String(i.movieId), toUserState(i)] as [string, UserState]),
      );
    }

    const movies = data.map((movie) => {
      const json: MovieWithState = movie.toJSON();
      if (userId) json.userState = stateByMovie.get(movie._id.toString()) ?? toUserState(null);
      return json;
    });

    return {
      data: movies,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getById(id: string, userId?: string): Promise<MovieWithState> {
    const movie = await movieRepository.getMovieById(id);
    if (!movie) throw new HttpException(404, "Movie not found");

    const json: MovieWithState = movie.toJSON();
    if (userId) {
      const interaction = await interactionRepository.getByUserAndMovie(userId, id);
      json.userState = toUserState(interaction);
    }
    return json;
  }

  async createMovie(data: CreateMovieDTO): Promise<IMovie> {
    await this.assertNoDuplicate(data.title, data.year, data.tmdbId);
    return movieRepository.createMovie(data);
  }

  async updateMovie(id: string, data: UpdateMovieDTO): Promise<IMovie> {
    const current = await movieRepository.getMovieById(id);
    if (!current) throw new HttpException(404, "Movie not found");

    const title = data.title ?? current.title;
    const year = data.year ?? current.year;
    if (title !== current.title || year !== current.year) {
      await this.assertNoDuplicate(title, year, undefined, id);
    }

    const updated = await movieRepository.update(id, data);
    if (!updated) throw new HttpException(404, "Movie not found");
    return updated;
  }

  async deleteMovie(id: string): Promise<void> {
    const deleted = await movieRepository.delete(id);
    if (!deleted) throw new HttpException(404, "Movie not found");
    // remove everyone's bookmarks, hearts and ratings for this film too
    await interactionRepository.deleteByMovieId(id);
  }

  private async assertNoDuplicate(
    title: string,
    year: number,
    tmdbId?: number,
    ignoreId?: string,
  ): Promise<void> {
    const sameTitle = await movieRepository.getMovieByTitleAndYear(title, year);
    if (sameTitle && sameTitle._id.toString() !== ignoreId) {
      throw new HttpException(409, "A movie with this title and year already exists");
    }
    if (tmdbId) {
      const sameTmdb = await movieRepository.getMovieByTmdbId(tmdbId);
      if (sameTmdb && sameTmdb._id.toString() !== ignoreId) {
        throw new HttpException(409, "A movie with this TMDB id already exists");
      }
    }
  }
}
