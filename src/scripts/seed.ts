import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { connectToMongoDB, disconnectFromMongoDB } from "../database/mongodb";
import { CreateMovieDTO } from "../dtos/movie.dto";
import { MovieMongoRepository } from "../repositories/movie.repository";

// Usage:
//   npm run seed                                  loads data/movies.json
//   npm run seed -- data/movies.sample.json       loads another file
//
// Safe to run again and again: a film that already exists (same tmdbId, or same title + year)
// is updated instead of duplicated. Invalid rows are reported and skipped.

const movieRepository = new MovieMongoRepository();

const run = async () => {
  const file = path.resolve(process.cwd(), process.argv[2] ?? "data/movies.json");

  let raw: string;
  try {
    raw = await fs.readFile(file, "utf-8");
  } catch {
    console.error(`Could not read ${file}`);
    process.exit(1);
  }

  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) {
    console.error("The JSON file must contain an array of movies.");
    process.exit(1);
  }

  await connectToMongoDB();

  let created = 0;
  let updated = 0;
  const invalid: string[] = [];

  for (const [index, row] of rows.entries()) {
    const parsed = CreateMovieDTO.safeParse(row);
    if (!parsed.success) {
      const title = (row as { title?: string })?.title ?? "(no title)";
      invalid.push(`#${index + 1} "${title}":\n${z.prettifyError(parsed.error)}`);
      continue;
    }

    const movie = parsed.data;
    const existing = movie.tmdbId
      ? await movieRepository.getMovieByTmdbId(movie.tmdbId)
      : await movieRepository.getMovieByTitleAndYear(movie.title, movie.year);

    if (existing) {
      await movieRepository.update(existing._id.toString(), movie);
      updated++;
    } else {
      await movieRepository.createMovie(movie);
      created++;
    }
  }

  console.log(`\nSeed finished: ${created} created, ${updated} updated, ${invalid.length} invalid`);
  if (invalid.length > 0) {
    console.log("\nInvalid rows (fix these in the JSON file and run the seed again):\n");
    console.log(invalid.join("\n\n"));
  }

  await disconnectFromMongoDB();
};

run().catch(async (err) => {
  console.error("Seed failed:", err);
  await disconnectFromMongoDB();
  process.exit(1);
});
