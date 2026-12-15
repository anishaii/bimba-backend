// Single source of truth for genres. Used by users (preferred genres) and by movies,
// so the recommender never has to deal with "Drama" vs "drama" vs "Dramas".
export const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Biographical",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Historical",
  "Horror",
  "Musical",
  "Mystery",
  "Political",
  "Romance",
  "Social",
  "Sports",
  "Thriller",
] as const;

export type Genre = (typeof GENRES)[number];

// How many genres a new user picks on the onboarding page.
export const ONBOARDING_GENRE_COUNT = 3;
