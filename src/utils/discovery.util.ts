// For a user with no activity and no picked genres there is nothing to personalise from. Showing the
// "most popular" films would keep pushing the already-famous ones, so instead we show a mix: films from
// every era, with no genre taking over. The order changes every day (the seed), but is stable within a day.

export interface DiscoveryItem {
  id: string;
  year: number;
  genres: string[];
}

const ERA_STARTS = [0, 2000, 2010, 2020];
const MAX_PER_GENRE = 2;

const eraIndex = (year: number) => ERA_STARTS.filter((start) => year >= start).length - 1;

// small stable string hash (FNV-1a). Also used to break ties in "recommended for you" the same way.
export const stableHash = (text: string): number => {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
};

export const discoveryMix = <T extends DiscoveryItem>(items: T[], limit: number, seed: string): T[] => {
  const buckets: T[][] = ERA_STARTS.map(() => []);
  for (const item of items) buckets[eraIndex(item.year)].push(item);
  for (const bucket of buckets) bucket.sort((a, b) => stableHash(a.id + seed) - stableHash(b.id + seed));

  const result: T[] = [];
  const genreCount = new Map<string, number>();

  // one film from each era in turn, skipping a film whose main genre already has enough
  while (result.length < limit && buckets.some((bucket) => bucket.length > 0)) {
    for (const bucket of buckets) {
      if (bucket.length === 0 || result.length >= limit) continue;
      let position = bucket.findIndex((item) => (genreCount.get(item.genres[0]) ?? 0) < MAX_PER_GENRE);
      if (position === -1) position = 0;
      const [item] = bucket.splice(position, 1);
      result.push(item);
      genreCount.set(item.genres[0], (genreCount.get(item.genres[0]) ?? 0) + 1);
    }
  }
  return result;
};
