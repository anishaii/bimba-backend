import { HttpException } from "../exceptions/http-exception";
import { IMovie } from "../models/movie.model";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { InteractionMongoRepository } from "../repositories/interaction.repository";
import { UserState } from "../types/interaction.type";
import { RECOMMENDATION } from "../configs/recommendation";
import { toUserState } from "./interaction.service";
import {
  BlockScores,
  FeatureBlocks,
  blendedSimilarity,
  buildFeatureIndex,
  normaliseName,
  sharedNames,
  splitDirectors,
} from "../utils/similarity.util";

const movieRepository = new MovieMongoRepository();
const interactionRepository = new InteractionMongoRepository();

interface FilmIndex {
  builtAt: number;
  movies: Map<string, IMovie>;
  features: Map<string, FeatureBlocks>;
}

// The index is built from the whole catalogue (a few hundred films, so it takes milliseconds) and kept
// in memory. It is rebuilt when it is older than RECOMMENDATION.indexTtlMs.
let cache: FilmIndex | null = null;
let building: Promise<FilmIndex> | null = null;

const buildIndex = async (): Promise<FilmIndex> => {
  const all = await movieRepository.getAll();
  const features = buildFeatureIndex(
    all.map((movie) => ({
      id: movie._id.toString(),
      title: movie.title,
      genres: movie.genres,
      director: movie.director,
      cast: movie.cast,
      tags: movie.tags,
      synopsis: movie.synopsis,
    })),
  );
  return {
    builtAt: Date.now(),
    movies: new Map(all.map((movie) => [movie._id.toString(), movie] as [string, IMovie])),
    features,
  };
};

const getIndex = async (forceRebuild = false): Promise<FilmIndex> => {
  const fresh = cache && Date.now() - cache.builtAt < RECOMMENDATION.indexTtlMs;
  if (cache && fresh && !forceRebuild) return cache;
  // one rebuild at a time, even if many requests arrive together
  building ??= buildIndex().finally(() => {
    building = null;
  });
  cache = await building;
  return cache;
};

type SimilarMovie = Record<string, unknown> & {
  similarity: {
    score: number;
    sharedGenres: string[];
    sharedDirectors: string[];
    sharedCast: string[];
    sharedTags: string[];
    blocks: BlockScores;
  };
  userState?: UserState;
};

const round = (value: number) => Math.round(value * 1000) / 1000;

export class RecommendationService {
  // The films closest to one film, best first. Every result says WHY it matched, so the frontend can
  // show "Same director" or "Shared genres: Drama, Family".
  async getSimilar(movieId: string, limit: number, userId?: string): Promise<SimilarMovie[]> {
    let index = await getIndex();
    // a film created a moment ago may not be in the cached index yet
    if (!index.movies.has(movieId)) index = await getIndex(true);

    const source = index.movies.get(movieId);
    const sourceFeatures = index.features.get(movieId);
    if (!source || !sourceFeatures) throw new HttpException(404, "Movie not found");

    const scored: { id: string; score: number; blocks: BlockScores }[] = [];
    for (const [id, features] of index.features) {
      if (id === movieId) continue;
      const { score, blocks } = blendedSimilarity(sourceFeatures, features);
      if (score > 0) scored.push({ id, score, blocks });
    }
    // best score first; equal scores are ordered by title so the result is always the same
    scored.sort(
      (a, b) =>
        b.score - a.score || index.movies.get(a.id)!.title.localeCompare(index.movies.get(b.id)!.title),
    );
    const top = scored.slice(0, limit);

    let stateByMovie = new Map<string, UserState>();
    if (userId && top.length > 0) {
      const interactions = await interactionRepository.getByUserAndMovies(
        userId,
        top.map((item) => item.id),
      );
      stateByMovie = new Map(
        interactions.map((i) => [String(i.movieId), toUserState(i)] as [string, UserState]),
      );
    }

    const sourceDirectors = new Set(splitDirectors(source.director));
    return top.map(({ id, score, blocks }) => {
      const movie = index.movies.get(id)!;
      const json = movie.toJSON() as unknown as SimilarMovie;
      json.similarity = {
        score: round(score),
        sharedGenres: movie.genres.filter((genre) => source.genres.includes(genre)),
        sharedDirectors: movie.director
          .split(/,|&|\band\b/i)
          .map((name) => name.trim())
          .filter((name) => sourceDirectors.has(normaliseName(name))),
        sharedCast: sharedNames(source.cast, movie.cast),
        sharedTags: sharedNames(source.tags, movie.tags),
        blocks: Object.fromEntries(Object.entries(blocks).map(([key, value]) => [key, round(value)])),
      };
      if (userId) json.userState = stateByMovie.get(id) ?? toUserState(null);
      return json;
    });
  }
}
