import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { LANGUAGES } from "../configs/languages";
import { buildFilm, isLanguage, type TmdbFilmDetails } from "../utils/tmdb-film.util";

dotenv.config({ quiet: true });

// Usage:
//   npm run fetch:ids -- 720874:Newari 1135231:Limbu
//
// Each argument is  TMDB id : language  (the id is the number in themoviedb.org/movie/<id>).
// The language is needed because TMDB often does not know languages like Newari or Limbu.
// Allowed languages: see src/configs/languages.ts
//
// It saves data/language-films.json in the same shape as data/movies.json, for only these films.
// It does not touch the database. Synopsis and tags are left empty on purpose: write them
// yourself (or with help), then load the file with:  npm run seed -- data/language-films.json
// Requires TMDB_READ_TOKEN (the long "API Read Access Token") in your .env file.

const API_URL = "https://api.themoviedb.org/3";
const token = process.env.TMDB_READ_TOKEN;

const run = async () => {
  if (!token) {
    console.error("TMDB_READ_TOKEN is missing in your .env file (use the long API Read Access Token).");
    process.exit(1);
  }

  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Give at least one film, for example:  npm run fetch:ids -- 720874:Newari");
    process.exit(1);
  }

  const films = [];
  for (const arg of args) {
    const [idText, language] = arg.split(":");
    const id = Number(idText);
    if (!Number.isInteger(id) || id < 1 || !language || !isLanguage(language)) {
      console.error(`Could not read "${arg}". Use id:Language, for example 720874:Newari. Languages: ${LANGUAGES.join(", ")}`);
      process.exit(1);
    }

    const res = await fetch(`${API_URL}/movie/${id}?append_to_response=credits,translations,images,videos&include_image_language=null,en,ne`, {
      headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (res.status === 401) {
      console.error("TMDB rejected the token (401). Check TMDB_READ_TOKEN in .env.");
      process.exit(1);
    }
    if (!res.ok) {
      console.error(`TMDB returned ${res.status} for film ${id}. Skipping it.`);
      continue;
    }
    const film = buildFilm((await res.json()) as TmdbFilmDetails, language);
    films.push(film);
    console.log(`${film.title} (${film.year}) | ${film.language} | director: ${film.director || "?"} | genres: ${film.genres.join(", ") || "?"}`);
    for (const note of film._review) console.log(`    - ${note}`);
  }

  const file = path.resolve(process.cwd(), "data/language-films.json");
  await fs.writeFile(file, JSON.stringify(films, null, 2), "utf-8");
  console.log(`\nSaved ${films.length} film(s) to data/language-films.json`);
};

run().catch((err) => {
  console.error("Fetch failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
