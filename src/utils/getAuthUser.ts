import type { Request } from "express";
import AppError from "./AppError.js";
import type { TAuthUser } from "../types/index.js";

// Returns the authenticated user attached by the auth middleware.
const getAuthUser = (req: Request): TAuthUser => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized access");
  }
  return req.user;
};

export default getAuthUser;
