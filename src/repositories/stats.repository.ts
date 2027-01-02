import mongoose from "mongoose";
import { InteractionModel } from "../models/interaction.model";
import { MovieModel } from "../models/movie.model";
import { UserModel } from "../models/user.model";
import { STATS_TIMEZONE } from "../configs/stats";

export interface FilmCount {
  movieId: string;
  count: number;
}
export interface LabelCount {
  label: string;
  count: number;
}

// Read-only counting for the admin Overview page. Only numbers leave this layer, never names or emails of users.
// Admin accounts are left out everywhere, so the numbers describe the testers only.
export interface IStatsRepository {
  getTesterIds(): Promise<mongoose.Types.ObjectId[]>;
  countFilms(): Promise<number>;
  countByLanguage(): Promise<LabelCount[]>;
  countByGenre(): Promise<LabelCount[]>;
  getSignupsByDay(since: Date): Promise<{ date: string; count: number }[]>;
  getRatingCountsPerFilm(testerIds: mongoose.Types.ObjectId[]): Promise<FilmCount[]>;
  getSavedCountsPerFilm(testerIds: mongoose.Types.ObjectId[], limit: number): Promise<FilmCount[]>;
  getFilmTitles(ids: string[]): Promise<Map<string, { title: string; year: number }>>;
  countTestersWhoActed(testerIds: mongoose.Types.ObjectId[]): Promise<number>;
}

export class StatsMongoRepository implements IStatsRepository {
  async getTesterIds(): Promise<mongoose.Types.ObjectId[]> {
    return UserModel.find({ role: "user" }).distinct("_id");
  }

  async countFilms(): Promise<number> {
    return MovieModel.countDocuments();
  }

  async countByLanguage(): Promise<LabelCount[]> {
    const rows = await MovieModel.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$language", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    return rows.map((row) => ({ label: row._id, count: row.count }));
  }

  // a film with two genres counts once in each
  async countByGenre(): Promise<LabelCount[]> {
    const rows = await MovieModel.aggregate<{ _id: string; count: number }>([
      { $unwind: "$genres" },
      { $group: { _id: "$genres", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    return rows.map((row) => ({ label: row._id, count: row.count }));
  }

  async getSignupsByDay(since: Date): Promise<{ date: string; count: number }[]> {
    const rows = await UserModel.aggregate<{ _id: string; count: number }>([
      { $match: { role: "user", createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: STATS_TIMEZONE } }, count: { $sum: 1 } } },
    ]);
    return rows.map((row) => ({ date: row._id, count: row.count }));
  }

  async getRatingCountsPerFilm(testerIds: mongoose.Types.ObjectId[]): Promise<FilmCount[]> {
    const rows = await InteractionModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { userId: { $in: testerIds }, rating: { $ne: null } } },
      { $group: { _id: "$movieId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    return rows.map((row) => ({ movieId: row._id.toString(), count: row.count }));
  }

  async getSavedCountsPerFilm(testerIds: mongoose.Types.ObjectId[], limit: number): Promise<FilmCount[]> {
    const rows = await InteractionModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { userId: { $in: testerIds }, inWatchlist: true } },
      { $group: { _id: "$movieId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);
    return rows.map((row) => ({ movieId: row._id.toString(), count: row.count }));
  }

  async getFilmTitles(ids: string[]): Promise<Map<string, { title: string; year: number }>> {
    const films = await MovieModel.find({ _id: { $in: ids } }).select("title year");
    return new Map(films.map((film) => [film._id.toString(), { title: film.title, year: film.year }]));
  }

  // testers who rated, liked, saved or logged at least one film
  async countTestersWhoActed(testerIds: mongoose.Types.ObjectId[]): Promise<number> {
    const rows = await InteractionModel.aggregate<{ n: number }>([
      { $match: { userId: { $in: testerIds } } },
      { $group: { _id: "$userId" } },
      { $count: "n" },
    ]);
    return rows[0]?.n ?? 0;
  }
}
