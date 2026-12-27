import { normaliseName, splitDirectors } from "./similarity.util";

// The few film fields the variety check needs (an IMovie fits this, so is easy to test).
export interface VarietyFilm {
  title: string;
  genres: string[];
  director: string;
  language: string;
}

// How varied one list of films is.
export interface ListVariety {
  size: number;
  genres: number; // different genre labels in the list
  directors: number; // different directors in the list
  languages: number; // different film languages in the list
  topGenreShare: number; // share of films that carry the single most common genre (0 to 1, lower is more varied)
  nonNepaliShare: number; // share of films whose language is not Nepali
  acclaimedShare: number | null; // share of films on the "acclaimed" list (null when no list was given)
}

const directorsOf = (film: VarietyFilm): string[] => splitDirectors(film.director);

export const listVariety = (films: VarietyFilm[], acclaimedTitles?: Set<string>): ListVariety => {
  const size = films.length;
  if (size === 0) {
    return { size, genres: 0, directors: 0, languages: 0, topGenreShare: 0, nonNepaliShare: 0, acclaimedShare: null };
  }

  const genreCount = new Map<string, number>();
  const directors = new Set<string>();
  const languages = new Set<string>();
  let nonNepali = 0;
  let acclaimed = 0;

  for (const film of films) {
    for (const genre of new Set(film.genres)) genreCount.set(genre, (genreCount.get(genre) ?? 0) + 1);
    for (const name of directorsOf(film)) directors.add(name);
    languages.add(film.language);
    if (film.language !== "Nepali") nonNepali += 1;
    if (acclaimedTitles?.has(normaliseName(film.title))) acclaimed += 1;
  }

  return {
    size,
    genres: genreCount.size,
    directors: directors.size,
    languages: languages.size,
    topGenreShare: Math.max(0, ...genreCount.values()) / size,
    nonNepaliShare: nonNepali / size,
    acclaimedShare: acclaimedTitles ? acclaimed / size : null,
  };
};

export interface VarietySummary {
  lists: number;
  genres: number;
  directors: number;
  languages: number;
  topGenreShare: number;
  nonNepaliShare: number;
  acclaimedShare: number | null;
  // different films that appeared in at least one list, as a share of the whole catalogue
  catalogueCoverage: number;
}

const mean = (values: number[]) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

// Averages over many lists (one per user, or one per taste profile).
export const summarise = (
  results: ListVariety[],
  filmIdsInLists: Set<string>,
  catalogueSize: number,
): VarietySummary => ({
  lists: results.length,
  genres: mean(results.map((r) => r.genres)),
  directors: mean(results.map((r) => r.directors)),
  languages: mean(results.map((r) => r.languages)),
  topGenreShare: mean(results.map((r) => r.topGenreShare)),
  nonNepaliShare: mean(results.map((r) => r.nonNepaliShare)),
  acclaimedShare: results.some((r) => r.acclaimedShare === null)
    ? null
    : mean(results.map((r) => r.acclaimedShare as number)),
  catalogueCoverage: catalogueSize === 0 ? 0 : filmIdsInLists.size / catalogueSize,
});
