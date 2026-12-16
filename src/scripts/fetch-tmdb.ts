import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import type { Genre } from "../configs/genres";
import type { Language } from "../configs/languages";

dotenv.config({ quiet: true });

// Usage:
//   npm run fetch:tmdb                 fetches every Nepali film TMDB knows about (about 1000 films)
//   npm run fetch:tmdb -- --limit 20   quick trial run with only 20 films
//
// What it does: asks TMDB for Nepali films (original language Nepali OR country of origin Nepal),
// then fetches details + credits for each one and saves a DRAFT for you to curate:
//   data/tmdb-candidates.json   all fields, used later to build data/movies.json
//   data/tmdb-candidates.csv    open in Excel / Google Sheets, mark the films you want in the "keep" column
//
// It does not touch the database. Synopsis and tags are left empty on purpose: you write them yourself.
// Requires TMDB_READ_TOKEN (the long "API Read Access Token") in your .env file.

const API_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";
const CONCURRENCY = 5;
const MAX_CAST = 10;
const MAX_GENRES = 5;
const MAX_PAGES = 500; // TMDB never returns more than 500 pages

const token = process.env.TMDB_READ_TOKEN;
if (!token) {
  console.error(
    "TMDB_READ_TOKEN is missing. Add this line to your .env file (use the long API Read Access Token):\n" +
      "TMDB_READ_TOKEN=your_token_here",
  );
  process.exit(1);
}

// TMDB genre name -> your fixed genre list. Genres with no match (Science Fiction, War, Western, TV Movie)
// are dropped; films left with no genre are flagged for you to fix by hand.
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

const LANGUAGE_MAP: Record<string, Language> = {
  ne: "Nepali",
  new: "Newari",
  mai: "Maithili",
  bho: "Bhojpuri",
  hi: "Hindi",
  en: "English",
};

const DEVANAGARI = /[ऀ-ॿ]/;

interface DiscoverResponse {
  total_pages: number;
  results: { id: number }[];
}

interface MovieDetails {
  id: number;
  title: string;
  original_title: string;
  original_language: string;
  release_date: string;
  runtime: number | null;
  overview: string;
  poster_path: string | null;
  popularity: number;
  vote_count: number;
  vote_average: number;
  genres: { id: number; name: string }[];
  credits?: {
    cast: { name: string; order: number }[];
    crew: { name: string; job: string }[];
  };
  translations?: {
    translations: { iso_639_1: string; data: { title?: string } }[];
  };
}

interface Candidate {
  source: "tmdb";
  tmdbId: number;
  title: string;
  titleNepali?: string;
  year: number;
  genres: Genre[];
  language: Language;
  director: string;
  cast: string[];
  runtimeMinutes?: number;
  synopsis: string;
  tags: string[];
  posterUrl?: string;
  // Helper fields starting with "_" are for your review only. The seed script ignores them.
  _overview: string;
  _popularity: number;
  _voteCount: number;
  _voteAverage: number;
  _review: string[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const tmdbGet = async <T>(pathAndQuery: string, attempt = 0): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${pathAndQuery}`, {
      headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    });
  } catch (err) {
    if (attempt < 3) {
      await sleep(1000 * (attempt + 1));
      return tmdbGet<T>(pathAndQuery, attempt + 1);
    }
    throw new Error(`Network error talking to TMDB: ${(err as Error).message}`);
  }

  if (res.status === 401) {
    throw new Error(
      "TMDB rejected the token (401). Check TMDB_READ_TOKEN in .env: it must be the long API Read Access Token, not the short API Key.",
    );
  }
  if (res.status === 429 && attempt < 5) {
    await sleep(Number(res.headers.get("retry-after") ?? 2) * 1000);
    return tmdbGet<T>(pathAndQuery, attempt + 1);
  }
  if (res.status >= 500 && attempt < 3) {
    await sleep(1000 * (attempt + 1));
    return tmdbGet<T>(pathAndQuery, attempt + 1);
  }
  if (!res.ok) throw new Error(`TMDB returned ${res.status} for ${pathAndQuery}`);
  return (await res.json()) as T;
};

const discoverIds = async (filter: string): Promise<number[]> => {
  const ids: number[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const data = await tmdbGet<DiscoverResponse>(
      `/discover/movie?${filter}&include_adult=false&sort_by=popularity.desc&page=${page}`,
    );
    totalPages = Math.min(data.total_pages, MAX_PAGES);
    ids.push(...data.results.map((movie) => movie.id));
    page++;
  } while (page <= totalPages);
  return ids;
};

// Runs fn over all items, a few at a time, keeping results in the original order.
const mapPool = async <T, R>(items: T[], size: number, fn: (item: T, index: number) => Promise<R>) => {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return results;
};

const toCandidate = (d: MovieDetails, unmappedGenres: Map<string, number>): Candidate | null => {
  const year = Number(d.release_date?.slice(0, 4));
  if (!d.release_date || !Number.isInteger(year) || year < 1900) return null;

  const review: string[] = [];

  // Roman title: TMDB's "title" is usually English/Roman, but sometimes it is Devanagari.
  const roman = [d.title, d.original_title].find((t) => t && !DEVANAGARI.test(t)) ?? "";
  if (!roman) review.push("no Roman title: write it");

  // Devanagari title: the Nepali translation if TMDB has one, else whichever title is already Devanagari.
  const nepaliTranslation = d.translations?.translations.find((t) => t.iso_639_1 === "ne")?.data.title;
  const titleNepali = [nepaliTranslation, d.title, d.original_title].find((t) => t && DEVANAGARI.test(t));

  const genres: Genre[] = [];
  for (const genre of d.genres) {
    const mapped = GENRE_MAP[genre.name];
    if (mapped) {
      if (!genres.includes(mapped)) genres.push(mapped);
    } else {
      unmappedGenres.set(genre.name, (unmappedGenres.get(genre.name) ?? 0) + 1);
    }
  }
  if (genres.length === 0) review.push("no genre: choose one");

  const director = (d.credits?.crew ?? [])
    .filter((person) => person.job === "Director")
    .map((person) => person.name)
    .join(", ");
  if (!director) review.push("no director: add it");

  const cast = (d.credits?.cast ?? [])
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_CAST)
    .map((person) => person.name);

  if (!d.poster_path) review.push("no poster");
  if (new Date(d.release_date) > new Date()) review.push("not released yet");

  return {
    source: "tmdb",
    tmdbId: d.id,
    title: roman,
    ...(titleNepali ? { titleNepali } : {}),
    year,
    genres: genres.slice(0, MAX_GENRES),
    language: LANGUAGE_MAP[d.original_language] ?? "Other",
    director,
    cast,
    ...(d.runtime ? { runtimeMinutes: d.runtime } : {}),
    synopsis: "",
    tags: [],
    ...(d.poster_path ? { posterUrl: `${IMAGE_URL}${d.poster_path}` } : {}),
    _overview: d.overview ?? "",
    _popularity: d.popularity,
    _voteCount: d.vote_count,
    _voteAverage: d.vote_average,
    _review: review,
  };
};

const csvCell = (value: string | number | undefined) => {
  const text = String(value ?? "").replace(/\r?\n/g, " ");
  return `"${text.replace(/"/g, '""')}"`;
};

