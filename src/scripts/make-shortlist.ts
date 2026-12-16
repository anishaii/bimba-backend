import fs from "fs/promises";
import path from "path";

// Usage:  npm run shortlist
//
// Reads data/tmdb-candidates.json (made by npm run fetch:tmdb) and suggests a balanced shortlist of
// about 240 films, saved to:
//   data/shortlist.csv     the suggested films, "keep" is pre-filled with Y. Delete rows you don't want.
//   data/alternates.csv    the next best films per era, to swap in when you remove something.
//
// The selection rules (describe these in your thesis data-collection section):
//   1. Only COMPLETE records: poster, director, at least one genre, at least 3 cast members, Roman title,
//      already released. Duplicates (same title + year) are removed.
//   2. A fixed number of films per era, so old classics are not drowned out by recent films.
//   3. Every genre gets a minimum number of films (when enough exist), so no genre is empty for the recommender.
//   4. At most MAX_DOCUMENTARY documentaries and MAX_DRAMA dramas, so no genre dominates.
//   5. Within those limits the best-documented films are preferred. TMDB vote counts for Nepali films are
//      very low, so the score rewards completeness (cast listed, Nepali title, runtime, overview) first.

const ERAS = [
  { name: "Before 2000", from: 0, to: 1999, quota: 40 },
  { name: "2000-2009", from: 2000, to: 2009, quota: 30 },
  { name: "2010-2019", from: 2010, to: 2019, quota: 70 },
  { name: "2020 onwards", from: 2020, to: 9999, quota: 100 },
];
const MAX_DOCUMENTARY = 10;
const MAX_DRAMA = 110;
const MIN_PER_GENRE = 8;
const ALTERNATES_PER_ERA = 15;

interface Candidate {
  tmdbId: number;
  title: string;
  titleNepali?: string;
  year: number;
  genres: string[];
  language: string;
  director: string;
  cast: string[];
  runtimeMinutes?: number;
  posterUrl?: string;
  _overview: string;
  _popularity: number;
  _voteCount: number;
  _review: string[];
}

const eraOf = (movie: Candidate) => ERAS.find((era) => movie.year >= era.from && movie.year <= era.to)!;

const isComplete = (m: Candidate) =>
  Boolean(m.posterUrl) &&
  Boolean(m.director) &&
  m.genres.length > 0 &&
  m.cast.length >= 3 &&
  Boolean(m.title) &&
  !m._review.includes("not released yet");

const score = (m: Candidate) =>
  m._voteCount * 2 +
  Math.min(m.cast.length, 10) +
  (m.titleNepali ? 2 : 0) +
  (m.runtimeMinutes ? 1 : 0) +
  (m._overview.length > 100 ? 1 : 0) +
  Math.min(m._popularity, 10) * 0.1;

const csvCell = (value: string | number | undefined) =>
  `"${String(value ?? "").replace(/\r?\n/g, " ").replace(/"/g, '""')}"`;

