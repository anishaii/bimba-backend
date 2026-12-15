// Escapes user input so it can be safely used inside a MongoDB $regex search.
export const escapeRegex = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
