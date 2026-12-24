import mongoose from "mongoose";
import { InteractionModel, IInteraction } from "../models/interaction.model";
import { InteractionType } from "../types/interaction.type";

export type MineType = "watchlist" | "liked" | "rated" | "watched";

// What the service hands to the database (watchedAt is already a Date here, the DTO has it as text).
export type InteractionPatch = Partial<
  Pick<InteractionType, "inWatchlist" | "liked" | "rating" | "watched" | "watchedAt">
>;

// What the admin user list shows for each user.
export interface UserActivity {
  films: number; // every film the user has touched in any way
  watched: number;
  rated: number;
  liked: number;
  watchlist: number;
  lastActive: Date | null;
}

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
    patch: InteractionPatch,
  ): Promise<IInteraction>;
  deleteIfEmpty(userId: string, movieId: string): Promise<void>;
  deleteByMovieId(movieId: string): Promise<void>;
  deleteByUserId(userId: string): Promise<void>;
  getActivityByUsers(userIds: string[]): Promise<Map<string, UserActivity>>;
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
    patch: InteractionPatch,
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
      // $ne (not "false") so records saved before this field existed still match
      watched: { $ne: true },
    });
  }

  async deleteByMovieId(movieId: string): Promise<void> {
    await InteractionModel.deleteMany({ movieId });
  }

  // used when an admin deletes a user account
  async deleteByUserId(userId: string): Promise<void> {
    await InteractionModel.deleteMany({ userId });
  }

  // films watched / rated / liked / saved and the last change, for several users in one query
  async getActivityByUsers(userIds: string[]): Promise<Map<string, UserActivity>> {
    const rows = await InteractionModel.aggregate<{
      _id: mongoose.Types.ObjectId;
      films: number;
      watched: number;
      rated: number;
      liked: number;
      watchlist: number;
      lastActive: Date;
    }>([
      { $match: { userId: { $in: userIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
      {
        $group: {
          _id: "$userId",
          films: { $sum: 1 },
          // a rating counts as watched (same rule as the Library page)
          watched: { $sum: { $cond: [{ $or: [{ $eq: ["$watched", true] }, { $gt: ["$rating", null] }] }, 1, 0] } },
          rated: { $sum: { $cond: [{ $gt: ["$rating", null] }, 1, 0] } },
          liked: { $sum: { $cond: [{ $eq: ["$liked", true] }, 1, 0] } },
          watchlist: { $sum: { $cond: [{ $eq: ["$inWatchlist", true] }, 1, 0] } },
          lastActive: { $max: "$updatedAt" },
        },
      },
    ]);
    return new Map(
      rows.map((row) => [
        row._id.toString(),
        { films: row.films, watched: row.watched, rated: row.rated, liked: row.liked, watchlist: row.watchlist, lastActive: row.lastActive },
      ]),
    );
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
    // logged films, and rated films (rating a film counts as watching it)
    if (type === "watched") filter.$or = [{ watched: true }, { rating: { $ne: null } }];

    // the watched list is newest watch date first; records without a date (older ratings) come last
    const sort: Record<string, 1 | -1> =
      type === "watched" ? { watchedAt: -1, updatedAt: -1 } : { updatedAt: -1 };

    const total = await InteractionModel.countDocuments(filter);
    const data = await InteractionModel.find(filter)
      .populate("movieId")
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit);

    return { data, total };
  }
}
