import { z } from "zod";
import { InteractionSchema } from "../types/interaction.type";

// Send any combination of the three fields. Examples:
//   { "liked": true }                heart a film
//   { "inWatchlist": false }         remove from watchlist
//   { "rating": 4.5 }                rate it
//   { "rating": null }               remove the rating
export const UpdateInteractionDTO = InteractionSchema.pick({
  inWatchlist: true,
  liked: true,
  rating: true,
})
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one of: inWatchlist, liked, rating",
  });
export type UpdateInteractionDTO = z.infer<typeof UpdateInteractionDTO>;

export const MineQueryDTO = z.object({
  type: z.enum(["watchlist", "liked", "rated"]),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type MineQueryDTO = z.infer<typeof MineQueryDTO>;
