import { z } from "zod";
import { USER_ROLES } from "../../types/index.js";

export const signupSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(1, "Name is required").max(255),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .pipe(z.email("Invalid email address").max(255)),
  password: z
    .string({ error: "Password is required" })
    .min(6, "Password must be at least 6 characters")
    .max(72, "Password must be at most 72 characters"),
  role: z
    .enum(USER_ROLES, { error: "Role must be either attendee or organizer" })
    .default("attendee"),
});

export const loginSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .pipe(z.email("Invalid email address")),
  password: z.string({ error: "Password is required" }).min(1, "Password is required"),
});
