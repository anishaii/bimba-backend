import { z } from "zod";

// One record per user + movie holding everything the user did with that film.
// No .default() here on purpose (see user.type.ts); defaults live in the model.
export const InteractionSchema = z.object({
  userId: z.string().min(1, "User is required"),
  movieId: z.string().min(1, "Movie is required"),
  // the bookmark
  inWatchlist: z.boolean(),
  // the heart
  liked: z.boolean(),
  // the film was logged as watched (rating a film also counts, see toUserState)
  watched: z.boolean(),
  // the day it was watched; null until the film is logged
  watchedAt: z.date().nullable(),
  // half-star steps from 0.5 to 5; null means "no rating" (or rating removed)
  rating: z
    .number()
    .min(0.5, "Rating must be at least 0.5")
    .max(5, "Rating must be at most 5")
    .multipleOf(0.5, "Rating must be in steps of 0.5")
    .nullable(),
});

export type InteractionType = z.infer<typeof InteractionSchema>;

// What the frontend needs to draw the heart, bookmark and stars on a movie card.
export interface UserState {
  inWatchlist: boolean;
  liked: boolean;
  rating: number | null;
  // logged as watched, or rated (a rated film has obviously been watched)
  watched: boolean;
  // ISO date of the day it was watched, null when not watched
  watchedAt: string | null;
}

export const EMPTY_STATE: UserState = {
  inWatchlist: false,
  liked: false,
  rating: null,
  watched: false,
  watchedAt: null,
};
