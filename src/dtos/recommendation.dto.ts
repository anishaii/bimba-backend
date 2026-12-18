import { z } from "zod";
import { RECOMMENDATION } from "../configs/recommendation";

export const SimilarQueryDTO = z.object({
  limit: z.coerce.number().int().min(1).max(RECOMMENDATION.similarMaxLimit).default(RECOMMENDATION.similarDefaultLimit),
});
export type SimilarQueryDTO = z.infer<typeof SimilarQueryDTO>;

export const ForMeQueryDTO = z.object({
  limit: z.coerce.number().int().min(1).max(RECOMMENDATION.forMeMaxLimit).default(RECOMMENDATION.forMeDefaultLimit),
});
export type ForMeQueryDTO = z.infer<typeof ForMeQueryDTO>;
