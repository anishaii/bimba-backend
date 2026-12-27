import fs from "fs/promises";
import path from "path";
import mongoose from "mongoose";
import { connectToMongoDB, disconnectFromMongoDB } from "../database/mongodb";
import { GENRES } from "../configs/genres";
import { InteractionModel } from "../models/interaction.model";
import { UserModel } from "../models/user.model";
import { MovieMongoRepository } from "../repositories/movie.repository";
import { RecommendationService } from "../services/recommendation.service";
import { normaliseName } from "../utils/similarity.util";
import { ListVariety, listVariety, summarise, VarietyFilm } from "../utils/variety.util";

// The "variety check" for hypothesis H2 (fair representation). It only READS the database and changes nothing.
//
// It asks: are the films Bimba recommends varied (different genres, directors, languages), or does it keep
// suggesting the same kind of film? It measures the lists and compares them with two simple baselines.
//
// Usage:
//   npm run variety                                   taste profiles made from picked genres, plus real users
//   npm run variety -- --k=10 --min=5 --triples=200   list length, min. activity per real user, random profiles
//   npm run variety -- --acclaimed=data/acclaimed.txt one film title per line: also reports the acclaimed share
//   npm run variety -- --out=variety-results.csv      where the per-list rows are saved
//
// Two groups of lists are measured for Bimba:
//   1. "profiles": made-up users who only picked genres (every single genre, plus random sets of three).
//      Works before any student has used the site.
//   2. "real users": people with at least --min ratings, likes or watchlist saves (use after the test).
// Baselines (real users only, same films removed as for Bimba):
//   popular: the films the most users interacted with, the same for everyone (a plain "most popular" list)
//   random:  a random set of films the user has not touched (fixed random seed, so repeatable)

const arg = (name: string, fallback: string): string => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

// small seeded random generator, so the random lists and genre sets are the same every run
const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const pct = (value: number | null) => (value === null ? "n/a" : `${(value * 100).toFixed(0)}%`);
const num = (value: number) => value.toFixed(1);

