import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

// All environment variables are validated once at startup.
// If anything is missing the server refuses to boot, instead of running with an unsafe default.
const EnvSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URL: z.string().min(1, "MONGODB_URL is required"),
  MONGODB_TEST_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CLIENT_URL: z.string().default("http://localhost:3000"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
