import { InteractionModel, IInteraction } from "../models/interaction.model";
import { UpdateInteractionDTO } from "../dtos/interaction.dto";

export type MineType = "watchlist" | "liked" | "rated";

export interface IInteractionRepository {
  getByUserAndMovie(
    userId: string,
    movieId: string,
  ): Promise<IInteraction | null>;
  getByUserAndMovies(
    userId: string,
    movieIds: string[],
  ): Promise<IInteraction[]>;
  getAllByUser(userId: string): Promise<IInteraction[]>;
  upsert(
    userId: string,
    movieId: string,
    patch: UpdateInteractionDTO,
  ): Promise<IInteraction>;
  deleteIfEmpty(userId: string, movieId: string): Promise<void>;
  deleteByMovieId(movieId: string): Promise<void>;
  getMine(
    userId: string,
    type: MineType,
    page: number,
    limit: number,
  ): Promise<{ data: IInteraction[]; total: number }>;
}

export class InteractionMongoRepository implements IInteractionRepository {
  async getByUserAndMovie(
    userId: string,
    movieId: string,
  ): Promise<IInteraction | null> {
    return InteractionModel.findOne({ userId, movieId });
  }

  // one query for a whole page of movie cards
  async getByUserAndMovies(
    userId: string,
    movieIds: string[],
  ): Promise<IInteraction[]> {
    return InteractionModel.find({ userId, movieId: { $in: movieIds } });
  }

  // everything a user has done, used by the recommendation engine
  async getAllByUser(userId: string): Promise<IInteraction[]> {
    return InteractionModel.find({ userId });
  }

  // creates the record the first time, updates only the sent fields afterwards
  async upsert(
    userId: string,
    movieId: string,
    patch: UpdateInteractionDTO,
  ): Promise<IInteraction> {
    const result = await InteractionModel.findOneAndUpdate(
      { userId, movieId },
      { $set: patch },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    );
    return result as IInteraction;
  }

  // when nothing is set any more (no bookmark, no heart, no rating) the record is removed
  async deleteIfEmpty(userId: string, movieId: string): Promise<void> {
    await InteractionModel.deleteOne({
      userId,
      movieId,
      inWatchlist: false,
      liked: false,
      rating: null,
    });
  }

  async deleteByMovieId(movieId: string): Promise<void> {
    await InteractionModel.deleteMany({ movieId });
  }

  async getMine(
    userId: string,
    type: MineType,
    page: number,
    limit: number,
  ): Promise<{ data: IInteraction[]; total: number }> {
    const filter: Record<string, unknown> = { userId };
    if (type === "watchlist") filter.inWatchlist = true;
    if (type === "liked") filter.liked = true;
    if (type === "rated") filter.rating = { $ne: null };

    const total = await InteractionModel.countDocuments(filter);
    const data = await InteractionModel.find(filter)
      .populate("movieId")
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    return { data, total };
  }
}