const toCsv = (rows: Candidate[], keep: string) => {
  const header = [
    "keep",
    "era",
    "tmdbId",
    "title",
    "titleNepali",
    "year",
    "genres",
    "language",
    "director",
    "cast",
    "runtimeMinutes",
    "tmdbOverview",
  ];
  const lines = rows.map((m) =>
    [
      keep,
      eraOf(m).name,
      m.tmdbId,
      m.title,
      m.titleNepali,
      m.year,
      m.genres.join("; "),
      m.language,
      m.director,
      m.cast.slice(0, 5).join("; "),
      m.runtimeMinutes,
      m._overview,
    ]
      .map(csvCell)
      .join(","),
  );
  // The BOM makes Excel read the Devanagari text correctly.
  return "﻿" + [header.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
};

const run = async () => {
  const file = path.resolve(process.cwd(), "data/tmdb-candidates.json");
  let all: Candidate[];
  try {
    all = JSON.parse(await fs.readFile(file, "utf-8")) as Candidate[];
  } catch {
    console.error("Could not read data/tmdb-candidates.json. Run: npm run fetch:tmdb");
    process.exit(1);
  }

  // 1. complete records, duplicates removed (keep the best-scoring copy)
  const best = new Map<string, Candidate>();
  for (const movie of all.filter(isComplete)) {
    const key = movie.title.toLowerCase().replace(/[^a-z0-9]/g, "") + movie.year;
    const current = best.get(key);
    if (!current || score(movie) > score(current)) best.set(key, movie);
  }
  const pool = [...best.values()].sort((a, b) => score(b) - score(a));
  console.log(`${all.length} candidates, ${pool.length} complete and unique.`);

  const chosen = new Map<number, Candidate>();
  const eraCount = new Map<string, number>(ERAS.map((era) => [era.name, 0]));
  const inEra = (m: Candidate) => eraCount.get(eraOf(m).name)!;
  const count = (genre: string) => [...chosen.values()].filter((m) => m.genres.includes(genre)).length;

  const canTake = (m: Candidate) =>
    !chosen.has(m.tmdbId) &&
    inEra(m) < eraOf(m).quota &&
    !(m.genres.includes("Documentary") && count("Documentary") >= MAX_DOCUMENTARY) &&
    !(m.genres.includes("Drama") && count("Drama") >= MAX_DRAMA);

  const take = (m: Candidate) => {
    chosen.set(m.tmdbId, m);
    eraCount.set(eraOf(m).name, inEra(m) + 1);
  };

  // 3. genre minimums, rarest genre first. Prefer the era that is least full so eras stay spread out.
  const genres = [...new Set(pool.flatMap((m) => m.genres))]
    .filter((genre) => genre !== "Drama")
    .sort((a, b) => pool.filter((m) => m.genres.includes(a)).length - pool.filter((m) => m.genres.includes(b)).length);

  for (const genre of genres) {
    while (count(genre) < MIN_PER_GENRE) {
      const options = pool.filter((m) => m.genres.includes(genre) && canTake(m));
      if (options.length === 0) break;
      options.sort(
        (a, b) => inEra(a) / eraOf(a).quota - inEra(b) / eraOf(b).quota || score(b) - score(a),
      );
      take(options[0]);
    }
  }

  // 2 + 4. fill each era up to its quota with the best-scoring films that fit the caps
  for (const era of ERAS) {
    for (const movie of pool) {
      if (eraCount.get(era.name)! >= era.quota) break;
      if (eraOf(movie).name === era.name && canTake(movie)) take(movie);
    }
  }

  const byEraThenYear = (a: Candidate, b: Candidate) =>
    ERAS.indexOf(eraOf(a)) - ERAS.indexOf(eraOf(b)) || a.year - b.year || a.title.localeCompare(b.title);
  const shortlist = [...chosen.values()].sort(byEraThenYear);

  // alternates: next best per era, no documentaries
  const alternates = ERAS.flatMap((era) =>
    pool
      .filter((m) => eraOf(m).name === era.name && !chosen.has(m.tmdbId) && !m.genres.includes("Documentary"))
      .slice(0, ALTERNATES_PER_ERA),
  ).sort(byEraThenYear);

  await fs.writeFile(path.resolve(process.cwd(), "data/shortlist.csv"), toCsv(shortlist, "Y"), "utf-8");
  await fs.writeFile(path.resolve(process.cwd(), "data/alternates.csv"), toCsv(alternates, ""), "utf-8");

  console.log(`\nShortlist: ${shortlist.length} films -> data/shortlist.csv`);
  for (const era of ERAS) console.log(`  ${era.name.padEnd(13)} ${eraCount.get(era.name)} / ${era.quota}`);
  const genreCounts = new Map<string, number>();
  for (const m of shortlist) for (const g of m.genres) genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
  console.log("Genres (a film can have several):");
  for (const [genre, n] of [...genreCounts].sort((a, b) => b[1] - a[1])) console.log(`  ${genre.padEnd(12)} ${n}`);
  console.log(`\nAlternates: ${alternates.length} films -> data/alternates.csv`);
};

run().catch((err) => {
  console.error("Shortlist failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
