import { HttpException } from "../exceptions/http-exception";
import { IInteraction } from "../models/interaction.model";
import { IMovie } from "../models/movie.model";
import { InteractionMongoRepository } from "../repositories/interaction.repository";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { MineQueryDTO, UpdateInteractionDTO } from "../dtos/interaction.dto";
import { EMPTY_STATE, UserState } from "../types/interaction.type";
import { PaginationMeta } from "../utils/api-response.util";

const interactionRepository = new InteractionMongoRepository();
const movieRepository = new MovieMongoRepository();

export const toUserState = (interaction: IInteraction | null | undefined): UserState =>
  interaction
    ? {
        inWatchlist: interaction.inWatchlist,
        liked: interaction.liked,
        rating: interaction.rating ?? null,
      }
    : { ...EMPTY_STATE };

export class InteractionService {
  // One endpoint behind every button: bookmark, heart and stars.
  async setState(userId: string, movieId: string, patch: UpdateInteractionDTO): Promise<UserState> {
    const movie = await movieRepository.getMovieById(movieId);
    if (!movie) throw new HttpException(404, "Movie not found");

    const interaction = await interactionRepository.upsert(userId, movieId, patch);
    const state = toUserState(interaction);

    if (!state.inWatchlist && !state.liked && state.rating === null) {
      await interactionRepository.deleteIfEmpty(userId, movieId);
    }
    return state;
  }

  async getState(userId: string, movieId: string): Promise<UserState> {
    const interaction = await interactionRepository.getByUserAndMovie(userId, movieId);
    return toUserState(interaction);
  }

  // The user's watchlist / liked films / rated films, as movie cards with their state.
  async getMine(
    userId: string,
    query: MineQueryDTO,
  ): Promise<{ data: Array<Record<string, unknown>>; meta: PaginationMeta }> {
    const { data, total } = await interactionRepository.getMine(
      userId,
      query.type,
      query.page,
      query.limit,
    );

    const movies = data
      .map((interaction) => {
        // populated field: a movie that was deleted shows up as null and is skipped
        const movie = interaction.movieId as unknown as IMovie | null;
        if (!movie) return null;
        return { ...movie.toJSON(), userState: toUserState(interaction) };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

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
}
