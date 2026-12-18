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

  // The film index (vectors + IDF) is kept in memory and rebuilt at most this often, so a film that an
  // admin just added or edited shows up in recommendations within this time.
  indexTtlMs: 60_000,
};
