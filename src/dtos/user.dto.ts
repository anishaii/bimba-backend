import { z } from "zod";
import { UserSchema } from "../types/user.type";
import { GENRES, ONBOARDING_GENRE_COUNT } from "../configs/genres";

const hasDuplicates = (items: string[]) => new Set(items).size !== items.length;

// Exactly N different genres.
const GenrePickSchema = z
  .array(z.enum(GENRES))
  .length(ONBOARDING_GENRE_COUNT, `Please pick exactly ${ONBOARDING_GENRE_COUNT} genres`)
  .refine((genres) => !hasDuplicates(genres), "Genres must all be different");

// Register: only these three fields. Role, genres and onboarding state can never come from the client.
export const RegisterUserDTO = UserSchema.pick({
  username: true,
  email: true,
  password: true,
});
export type RegisterUserDTO = z.infer<typeof RegisterUserDTO>;

export const LoginUserDTO = UserSchema.pick({ email: true }).extend({
  // login only checks that a password was sent; the length rule applies when it is created
  password: z.string().min(1, "Password is required"),
});
export type LoginUserDTO = z.infer<typeof LoginUserDTO>;

// Onboarding page: pick exactly 3 genres, or skip.
export const OnboardingDTO = z
  .object({
    preferredGenres: z.array(z.enum(GENRES)).default([]),
    skip: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.skip) return;
    if (data.preferredGenres.length !== ONBOARDING_GENRE_COUNT) {
      ctx.addIssue({
        code: "custom",
        path: ["preferredGenres"],
        message: `Please pick exactly ${ONBOARDING_GENRE_COUNT} genres`,
      });
    } else if (hasDuplicates(data.preferredGenres)) {
      ctx.addIssue({
        code: "custom",
        path: ["preferredGenres"],
        message: "Genres must all be different",
      });
    }
  });
export type OnboardingDTO = z.infer<typeof OnboardingDTO>;

// Profile update: only these fields can change, all optional (no defaults, so nothing gets reset).
export const UpdateProfileDTO = UserSchema.pick({
  username: true,
  imageUrl: true,
})
  .partial()
  .extend({ preferredGenres: GenrePickSchema.optional() });
export type UpdateProfileDTO = z.infer<typeof UpdateProfileDTO>;

export const ChangePasswordDTO = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters long"),
    confirmPassword: z.string().min(1, "Please confirm the new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and confirm password must match",
    path: ["confirmPassword"],
  });
export type ChangePasswordDTO = z.infer<typeof ChangePasswordDTO>;