const run = async () => {
  const k = Number(arg("k", "10"));
  const minActivity = Number(arg("min", "5"));
  const triples = Number(arg("triples", "200"));
  const outFile = path.resolve(process.cwd(), arg("out", "variety-results.csv"));
  const acclaimedFile = arg("acclaimed", "");

  let acclaimedTitles: Set<string> | undefined;
  if (acclaimedFile) {
    const text = await fs.readFile(path.resolve(process.cwd(), acclaimedFile), "utf-8");
    acclaimedTitles = new Set(
      text
        .split(/\r?\n/)
        .map((line) => normaliseName(line))
        .filter(Boolean),
    );
  }

  await connectToMongoDB();
  const recommender = new RecommendationService();
  const movies = await new MovieMongoRepository().getAll();
  const byId = new Map(movies.map((m) => [m._id.toString(), m] as const));
  const asFilm = (id: string): VarietyFilm | undefined => byId.get(id);

  const catalogue = {
    films: movies.length,
    genres: new Set(movies.flatMap((m) => m.genres)).size,
    languages: new Set(movies.map((m) => m.language)).size,
  };

  // ---- build the lists ----
  type Group = { name: string; results: ListVariety[]; films: Set<string>; rows: string[] };
  const groups: Group[] = ["Bimba (picked-genre profiles)", "Bimba (real users)", "Popular list", "Random list"].map(
    (name) => ({ name, results: [], films: new Set<string>(), rows: [] }),
  );
  const [profileGroup, realGroup, popularGroup, randomGroup] = groups;

  const add = (group: Group, label: string, ids: string[]) => {
    const films = ids.map(asFilm).filter((f): f is NonNullable<typeof f> => Boolean(f));
    const result = listVariety(films, acclaimedTitles);
    group.results.push(result);
    ids.forEach((id) => group.films.add(id));
    group.rows.push(
      [
        `"${group.name}"`,
        `"${label}"`,
        result.size,
        result.genres,
        result.directors,
        result.languages,
        result.topGenreShare.toFixed(3),
        result.nonNepaliShare.toFixed(3),
        result.acclaimedShare === null ? "" : result.acclaimedShare.toFixed(3),
      ].join(","),
    );
  };

  const idsOf = (items: { _id?: unknown }[]) => items.map((item) => String(item._id));

  // 1. made-up users who only picked genres
  const random = seededRandom(2027);
  const genreSets: string[][] = GENRES.map((genre) => [genre]);
  for (let i = 0; i < triples; i += 1) {
    const pool = [...GENRES];
    const picked: string[] = [];
    while (picked.length < 3) picked.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    genreSets.push(picked);
  }
  for (const genres of genreSets) {
    const fakeUser = new mongoose.Types.ObjectId().toString(); // no activity, so only the genres count
    const list = await recommender.getForMe(fakeUser, genres, k);
    add(profileGroup, genres.join(" + "), idsOf(list as { _id?: unknown }[]));
  }

  // 2. real users and the two baselines
  const interactions = await InteractionModel.find().select("userId movieId rating liked inWatchlist").lean();
  const touchedBy = new Map<string, Set<string>>(); // user -> every film they touched
  const activeCount = new Map<string, number>(); // user -> ratings + likes + watchlist saves
  const usersWhoTouched = new Map<string, number>(); // film -> how many users interacted
  for (const row of interactions) {
    const user = String(row.userId);
    const film = String(row.movieId);
    if (!touchedBy.has(user)) touchedBy.set(user, new Set());
    touchedBy.get(user)!.add(film);
    usersWhoTouched.set(film, (usersWhoTouched.get(film) ?? 0) + 1);
    if (row.rating != null || row.liked || row.inWatchlist) activeCount.set(user, (activeCount.get(user) ?? 0) + 1);
  }
  const popularRanking = [...usersWhoTouched.entries()]
    .sort((a, b) => b[1] - a[1] || (byId.get(a[0])?.title ?? "").localeCompare(byId.get(b[0])?.title ?? ""))
    .map(([id]) => id)
    .filter((id) => byId.has(id));

  const users = await UserModel.find({ role: "user" }).select("preferredGenres").lean();
  for (const user of users) {
    const id = String(user._id);
    if ((activeCount.get(id) ?? 0) < minActivity) continue;
    const touched = touchedBy.get(id) ?? new Set<string>();

    const mine = await recommender.getForMe(id, user.preferredGenres ?? [], k);
    add(realGroup, id, idsOf(mine as { _id?: unknown }[]));
    add(popularGroup, id, popularRanking.filter((film) => !touched.has(film)).slice(0, k));

    const untouched = movies.map((m) => m._id.toString()).filter((film) => !touched.has(film));
    const shuffled = [...untouched];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    add(randomGroup, id, shuffled.slice(0, k));
  }

  // ---- report ----
  console.log(`\nVariety check, ${new Date().toISOString().slice(0, 10)}  (lists of ${k} films)`);
  console.log(
    `Catalogue: ${catalogue.films} films, ${catalogue.genres} genres, ${catalogue.languages} languages` +
      `  |  real users with at least ${minActivity} actions: ${realGroup.results.length}\n`,
  );
  const header = ["Group", "Lists", "Genres", "Directors", "Languages", "Top-genre share", "Not Nepali", "Acclaimed", "Catalogue seen"];
  const table = groups
    .filter((g) => g.results.length > 0)
    .map((g) => {
      const s = summarise(g.results, g.films, catalogue.films);
      return [g.name, String(s.lists), num(s.genres), num(s.directors), num(s.languages), pct(s.topGenreShare), pct(s.nonNepaliShare), pct(s.acclaimedShare), pct(s.catalogueCoverage)];
    });
  const widths = header.map((h, i) => Math.max(h.length, ...table.map((row) => row[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join("  ");
  console.log(line(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  table.forEach((row) => console.log(line(row)));
  console.log(
    "\nHow to read it: more genres, directors and languages per list means a more varied mix; a lower top-genre share means" +
      "\nno single genre dominates; 'Catalogue seen' is how much of the whole catalogue shows up across all the lists.",
  );
  if (realGroup.results.length === 0) {
    console.log("\nNo real users have enough activity yet, so only the picked-genre profiles were measured.");
  }

  const csv = [
    "group,list,films,genres,directors,languages,top_genre_share,not_nepali_share,acclaimed_share",
    ...groups.flatMap((g) => g.rows),
  ].join("\n");
  await fs.writeFile(outFile, csv + "\n", "utf-8");
  console.log(`\nPer-list rows saved to ${outFile}`);

  await disconnectFromMongoDB();
};

run().catch(async (error) => {
  console.error(error);
  await disconnectFromMongoDB().catch(() => undefined);
  process.exit(1);
});
