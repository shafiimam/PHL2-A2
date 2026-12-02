import bcrypt from "bcrypt";
import jwt, { type SignOptions } from "jsonwebtoken";
import { pool } from "../../db/index.js";
import config from "../../config/index.js";
import AppError from "../../utils/AppError.js";
import type { ILoginPayload, IPublicUser, ISignupPayload } from "./auth.interface.js";

const INVALID_CREDENTIALS = "Invalid email or password";

const signupUserIntoDB = async (payload: ISignupPayload): Promise<IPublicUser> => {
  const { name, email, password, role } = payload;

  const existing = await pool.query(`SELECT id FROM users WHERE email = $1`, [email]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new AppError(409, "Email is already registered");
  }

  const hashedPassword = await bcrypt.hash(password, config.bcrypt_salt_rounds);

  const result = await pool.query<IPublicUser>(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, $4)
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name, email, hashedPassword, role],
  );

  return result.rows[0] as IPublicUser;
};

const loginUserIntoDB = async (payload: ILoginPayload) => {
  const { email, password } = payload;

  const result = await pool.query(
    `SELECT id, name, email, password, role FROM users WHERE email = $1`,
    [email],
  );
  const user = result.rows[0];
  if (!user) {
    throw new AppError(401, INVALID_CREDENTIALS);
  }

  const isPasswordMatched = await bcrypt.compare(password, user.password);
  if (!isPasswordMatched) {
    throw new AppError(401, INVALID_CREDENTIALS);
  }

  const token = jwt.sign({ id: user.id, role: user.role }, config.jwt_secret, {
    expiresIn: config.jwt_expires_in as SignOptions["expiresIn"],
  } as SignOptions);

  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
};

export const authService = {
  signupUserIntoDB,
  loginUserIntoDB,
};
