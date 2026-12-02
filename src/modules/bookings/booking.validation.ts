import { z } from "zod";

const MAX_INT = 2147483647;

export const createBookingSchema = z.object({
  event_id: z
    .number({ error: "Event id is required and must be a number" })
    .int("Event id must be an integer")
    .min(1, "Event id must be a positive integer")
    .max(MAX_INT, "Event id is out of range"),
  tickets_booked: z
    .number({ error: "Tickets booked is required and must be a number" })
    .int("Tickets booked must be an integer")
    .min(1, "Must be at least 1")
    .max(MAX_INT, "Tickets booked is out of range"),
});
