// A sparse vector stores only the non-zero entries: feature name -> weight.
export type SparseVector = Map<string, number>;

const norm = (vector: SparseVector): number => {
  let sum = 0;
  for (const value of vector.values()) sum += value * value;
  return Math.sqrt(sum);
};

// cosine(A, B) = (A . B) / (|A| x |B|)   ->  0 = nothing in common, 1 = identical direction.
// All weights here are positive, so the result is always between 0 and 1.
export const cosine = (a: SparseVector, b: SparseVector): number => {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [key, value] of small) {
    const other = large.get(key);
    if (other !== undefined) dot += value * other;
  }
  const denominator = norm(a) * norm(b);
  return denominator === 0 ? 0 : dot / denominator;
};
