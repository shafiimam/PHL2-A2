import { z } from "zod";

export const idParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "Id must be a positive integer")
    .refine((v) => Number(v) <= 2147483647, "Id is out of range"),
});
