import { z } from "zod";

const MAX_PRICE = 99999999.99;
const MAX_SEATS = 1000000;

const requiredText = (field: string, max = 255) =>
  z
    .string({ error: `${field} is required and must be a string` })
    .trim()
    .min(1, `${field} cannot be empty`)
    .max(max, `${field} must be at most ${max} characters`);

const eventFields = {
  title: requiredText("Title"),
  description: requiredText("Description", 10000),
  category: requiredText("Category", 100),
  date: z
    .string({ error: "Date is required and must be a string" })
    .trim()
    .refine((v) => v.length > 0 && !Number.isNaN(Date.parse(v)), "Date must be a valid date-time"),
  location: requiredText("Location"),
  total_seats: z
    .number({ error: "Total seats must be a number" })
    .int("Total seats must be an integer")
    .min(1, "Total seats must be greater than 0")
    .max(MAX_SEATS, `Total seats must be at most ${MAX_SEATS}`),
  price: z
    .number({ error: "Price must be a number" })
    .min(0, "Price must be 0 or greater")
    .max(MAX_PRICE, "Price is too large")
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, "Price can have at most 2 decimal places"),
};

export const createEventSchema = z.object(eventFields);

export const updateEventSchema = z
  .object(eventFields)
  .partial()
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one updatable field must be provided",
  });
