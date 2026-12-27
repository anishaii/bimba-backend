import { z } from "zod";
import { MovieSchema } from "../types/movie.type";
import { GENRES } from "../configs/genres";
import { LANGUAGES } from "../configs/languages";

// Create: arrays and source get sensible defaults when omitted.
export const CreateMovieDTO = MovieSchema.extend({
  cast: MovieSchema.shape.cast.default([]),
  tags: MovieSchema.shape.tags.default([]),
  accolades: MovieSchema.shape.accolades.default([]),
  source: MovieSchema.shape.source.default("manual"),
});
export type CreateMovieDTO = z.infer<typeof CreateMovieDTO>;

// Update: every field optional and NO defaults, so only what is sent gets changed.
// An empty trailer ("") is accepted here and means "remove the trailer" (the admin form clears it that way).
export const UpdateMovieDTO = MovieSchema.partial().extend({
  trailerKey: z.union([z.literal(""), MovieSchema.shape.trailerKey]).optional(),
});
export type UpdateMovieDTO = z.infer<typeof UpdateMovieDTO>;

// Query strings arrive as text, and empty values (?year=) should mean "not set".
const emptyToUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema);

export const MovieQueryDTO = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: emptyToUndefined(z.string().trim().optional()),
  genre: emptyToUndefined(z.enum(GENRES).optional()),
  year: emptyToUndefined(z.coerce.number().int().optional()),
  language: emptyToUndefined(z.enum(LANGUAGES).optional()),
  sort: z.enum(["newest", "oldest", "title"]).default("newest"),
  // ?featured=true returns only the films chosen for the landing page hero
  featured: emptyToUndefined(z.literal("true").optional()),
});
export type MovieQueryDTO = z.infer<typeof MovieQueryDTO>;
