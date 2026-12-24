import { MovieModel, IMovie } from "../models/movie.model";
import { MovieQueryDTO } from "../dtos/movie.dto";
import { escapeRegex } from "../utils/regex.util";

export interface IMovieRepository {
  getMovieById(id: string): Promise<IMovie | null>;
  getMoviesByIds(ids: string[]): Promise<IMovie[]>;
  getMovieByTitleAndYear(title: string, year: number): Promise<IMovie | null>;
  getMovieByTmdbId(tmdbId: number): Promise<IMovie | null>;
  getAll(): Promise<IMovie[]>;
  search(query: MovieQueryDTO): Promise<{ data: IMovie[]; total: number }>;
  createMovie(movie: Partial<IMovie>): Promise<IMovie>;
  update(id: string, movie: Partial<IMovie>): Promise<IMovie | null>;
  delete(id: string): Promise<boolean>;
  setFeaturedByTmdbIds(tmdbIds: number[]): Promise<IMovie[]>;
}

export class MovieMongoRepository implements IMovieRepository {
  async getMovieById(id: string): Promise<IMovie | null> {
    return MovieModel.findById(id);
  }

  // order is not guaranteed, the caller puts them back in the order it needs
  async getMoviesByIds(ids: string[]): Promise<IMovie[]> {
    return MovieModel.find({ _id: { $in: ids } });
  }

  async getMovieByTitleAndYear(
    title: string,
    year: number,
  ): Promise<IMovie | null> {
    return MovieModel.findOne({ title, year });
  }

  async getMovieByTmdbId(tmdbId: number): Promise<IMovie | null> {
    return MovieModel.findOne({ tmdbId });
  }

  // whole catalogue, used by the recommendation engine
  async getAll(): Promise<IMovie[]> {
    return MovieModel.find();
  }

  async search(
    query: MovieQueryDTO,
  ): Promise<{ data: IMovie[]; total: number }> {
    const filter: Record<string, unknown> = {};

    if (query.search) {
      const pattern = escapeRegex(query.search);
      // matches both the Roman title and the Devanagari title
      filter.$or = [
        { title: { $regex: pattern, $options: "i" } },
        { titleNepali: { $regex: pattern, $options: "i" } },
      ];
    }
    if (query.genre) filter.genres = query.genre; // array contains
    if (query.year) filter.year = query.year;
    if (query.language) filter.language = query.language;
    if (query.featured) filter.featured = true;

    const sort: Record<string, 1 | -1> =
      query.sort === "title"
        ? { title: 1 }
        : query.sort === "oldest"
          ? { year: 1, title: 1 }
          : { year: -1, title: 1 };

    const total = await MovieModel.countDocuments(filter);
    const data = await MovieModel.find(filter)
      .sort(sort)
      .skip((query.page - 1) * query.limit)
      .limit(query.limit);

    return { data, total };
  }

  async createMovie(movie: Partial<IMovie>): Promise<IMovie> {
    return MovieModel.create(movie);
  }

  async update(id: string, movie: Partial<IMovie>): Promise<IMovie | null> {
    return MovieModel.findByIdAndUpdate(id, movie, {
      returnDocument: "after",
      runValidators: true,
    });
  }

  // Exactly these films become featured, every other film stops being featured.
  async setFeaturedByTmdbIds(tmdbIds: number[]): Promise<IMovie[]> {
    await MovieModel.updateMany({ featured: true }, { featured: false });
    await MovieModel.updateMany({ tmdbId: { $in: tmdbIds } }, { featured: true });
    return MovieModel.find({ featured: true }).sort({ year: 1, title: 1 });
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await MovieModel.findByIdAndDelete(id);
    return !!deleted;
  }
}
