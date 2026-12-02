import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import AppError from "../utils/AppError.js";

type TRequestPart = "body" | "params" | "query";

/**
 * Validates one part of the request against a Zod schema.
 * Parsed (sanitised) body replaces req.body; params/query are checked only,
 * since Express 5 exposes req.query as a getter.
 */
const validateRequest = (schema: ZodType, part: TRequestPart = "body") => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const input: unknown = part === "body" ? (req.body ?? {}) : req[part];
    const result = schema.safeParse(input);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join(".") : part,
        message: issue.message,
      }));
      throw new AppError(400, "Validation Error", errors);
    }

    if (part === "body") {
      req.body = result.data;
    }
    next();
  };
};

export default validateRequest;
