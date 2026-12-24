import { z } from "zod";
import { InteractionSchema } from "../types/interaction.type";

// A watch date can be today or earlier. One day of slack covers time zones ahead of the server.
const notInFuture = (date: string) => new Date(`${date}T00:00:00.000Z`).getTime() <= Date.now() + 24 * 60 * 60 * 1000;

// Send any combination of the fields. Examples:
//   { "liked": true }                                      heart a film
//   { "inWatchlist": false }                               remove from watchlist
//   { "rating": 4.5 }                                      rate it (this also logs it as watched)
//   { "rating": null }                                     remove the rating
//   { "watched": true, "watchedAt": "2026-12-20" }         log it, on a day (watchedAt is optional)
//   { "watched": false, "rating": null }                   remove it from the log
export const UpdateInteractionDTO = InteractionSchema.pick({
  inWatchlist: true,
  liked: true,
  rating: true,
  watched: true,
})
  .partial()
  .extend({
    watchedAt: z.iso
      .date("Date must look like 2026-12-20")
      .refine(notInFuture, "The watch date cannot be in the future")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one of: inWatchlist, liked, rating, watched",
  })
  .refine((data) => data.watchedAt === undefined || data.watched === true, {
    message: "watchedAt can only be sent together with watched: true",
    path: ["watchedAt"],
  });
export type UpdateInteractionDTO = z.infer<typeof UpdateInteractionDTO>;

export const MineQueryDTO = z.object({
  type: z.enum(["watchlist", "liked", "rated", "watched"]),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type MineQueryDTO = z.infer<typeof MineQueryDTO>;
