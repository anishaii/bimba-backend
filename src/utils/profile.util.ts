import { FEATURE_BLOCKS, RECOMMENDATION } from "../configs/recommendation";
import { UserState } from "../types/interaction.type";
import { FeatureBlocks } from "./similarity.util";
import { addScaled } from "./vector.util";

export interface ProfileEntry {
  blocks: FeatureBlocks;
  weight: number;
}

// How much one film says about the user's taste. Positive = "more like this", negative = "less like this".
//   rating:    (rating - 3)   so 5 stars = +2, 3 stars = 0, 1 star = -2
//   heart:     +1.5
//   watchlist: +0.5
// A film can have several, they add up (rated 5 and liked = +3.5).
export const interactionWeight = (state: UserState): number => {
  const { neutralRating, likeWeight, watchlistWeight } = RECOMMENDATION.profile;
  return (
    (state.rating === null ? 0 : state.rating - neutralRating) +
    (state.liked ? likeWeight : 0) +
    (state.inWatchlist ? watchlistWeight : 0)
  );
};

// The taste profile: every film the user touched, added up block by block and scaled by its weight.
// The genres picked at onboarding are added as pretend likes, so a brand-new user already has a profile.
// Returns null when there is nothing to build from (no activity and no picked genres).
export const buildProfile = (entries: ProfileEntry[], preferredGenres: string[]): FeatureBlocks | null => {
  const profile = Object.fromEntries(FEATURE_BLOCKS.map((block) => [block, new Map()])) as unknown as FeatureBlocks;
  let contributions = 0;

  for (const { blocks, weight } of entries) {
    if (weight === 0) continue;
    for (const block of FEATURE_BLOCKS) addScaled(profile[block], blocks[block], weight);
    contributions++;
  }
  for (const genre of preferredGenres) {
    profile.genres.set(genre, (profile.genres.get(genre) ?? 0) + RECOMMENDATION.profile.preferredGenreWeight);
    contributions++;
  }
  return contributions === 0 ? null : profile;
};
