import { z } from "zod";

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const updateOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Organization name must contain at least 2 characters.")
      .max(120, "Organization name cannot exceed 120 characters.")
      .optional(),

    currencyCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, "Currency must be a three-letter code.")
      .transform((value) => value.toUpperCase())
      .optional(),

    timezone: z
      .string()
      .trim()
      .min(1, "Timezone is required.")
      .max(100, "Timezone cannot exceed 100 characters.")
      .refine(isValidTimezone, "Enter a valid IANA timezone.")
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one organization setting must be provided.",
  });

export type UpdateOrganizationInput = z.infer<
  typeof updateOrganizationSchema
>;
