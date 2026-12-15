# data/

- `movies.json` : your real catalogue (200-250 films). Create it yourself; it is loaded with `npm run seed`.
- `movies.sample.json` : 3 PLACEHOLDER films, only for testing the seed script and the API. Delete them from the database once your real data is in.

Each movie follows `CreateMovieDTO` (see `src/dtos/movie.dto.ts`). Required: title, year, genres, language, director, synopsis.
Optional: titleNepali, cast, runtimeMinutes, tags, source ("tmdb" | "manual", default "manual"), tmdbId, posterUrl.
