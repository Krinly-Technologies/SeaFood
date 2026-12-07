import { z } from "zod";

import { indianPhone, optionalText } from "./common";

export const signInSchema = z.object({
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  // No complexity rules on sign-in: the stored password already met them at
  // signup, and echoing rules here only helps someone guessing.
  password: z.string().min(1, { error: "Enter your password" }),
  next: optionalText(256),
});

// Mirrors the Supabase project's password policy (10+ chars, mixed case + digits).
const strongPassword = z
  .string()
  .min(10, { error: "Use at least 10 characters" })
  .max(72, { error: "Cannot exceed 72 characters" })
  .regex(/[a-z]/, { error: "Include a lowercase letter" })
  .regex(/[A-Z]/, { error: "Include an uppercase letter" })
  .regex(/[0-9]/, { error: "Include a number" });

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your name" }).max(120),
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  password: strongPassword,
  // Delivery contact number. Never treated as a verified identity — no paid SMS OTP.
  phone: indianPhone.optional().or(z.literal("").transform(() => undefined)),
});

export const requestPasswordResetSchema = z.object({
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
});

export const updatePasswordSchema = z
  .object({
    password: strongPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const verifyTotpSchema = z.object({
  factorId: z.uuid({ error: "Missing factor" }),
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, { error: "Enter the 6-digit code" }),
});
