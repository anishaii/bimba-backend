import { connectToMongoDB, disconnectFromMongoDB } from "../database/mongodb";
import { MovieMongoRepository } from "../repositories/movie.repository";

// Usage:  npm run feature -- 434155 123456 ...      (TMDB ids from data/hero-candidates.html)
//
// Chooses the films shown in the landing page hero. Exactly these films become featured and every
// other film stops being featured, so run it again with a new list to change the hero.

const MAX_FEATURED = 8;
const movieRepository = new MovieMongoRepository();

const run = async () => {
  const ids = process.argv.slice(2).map(Number);
  if (ids.length === 0 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    console.error("Give the TMDB ids of the films, for example:  npm run feature -- 434155 123456");
    process.exit(1);
  }
  if (ids.length > MAX_FEATURED) {
    console.error(`Pick at most ${MAX_FEATURED} films for the hero.`);
    process.exit(1);
  }

  await connectToMongoDB();
  const featured = await movieRepository.setFeaturedByTmdbIds(ids);

  console.log(`\nFeatured films (${featured.length}):`);
  for (const movie of featured) {
    const missing = [!movie.backdropUrl && "no backdrop", !movie.trailerKey && "no trailer"].filter(Boolean);
    console.log(`  ${movie.title} (${movie.year})${missing.length ? `  [${missing.join(", ")}: run npm run seed first]` : ""}`);
  }
  const unknown = ids.filter((id) => !featured.some((m) => m.tmdbId === id));
  if (unknown.length > 0) console.log(`\nNot found in the database: ${unknown.join(", ")}`);

  await disconnectFromMongoDB();
};

run().catch(async (err) => {
  console.error("Failed:", err);
  await disconnectFromMongoDB();
  process.exit(1);
});
