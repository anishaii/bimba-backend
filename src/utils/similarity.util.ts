import { FEATURE_BLOCKS, FeatureBlock, RECOMMENDATION } from "../configs/recommendation";
import { tokenize } from "./text.util";
import { SparseVector, cosine } from "./vector.util";

// The only things the recommender knows about a film.
export interface FeatureInput {
  id: string;
  title: string;
  genres: string[];
  director: string;
  cast: string[];
  tags: string[];
  synopsis: string;
}

export type FeatureBlocks = Record<FeatureBlock, SparseVector>;
export type BlockScores = Partial<Record<FeatureBlock, number>>;

export const normaliseName = (name: string): string => name.toLowerCase().replace(/\s+/g, " ").trim();

// "A, B" or "A & B" means several directors
export const splitDirectors = (director: string): string[] =>
  director.split(/,|&|\band\b/i).map(normaliseName).filter(Boolean);

// A yes/no block (genres, director, cast, tags): every item has weight 1.
// Cosine of two such blocks = shared items / sqrt(items in A x items in B).
const toBinary = (items: string[]): SparseVector => new Map(items.filter(Boolean).map((item) => [item, 1]));

// Roman-numeral sequel markers ("Part III") are not part of a series name.
const titleWords = (title: string): string[] => tokenize(title).filter((word) => !/^[ivx]+$/.test(word));

// Turns every film into six blocks of numbers. The synopsis and title blocks are TF-IDF:
//   tf  = 1 + ln(how often the word appears in this text)
//   idf = ln((N + 1) / (films containing the word + 1)) + 1     (rare words count for more)
export const buildFeatureIndex = (inputs: FeatureInput[]): Map<string, FeatureBlocks> => {
  const tokensById = new Map<string, string[]>();
  const documentFrequency = new Map<string, number>();
  let usableDocuments = 0;

  for (const input of inputs) {
    const tokens = tokenize(input.synopsis);
    // too little text to compare: this film simply gets no synopsis block
    if (tokens.length < RECOMMENDATION.minSynopsisWords) continue;
    tokensById.set(input.id, tokens);
    usableDocuments++;
    for (const term of new Set(tokens)) documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
  }

  const idf = (term: string) => Math.log((usableDocuments + 1) / ((documentFrequency.get(term) ?? 0) + 1)) + 1;

  // title words: the same idea, counted over the titles of all films
  const titleFrequency = new Map<string, number>();
  for (const input of inputs) {
    for (const word of new Set(titleWords(input.title))) titleFrequency.set(word, (titleFrequency.get(word) ?? 0) + 1);
  }
  const titleIdf = (word: string) => Math.log((inputs.length + 1) / ((titleFrequency.get(word) ?? 0) + 1)) + 1;

  const index = new Map<string, FeatureBlocks>();
  for (const input of inputs) {
    const synopsis: SparseVector = new Map();
    const tokens = tokensById.get(input.id);
    if (tokens) {
      const counts = new Map<string, number>();
      for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
      for (const [term, count] of counts) synopsis.set(term, (1 + Math.log(count)) * idf(term));
    }

    const title: SparseVector = new Map();
    for (const word of new Set(titleWords(input.title))) title.set(word, titleIdf(word));

    index.set(input.id, {
      genres: toBinary(input.genres),
      tags: toBinary(input.tags.map(normaliseName)),
      director: toBinary(splitDirectors(input.director)),
      cast: toBinary(input.cast.map(normaliseName)),
      synopsis,
      title,
    });
  }
  return index;
};

// Weighted average of the per-block cosine scores. A block that is empty for either film (for example
// no tags written yet) is skipped and the remaining weights are re-balanced, so missing data is never
// counted as "not similar".
export const blendedSimilarity = (
  a: FeatureBlocks,
  b: FeatureBlocks,
  weights: Record<FeatureBlock, number> = RECOMMENDATION.weights,
): { score: number; blocks: BlockScores } => {
  let weighted = 0;
  let usedWeight = 0;
  const blocks: BlockScores = {};

  for (const block of FEATURE_BLOCKS) {
    if (a[block].size === 0 || b[block].size === 0) continue;
    const score = cosine(a[block], b[block]);
    blocks[block] = score;
    weighted += weights[block] * score;
    usedWeight += weights[block];
  }
  return { score: usedWeight === 0 ? 0 : weighted / usedWeight, blocks };
};

// items of `candidate` that also appear in `source`, compared ignoring case and spacing
export const sharedNames = (source: string[], candidate: string[]): string[] => {
  const wanted = new Set(source.map(normaliseName));
  return candidate.filter((name) => wanted.has(normaliseName(name)));
};
