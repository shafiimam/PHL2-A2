import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import config from "../config/index.js";
import { pool } from "../db/index.js";
import AppError from "../utils/AppError.js";
import { USER_ROLES, type Role } from "../types/index.js";

const BEARER_PREFIX = /^Bearer\s+/i;

const extractToken = (header: string | undefined): string | null => {
  if (!header) return null;
  const token = header.trim().replace(BEARER_PREFIX, "").trim();
  return token.length > 0 ? token : null;
};

const isRole = (value: unknown): value is Role =>
  typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);

const verifyToken = (token: string): { id: number; role: Role } => {
  let decoded: string | JwtPayload;
  try {
    decoded = jwt.verify(token, config.jwt_secret);
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  if (
    typeof decoded !== "object" ||
    !Number.isInteger(decoded.id) ||
    !isRole(decoded.role)
  ) {
    throw new AppError(401, "Invalid token payload");
  }
  return { id: decoded.id as number, role: decoded.role };
};

/**
 * Verifies the JWT in the Authorization header (`Bearer <token>` or `<token>`),
 * attaches `{ id, role }` to `req.user`, and optionally restricts by role.
 */
const auth = (...roles: Role[]) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = extractToken(req.headers.authorization);
    if (!token) {
      throw new AppError(401, "Unauthorized access: token missing");
    }

    const payload = verifyToken(token);

    const result = await pool.query(`SELECT id FROM users WHERE id = $1`, [
      payload.id,
    ]);
    if (result.rowCount === 0) {
      throw new AppError(401, "Unauthorized access: user no longer exists");
    }

    if (roles.length > 0 && !roles.includes(payload.role)) {
      throw new AppError(403, "Forbidden: insufficient permissions");
    }

    req.user = payload;
    next();
  };
};

export default auth;
