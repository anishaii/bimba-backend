import { z } from "zod";

// Turns a Zod error into one clean line the frontend can show in a toast:
//   "rating: Rating must be at most 5"
//   "email: Invalid email address; password: Password must be at least 8 characters long"
export const formatZodError = (error: z.ZodError): string =>
  error.issues
    .map((issue) => {
      const field = issue.path.join(".");
      return field ? `${field}: ${issue.message}` : issue.message;
    })
    .join("; ");