const toCsv = (rows: Candidate[]) => {
  const header = [
    "keep",
    "tmdbId",
    "title",
    "titleNepali",
    "year",
    "genres",
    "language",
    "director",
    "cast",
    "runtimeMinutes",
    "popularity",
    "voteCount",
    "voteAverage",
    "needsReview",
    "tmdbOverview",
  ];
  const lines = rows.map((m) =>
    [
      "", // keep: you fill this in
      m.tmdbId,
      m.title,
      m.titleNepali,
      m.year,
      m.genres.join("; "),
      m.language,
      m.director,
      m.cast.slice(0, 5).join("; "),
      m.runtimeMinutes,
      m._popularity.toFixed(1),
      m._voteCount,
      m._voteAverage.toFixed(1),
      m._review.join(" | "),
      m._overview,
    ]
      .map(csvCell)
      .join(","),
  );
  // The BOM at the start makes Excel read the Devanagari text correctly.
  return "﻿" + [header.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
};

const run = async () => {
  const limitArg = process.argv.indexOf("--limit");
  const limit = limitArg !== -1 ? Number(process.argv[limitArg + 1]) : undefined;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    console.error("--limit needs a whole number, e.g. --limit 20");
    process.exit(1);
  }

  console.log("Finding Nepali films on TMDB...");
  const byLanguage = await discoverIds("with_original_language=ne");
  const byCountry = await discoverIds("with_origin_country=NP");
  const allIds = [...new Set([...byLanguage, ...byCountry])];
  console.log(
    `Found ${byLanguage.length} by language, ${byCountry.length} by country, ${allIds.length} unique films.`,
  );

  const ids = limit ? allIds.slice(0, limit) : allIds;
  console.log(`Fetching details and credits for ${ids.length} films...`);

  const unmappedGenres = new Map<string, number>();
  let done = 0;
  const results = await mapPool(ids, CONCURRENCY, async (id) => {
    const details = await tmdbGet<MovieDetails>(`/movie/${id}?append_to_response=credits,translations`);
    done++;
    if (done % 50 === 0 || done === ids.length) console.log(`  ${done}/${ids.length}`);
    return toCandidate(details, unmappedGenres);
  });

  const candidates = results.filter((c): c is Candidate => c !== null);
  const skipped = results.length - candidates.length;
  candidates.sort((a, b) => b._popularity - a._popularity);

  const dataDir = path.resolve(process.cwd(), "data");
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(dataDir, "tmdb-candidates.json"), JSON.stringify(candidates, null, 2), "utf-8");
  await fs.writeFile(path.join(dataDir, "tmdb-candidates.csv"), toCsv(candidates), "utf-8");

  const flagged = candidates.filter((c) => c._review.length > 0).length;
  console.log(`\nDone. Saved ${candidates.length} films to data/tmdb-candidates.json and data/tmdb-candidates.csv`);
  console.log(`  skipped (no release date): ${skipped}`);
  console.log(`  flagged "needsReview": ${flagged}`);
  if (unmappedGenres.size > 0) {
    const list = [...unmappedGenres].map(([name, count]) => `${name} (${count})`).join(", ");
    console.log(`  TMDB genres not in your list, dropped: ${list}`);
  }
};

run().catch((err) => {
  console.error("Fetch failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
