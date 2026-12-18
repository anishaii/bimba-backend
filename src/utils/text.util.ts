// Plain English stop words and film-writing filler that say nothing about a film's content.
const STOP_WORDS = new Set(
  (
    "a about above after again against all also am an and any are as at be because been before being below " +
    "between both but by can could did do does doing down during each few for from further had has have having " +
    "he her here hers herself him himself his how i if in into is it its itself just me more most my myself no " +
    "nor not now of off on once only or other our ours ourselves out over own same she should so some such than " +
    "that the their theirs them themselves then there these they this those through to too under until up very " +
    "was we were what when where which while who whom why will with would you your yours yourself yourselves " +
    "one two three new back get gets got goes going make makes made take takes taken however " +
    "film films movie movies story stories follows following tells told"
  ).split(" "),
);

// Lower-cases, keeps only English letters, drops short words and stop words.
// (Devanagari text is ignored on purpose: the synopsis signal uses English text only.)
export const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
