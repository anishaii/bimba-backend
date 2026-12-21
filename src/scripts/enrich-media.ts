import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { pickBackdrop, pickTrailer, type TmdbImage, type TmdbVideo } from "../utils/tmdb-media.util";

dotenv.config({ quiet: true });

// Usage:  npm run enrich:media
//
// Adds a wide backdrop picture (backdropUrl) and a YouTube trailer id (trailerKey) to every film in
// data/movies.json that has a tmdbId, then writes data/hero-candidates.html: open it in your browser,
// look at the films that have both, and choose the ones for the landing page hero.
//
// It does not touch the database. Run  npm run seed  afterwards to load the new fields.
// Requires TMDB_READ_TOKEN in your .env file (the same token fetch:tmdb uses).

const API_URL = "https://api.themoviedb.org/3";
const CONCURRENCY = 5;
const MOVIES_FILE = path.resolve(process.cwd(), "data/movies.json");
const BACKUP_FILE = path.resolve(process.cwd(), "data/movies.before-media.json");
const SHEET_FILE = path.resolve(process.cwd(), "data/hero-candidates.html");

const token = process.env.TMDB_READ_TOKEN;
if (!token) {
  console.error("TMDB_READ_TOKEN is missing. Add it to your .env file (the long API Read Access Token).");
  process.exit(1);
}

interface MovieRow {
  title: string;
  year: number;
  genres?: string[];
  tmdbId?: number;
  backdropUrl?: string;
  trailerKey?: string;
  [key: string]: unknown;
}

interface TmdbMedia {
  backdrop_path: string | null;
  images?: { backdrops: TmdbImage[] };
  videos?: { results: TmdbVideo[] };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const tmdbGet = async <T>(pathAndQuery: string, attempt = 0): Promise<T | null> => {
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
  if (res.status === 401) throw new Error("TMDB rejected the token (401). Check TMDB_READ_TOKEN in .env.");
  if (res.status === 404) return null; // film no longer on TMDB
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

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const buildSheet = (films: MovieRow[]) => {
  const cards = films
    .map((f) => {
      const thumb = f.backdropUrl!.replace("/w1280/", "/w500/");
      return `<article>
  <img src="${escapeHtml(thumb)}" alt="" loading="lazy">
  <div><h2>${escapeHtml(f.title)} <span>(${f.year})</span></h2>
  <p>${escapeHtml((f.genres ?? []).join(", "))}</p>
  <p class="id">TMDB id: <b>${f.tmdbId}</b></p>
  <a href="https://www.youtube.com/watch?v=${f.trailerKey}" target="_blank" rel="noreferrer">Watch trailer</a></div>
</article>`;
    })
    .join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Hero candidates</title><style>
body{font-family:system-ui,sans-serif;background:#0b1210;color:#f0ede4;margin:0;padding:24px}
h1{margin:0 0 4px}p.intro{color:#9db0a6;max-width:60ch}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:20px}
article{background:#17221d;border:1px solid #24332b;border-radius:12px;overflow:hidden}
img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#0b1210}
article>div{padding:12px}h2{font-size:16px;margin:0}h2 span{color:#9db0a6;font-weight:400}
p{margin:4px 0;color:#9db0a6;font-size:14px}.id b{color:#c6a66b}a{color:#c6a66b}
</style></head><body><h1>Hero candidates</h1>
<p class="intro">${films.length} films have both a backdrop and a trailer. Pick about 5 with a strong wide picture, with room for text on the left. Then run: <b>npm run feature -- id id id id id</b> using their TMDB ids.</p>
<main>
${cards}
</main></body></html>`;
};

const run = async () => {
  const rows = JSON.parse(await fs.readFile(MOVIES_FILE, "utf-8")) as MovieRow[];

  // keep a copy of the file as it was before this script touched it (only the first time)
  try {
    await fs.access(BACKUP_FILE);
  } catch {
    await fs.copyFile(MOVIES_FILE, BACKUP_FILE);
    console.log(`Backup saved: ${path.relative(process.cwd(), BACKUP_FILE)}`);
  }

  const withTmdb = rows.filter((r) => r.tmdbId);
  console.log(`Fetching pictures and trailers for ${withTmdb.length} films...`);

  let done = 0;
  let next = 0;
  const worker = async () => {
    while (true) {
      const index = next++;
      if (index >= withTmdb.length) return;
      const row = withTmdb[index];
      const media = await tmdbGet<TmdbMedia>(
        `/movie/${row.tmdbId}?append_to_response=images,videos&include_image_language=null,en,ne,hi&include_video_language=en,ne,hi,null`,
      );
      if (media) {
        const backdropUrl = pickBackdrop(media.images?.backdrops, media.backdrop_path);
        const trailerKey = pickTrailer(media.videos?.results);
        if (backdropUrl) row.backdropUrl = backdropUrl;
        if (trailerKey) row.trailerKey = trailerKey;
      }
      done++;
      if (done % 25 === 0 || done === withTmdb.length) console.log(`  ${done} / ${withTmdb.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, withTmdb.length) }, worker));

  await fs.writeFile(MOVIES_FILE, JSON.stringify(rows, null, 2) + "\n", "utf-8");

  const withBackdrop = withTmdb.filter((r) => r.backdropUrl).length;
  const withTrailer = withTmdb.filter((r) => r.trailerKey).length;
  const both = withTmdb.filter((r) => r.backdropUrl && r.trailerKey);
  console.log(`\nDone. ${withBackdrop} films have a backdrop, ${withTrailer} have a trailer, ${both.length} have both.`);

  await fs.writeFile(SHEET_FILE, buildSheet(both), "utf-8");
  console.log(`Open ${path.relative(process.cwd(), SHEET_FILE)} in your browser to choose the hero films.`);
};

run().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
