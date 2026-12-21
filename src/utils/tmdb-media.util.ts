// Picks the best backdrop picture and trailer out of what TMDB returns for one film.
// Pure functions (no network, no database) so they are easy to check on their own.

export interface TmdbImage {
  file_path: string;
  iso_639_1: string | null; // language written on the picture, null means no text on it
  width: number;
  vote_average: number;
}

export interface TmdbVideo {
  key: string;
  site: string;
  type: string;
  official: boolean;
  iso_639_1: string;
  published_at?: string;
}

export const BACKDROP_URL = "https://image.tmdb.org/t/p/w1280";
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const PREFERRED_VIDEO_LANGUAGES = ["ne", "en", "hi"];

// Best backdrop: pictures without text first (the hero puts its own text on top), then the
// highest community vote, then the widest one.
export const pickBackdrop = (images: TmdbImage[] | undefined, fallbackPath?: string | null): string | undefined => {
  const best = [...(images ?? [])].sort((a, b) => {
    const textA = a.iso_639_1 === null ? 0 : 1;
    const textB = b.iso_639_1 === null ? 0 : 1;
    return textA - textB || b.vote_average - a.vote_average || b.width - a.width;
  })[0];
  const path = best?.file_path ?? fallbackPath ?? undefined;
  return path ? `${BACKDROP_URL}${path}` : undefined;
};

// Best trailer: only real YouTube trailers (not teasers or clips), official ones first,
// then Nepali / English / Hindi, then the newest.
export const pickTrailer = (videos: TmdbVideo[] | undefined): string | undefined => {
  const rank = (lang: string) => {
    const index = PREFERRED_VIDEO_LANGUAGES.indexOf(lang);
    return index === -1 ? PREFERRED_VIDEO_LANGUAGES.length : index;
  };
  const best = (videos ?? [])
    .filter((v) => v.site === "YouTube" && v.type === "Trailer" && YOUTUBE_ID.test(v.key))
    .sort(
      (a, b) =>
        Number(b.official) - Number(a.official) ||
        rank(a.iso_639_1) - rank(b.iso_639_1) ||
        (b.published_at ?? "").localeCompare(a.published_at ?? ""),
    )[0];
  return best?.key;
};
