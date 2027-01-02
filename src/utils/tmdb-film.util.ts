// Turns one TMDB film record into a film in the same shape as data/movies.json.
// Pure function (no network, no database) so it is easy to check on its own.
import type { Genre } from "../configs/genres";
import { LANGUAGES, type Language } from "../configs/languages";
import { pickBackdrop, pickTrailer, type TmdbImage, type TmdbVideo } from "./tmdb-media.util";

const POSTER_URL = "https://image.tmdb.org/t/p/w500";
const MAX_CAST = 10;
const DEVANAGARI = /[ऀ-ॿ]/;

// TMDB genre name -> your fixed genre list (same mapping as fetch-tmdb.ts)
const GENRE_MAP: Record<string, Genre> = {
  Action: "Action",
  Adventure: "Adventure",
  Animation: "Animation",
  Comedy: "Comedy",
  Crime: "Crime",
  Documentary: "Documentary",
  Drama: "Drama",
  Family: "Family",
  Fantasy: "Fantasy",
  History: "Historical",
  Horror: "Horror",
  Music: "Musical",
  Mystery: "Mystery",
  Romance: "Romance",
  Thriller: "Thriller",
};

export interface TmdbFilmDetails {
  id: number;
  title: string;
  original_title: string;
  release_date: string;
  runtime: number | null;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: { id: number; name: string }[];
  credits?: {
    cast: { name: string; order: number }[];
    crew: { name: string; job: string }[];
  };
  translations?: { translations: { iso_639_1: string; data: { title?: string } }[] };
  images?: { backdrops: TmdbImage[] };
  videos?: { results: TmdbVideo[] };
}

export const isLanguage = (value: string): value is Language => (LANGUAGES as readonly string[]).includes(value);

export const buildFilm = (d: TmdbFilmDetails, language: Language) => {
  const review: string[] = [];

  const year = Number(d.release_date?.slice(0, 4));
  if (!d.release_date || !Number.isInteger(year) || year < 1900) review.push("no release date: add the year");

  const roman = [d.title, d.original_title].find((t) => t && !DEVANAGARI.test(t)) ?? "";
  if (!roman) review.push("no Roman title: write it");

  const nepaliTranslation = d.translations?.translations.find((t) => t.iso_639_1 === "ne")?.data.title;
  const titleNepali = [nepaliTranslation, d.title, d.original_title].find((t) => t && DEVANAGARI.test(t));

  const genres: Genre[] = [];
  for (const genre of d.genres ?? []) {
    const mapped = GENRE_MAP[genre.name];
    if (mapped && !genres.includes(mapped)) genres.push(mapped);
  }
  if (genres.length === 0) review.push("no genre: choose one");

  const director = (d.credits?.crew ?? [])
    .filter((person) => person.job === "Director")
    .map((person) => person.name)
    .join(", ");
  if (!director) review.push("no director: add it");

  const cast = [...(d.credits?.cast ?? [])]
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_CAST)
    .map((person) => person.name);

  if (!d.poster_path) review.push("no poster: this film will show a blank poster");
  const backdropUrl = pickBackdrop(d.images?.backdrops, d.backdrop_path);
  const trailerKey = pickTrailer(d.videos?.results);

  review.push("write the synopsis in your own words and add tags");

  return {
    source: "tmdb" as const,
    tmdbId: d.id,
    title: roman,
    ...(titleNepali ? { titleNepali } : {}),
    year,
    genres: genres.slice(0, 5),
    language,
    director,
    cast,
    ...(d.runtime ? { runtimeMinutes: d.runtime } : {}),
    synopsis: "",
    tags: [] as string[],
    ...(d.poster_path ? { posterUrl: `${POSTER_URL}${d.poster_path}` } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(trailerKey ? { trailerKey } : {}),
    // helper fields starting with "_" are for your review only; the seed script ignores them
    _overview: d.overview ?? "",
    _review: review,
  };
};
