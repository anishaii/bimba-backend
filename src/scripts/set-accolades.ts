import fs from "fs/promises";
import path from "path";
import { connectToMongoDB, disconnectFromMongoDB } from "../database/mongodb";
import { MovieModel } from "../models/movie.model";
import { MovieSchema } from "../types/movie.type";

// Usage:
//   npm run accolades                          reads data/accolades.json
//   npm run accolades -- data/other.json       reads another file
//
// The file maps a film's exact title to its awards lines, for example
//   { "White Sun": ["Interfilm Award, Venice Orizzonti 2016"] }
// Only the awards lines of that film are replaced. Nothing else is changed.
// Safe to run again. A title that is not in the database is reported and skipped.

const linesSchema = MovieSchema.shape.accolades;

const run = async () => {
  const file = path.resolve(process.cwd(), process.argv[2] ?? "data/accolades.json");

  let raw: string;
  try {
    raw = await fs.readFile(file, "utf-8");
  } catch {
    console.error(`Could not read ${file}`);
    process.exit(1);
  }

  const data: unknown = JSON.parse(raw);
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    console.error('The JSON file must be an object: { "Film title": ["line", ...] }');
    process.exit(1);
  }

  await connectToMongoDB();

  let updated = 0;
  const problems: string[] = [];

  for (const [title, value] of Object.entries(data)) {
    const parsed = linesSchema.safeParse(value);
    if (!parsed.success) {
      problems.push(`"${title}": lines are not valid (up to 5 lines, each under 120 characters)`);
      continue;
    }
    const result = await MovieModel.updateOne({ title }, { $set: { accolades: parsed.data } });
    if (result.matchedCount === 0) {
      problems.push(`"${title}": no film with exactly this title in the database`);
      continue;
    }
    updated++;
    console.log(`Updated: ${title} (${parsed.data.length} line${parsed.data.length === 1 ? "" : "s"})`);
  }

  console.log(`\nDone: ${updated} film(s) updated, ${problems.length} problem(s)`);
  if (problems.length > 0) console.log("\n" + problems.join("\n"));

  await disconnectFromMongoDB();
};

run().catch(async (err) => {
  console.error("Failed:", err);
  await disconnectFromMongoDB();
  process.exit(1);
});
