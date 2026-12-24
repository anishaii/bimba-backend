import { HttpException } from "../exceptions/http-exception";
import { IInteraction } from "../models/interaction.model";
import { IMovie } from "../models/movie.model";
import { InteractionMongoRepository, InteractionPatch } from "../repositories/interaction.repository";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { MineQueryDTO, UpdateInteractionDTO } from "../dtos/interaction.dto";
import { EMPTY_STATE, UserState } from "../types/interaction.type";
import { PaginationMeta } from "../utils/api-response.util";

const interactionRepository = new InteractionMongoRepository();
const movieRepository = new MovieMongoRepository();

// A film counts as watched when it was logged OR rated, so ratings made before logging existed still count.
const isWatched = (interaction: IInteraction | null | undefined): boolean =>
  !!interaction && (interaction.watched === true || (interaction.rating ?? null) !== null);

export const toUserState = (interaction: IInteraction | null | undefined): UserState => {
  if (!interaction) return { ...EMPTY_STATE };
  const watched = isWatched(interaction);
  // an older rating has no watch date, so the day it was last changed stands in for it
  const watchedAt = watched ? (interaction.watchedAt ?? interaction.updatedAt) : null;
  return {
    inWatchlist: interaction.inWatchlist,
    liked: interaction.liked,
    rating: interaction.rating ?? null,
    watched,
    watchedAt: watchedAt ? new Date(watchedAt).toISOString() : null,
  };
};

export class InteractionService {
  // One endpoint behind every button: bookmark, heart and stars.
  async setState(userId: string, movieId: string, patch: UpdateInteractionDTO): Promise<UserState> {
    const movie = await movieRepository.getMovieById(movieId);
    if (!movie) throw new HttpException(404, "Movie not found");

    const existing = await interactionRepository.getByUserAndMovie(userId, movieId);
    const { watchedAt: watchedOn, ...rest } = patch;
    const data: InteractionPatch = { ...rest };

    if (patch.watched === false) {
      data.watchedAt = null; // removed from the log
    } else if (patch.watched === true || (typeof patch.rating === "number" && patch.watched === undefined)) {
      // logging a film, or rating it (which logs it too)
      data.watched = true;
      if (watchedOn) data.watchedAt = new Date(`${watchedOn}T12:00:00.000Z`);
      else if (!existing?.watchedAt) data.watchedAt = new Date();
      // a film you have watched leaves your watchlist, unless this request says otherwise
      if (!isWatched(existing) && patch.inWatchlist === undefined) data.inWatchlist = false;
    }

    const interaction = await interactionRepository.upsert(userId, movieId, data);
    const state = toUserState(interaction);

    if (!state.inWatchlist && !state.liked && !state.watched) {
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
