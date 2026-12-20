import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) =>
          value.startsWith("postgresql://") || value.startsWith("postgres://"),
        "DATABASE_URL must be a PostgreSQL connection URL",
      ),

    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),

    FRONTEND_URL: z.string().url().default("http://localhost:3000"),

    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    RAZORPAY_KEY_ID: z.string().trim().min(1).optional(),

    RAZORPAY_KEY_SECRET: z.string().trim().min(1).optional(),

    RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
  })
  .refine(
    (values) =>
      Boolean(values.RAZORPAY_KEY_ID) === Boolean(values.RAZORPAY_KEY_SECRET),
    {
      message:
        "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured together.",
      path: ["RAZORPAY_KEY_SECRET"],
    },
  )
  .refine(
    (values) =>
      !values.RAZORPAY_KEY_ID || values.RAZORPAY_KEY_ID.startsWith("rzp_test_"),
    {
      message:
        "Only Razorpay test-mode API keys are permitted during this integration phase.",
      path: ["RAZORPAY_KEY_ID"],
    },
  );

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");

  for (const issue of parsedEnv.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }

  throw new Error("OpsPulse backend environment validation failed.");
}

export const env = parsedEnv.data;
