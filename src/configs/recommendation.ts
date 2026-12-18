// Everything you can tune in the recommender lives here, so the algorithm itself never needs editing.
// Each film is described by six "feature blocks". The final similarity is a weighted average of the
// cosine similarity of each block. Change the weights, then compare results (good for the thesis).
export const FEATURE_BLOCKS = ["genres", "tags", "director", "cast", "synopsis", "title"] as const;
export type FeatureBlock = (typeof FEATURE_BLOCKS)[number];

export const RECOMMENDATION = {
  // Starting hypothesis: genre says most about taste, cast the least. Test other settings and report.
  weights: {
    genres: 3,
    tags: 2,
    director: 2,
    cast: 1,
    synopsis: 1,
    // Series and franchises share rare title words (Chhakka Panja 1-4, Loot 1-2), which nothing else
    // in a film's data says. Added after testing showed sequels ranking below unrelated comedies.
    title: 2,
  } satisfies Record<FeatureBlock, number>,

  // A synopsis with fewer meaningful words than this is ignored for that film (too little to compare).
  minSynopsisWords: 8,

  // "Similar films" list size
  similarDefaultLimit: 10,
  similarMaxLimit: 30,

  // "Recommended for you": how a user's actions become a taste profile. Each film the user touched
  // adds its feature blocks to the profile, multiplied by a weight built from what they did.
  profile: {
    // A rating of 3 says nothing. Above it pulls the profile toward the film, below it pushes away
    // (5 stars = +2, 4 = +1, 3 = 0, 2 = -1, 1 = -2).
    neutralRating: 3,
    likeWeight: 1.5,
    watchlistWeight: 0.5,
    // Each genre picked at onboarding counts like this. It fades by itself as real activity builds up.
    preferredGenreWeight: 2,
  },
  // A "Because you liked X" reason is only shown when X is at least this similar to the film.
  becauseMinScore: 0.25,
  forMeDefaultLimit: 20,
  forMeMaxLimit: 50,

  // The film index (vectors + IDF) is kept in memory and rebuilt at most this often, so a film that an
  // admin just added or edited shows up in recommendations within this time.
  indexTtlMs: 60_000,
};
