import type { NextFunction, Request, Response } from "express";
import AppError from "../utils/AppError.js";
import type { TErrorDetail } from "../types/index.js";

type TErrorBody = {
  success: false;
  message: string;
  errors?: TErrorDetail[];
};

type TPgError = { code?: string };

const PG_UNIQUE_VIOLATION = "23505";
const PG_FOREIGN_KEY_VIOLATION = "23503";
const PG_CHECK_VIOLATION = "23514";
const PG_INVALID_TEXT = "22P02";

const isBodyParseError = (err: unknown): boolean =>
  typeof err === "object" &&
  err !== null &&
  (err as { type?: string }).type === "entity.parse.failed";

const resolveError = (err: unknown): { status: number; body: TErrorBody } => {
  if (err instanceof AppError) {
    const body: TErrorBody = { success: false, message: err.message };
    return {
      status: err.statusCode,
      body: err.errors ? { ...body, errors: err.errors } : body,
    };
  }

  if (isBodyParseError(err)) {
    return {
      status: 400,
      body: { success: false, message: "Invalid JSON in request body" },
    };
  }

  const code = (err as TPgError)?.code;
  if (code === PG_UNIQUE_VIOLATION) {
    return { status: 409, body: { success: false, message: "Resource already exists" } };
  }
  if (code === PG_FOREIGN_KEY_VIOLATION) {
    return { status: 400, body: { success: false, message: "Referenced resource does not exist" } };
  }
  if (code === PG_CHECK_VIOLATION || code === PG_INVALID_TEXT) {
    return { status: 400, body: { success: false, message: "Invalid input data" } };
  }

  return { status: 500, body: { success: false, message: "Internal Server Error" } };
};

const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const { status, body } = resolveError(err);
  if (status >= 500) {
    console.error(err);
  }
  res.status(status).json(body);
};

export default globalErrorHandler;
