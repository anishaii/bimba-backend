import { z } from "zod";
import { GENRES, ONBOARDING_GENRE_COUNT } from "../configs/genres";

// NOTE: no .default() in this schema on purpose. In Zod 4, .partial() still applies defaults,
// which would silently reset fields (e.g. preferredGenres) on every partial update.
// Defaults live in the Mongoose model instead.
export const UserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be at most 20 characters")
    .regex(/^[a-z0-9_]+$/, "Username can only contain letters, numbers and underscores"),
  email: z.email("Invalid email address").trim().toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters long"),
  role: z.enum(["admin", "user"]),
  imageUrl: z.string().optional(),
  // chosen on the onboarding page right after the first registration
  preferredGenres: z.array(z.enum(GENRES)).max(ONBOARDING_GENRE_COUNT),
  // false until the user has finished (or skipped) the genre-picking page
  onboardingCompleted: z.boolean(),
});

export type UserType = z.infer<typeof UserSchema>;
