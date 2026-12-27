import { z } from "zod";
import { GENRES } from "../configs/genres";
import { LANGUAGES } from "../configs/languages";

// No .default() here on purpose (see user.type.ts): defaults are added only where a movie is
// created (CreateMovieDTO) and in the Mongoose model, so partial updates never reset fields.
export const MovieSchema = z.object({
  // Roman letters, e.g. "Chhakka Panja". Searched by users and read by the recommender.
  title: z.string().trim().min(1, "Title is required"),
  // Devanagari, optional. Shown on the movie detail page only.
  titleNepali: z.string().trim().optional(),
  year: z
    .number()
    .int()
    .min(1900, "Year must be 1900 or later")
    .max(new Date().getFullYear() + 3, "Year is too far in the future"),
  genres: z
    .array(z.enum(GENRES))
    .min(1, "Pick at least one genre")
    .max(5, "At most 5 genres"),
  language: z.enum(LANGUAGES),
  director: z.string().trim().min(1, "Director is required"),
  cast: z.array(z.string().trim().min(1)).max(15, "At most 15 cast members"),
  runtimeMinutes: z.number().int().positive().optional(),
  // written in your own words
  synopsis: z.string().trim().min(1, "Synopsis is required"),
  // your own themes and moods, e.g. "migration", "village life"
  tags: z.array(z.string().trim().toLowerCase().min(1)).max(12, "At most 12 tags"),
  // Awards and recognition shown on the film page, one short line each, e.g.
  // "Un Certain Regard Jury Prize, Cannes 2026". Written by the admin, never invented by the system.
  accolades: z.array(z.string().trim().min(1).max(120, "Keep each line under 120 characters")).max(5, "At most 5 lines"),
  // where the record came from, for the thesis data-collection section
  source: z.enum(["tmdb", "manual"]),
  tmdbId: z.number().int().positive().optional(),
  posterUrl: z.string().trim().optional(),
  // Wide picture for the landing page hero (TMDB, 1280px). Optional.
  backdropUrl: z.string().trim().optional(),
  // YouTube video id of the trailer (only the 11 character id, never a full link). Optional.
  trailerKey: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{11}$/, "Trailer must be a YouTube video id (11 characters)")
    .optional(),
  // Shown in the landing page hero. Chosen by the admin.
  featured: z.boolean().optional(),
});

export type MovieType = z.infer<typeof MovieSchema>;
