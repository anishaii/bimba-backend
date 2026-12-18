import { HttpException } from "../exceptions/http-exception";
import { IMovie } from "../models/movie.model";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { InteractionMongoRepository } from "../repositories/interaction.repository";
import { UserState } from "../types/interaction.type";
import { RECOMMENDATION } from "../configs/recommendation";
import { toUserState } from "./interaction.service";
import { buildProfile, interactionWeight } from "../utils/profile.util";
import { discoveryMix, stableHash } from "../utils/discovery.util";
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

type ForMeMovie = Record<string, unknown> & {
  recommendation: {
    // null for the discovery mix, which is not scored
    score: number | null;
    basedOn: "activity" | "genres" | "discovery";
    reason: string;
    becauseOf?: { movieId: string; title: string };
    blocks?: BlockScores;
  };
  userState: UserState;
};

// a film the user rated, liked or saved, with how much it counts
interface Evidence {
  id: string;
  movie: IMovie;
  blocks: FeatureBlocks;
  state: UserState;
  weight: number;
}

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
  // "Recommended for you". The user's ratings, hearts and watchlist (plus the genres picked at onboarding)
  // become a taste profile; every film they have not touched is scored against it. Without any activity
  // or picked genres, a mix of eras and genres is shown instead.
  async getForMe(userId: string, preferredGenres: string[], limit: number): Promise<ForMeMovie[]> {
    const index = await getIndex();
    const interactions = await interactionRepository.getAllByUser(userId);
    const seen = new Set(interactions.map((i) => String(i.movieId)));

    const evidence: Evidence[] = [];
    for (const interaction of interactions) {
      const id = String(interaction.movieId);
      const movie = index.movies.get(id);
      const blocks = index.features.get(id);
      if (!movie || !blocks) continue; // the film was deleted
      const state = toUserState(interaction);
      const weight = interactionWeight(state);
      if (weight !== 0) evidence.push({ id, movie, blocks, state, weight });
    }

    const profile = buildProfile(
      evidence.map((e) => ({ blocks: e.blocks, weight: e.weight })),
      preferredGenres,
    );

    const scored: { id: string; score: number; blocks: BlockScores }[] = [];
    if (profile) {
      for (const [id, features] of index.features) {
        if (seen.has(id)) continue; // never recommend what they already rated, hearted or saved
        const { score, blocks } = blendedSimilarity(profile, features);
        if (score > 0) scored.push({ id, score, blocks });
      }
    }

    // nothing to personalise from (or everything points away): show the discovery mix
    if (scored.length === 0) {
      const unseen = [...index.movies.values()].filter((movie) => !seen.has(movie._id.toString()));
      const mix = discoveryMix(
        unseen.map((movie) => ({ id: movie._id.toString(), year: movie.year, genres: movie.genres })),
        limit,
        new Date().toISOString().slice(0, 10),
      );
      return mix.map(({ id }) => {
        const json = index.movies.get(id)!.toJSON() as unknown as ForMeMovie;
        json.recommendation = {
          score: null,
          basedOn: "discovery",
          reason: "A mix of films from different eras and genres to discover",
        };
        json.userState = toUserState(null);
        return json;
      });
    }

    // Best score first. Films with the same score (common when only genres are known) are ordered by a
    // daily-changing hash instead of alphabetically, so the same few titles do not always win.
    const today = new Date().toISOString().slice(0, 10);
    scored.sort(
      (a, b) =>
        Math.round(b.score * 1e6) - Math.round(a.score * 1e6) ||
        stableHash(a.id + today) - stableHash(b.id + today),
    );

    const positive = evidence.filter((e) => e.weight > 0);
    return scored.slice(0, limit).map(({ id, score, blocks }) => {
      const movie = index.movies.get(id)!;
      const json = movie.toJSON() as unknown as ForMeMovie;
      json.recommendation = {
        score: round(score),
        basedOn: evidence.length > 0 ? "activity" : "genres",
        ...this.explain(movie, index.features.get(id)!, positive, preferredGenres),
        blocks: Object.fromEntries(Object.entries(blocks).map(([key, value]) => [key, round(value)])),
      };
      json.userState = toUserState(null);
      return json;
    });
  }

  // Why was this film recommended? Name the film the user liked that it most resembles, or else the
  // favourite genres it matches.
  private explain(
    movie: IMovie,
    features: FeatureBlocks,
    positive: Evidence[],
    preferredGenres: string[],
  ): { reason: string; becauseOf?: { movieId: string; title: string } } {
    let best: { evidence: Evidence; score: number } | null = null;
    for (const evidence of positive) {
      const { score } = blendedSimilarity(evidence.blocks, features);
      if (!best || score > best.score) best = { evidence, score };
    }

    if (best && best.score >= RECOMMENDATION.becauseMinScore) {
      const { movie: source, state } = best.evidence;
      const rated = state.rating !== null && state.rating > RECOMMENDATION.profile.neutralRating;
      const reason = rated
        ? `Because you rated "${source.title}" ${state.rating} stars`
        : state.liked
          ? `Because you liked "${source.title}"`
          : `Because "${source.title}" is on your watchlist`;
      return { reason, becauseOf: { movieId: source._id.toString(), title: source.title } };
    }

    const matching = movie.genres.filter((genre) => preferredGenres.includes(genre));
    return {
      reason: matching.length > 0 ? `Matches your favourite genres: ${matching.join(", ")}` : "Matches your taste",
    };
  }
}
