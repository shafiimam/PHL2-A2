export type Role = "attendee" | "organizer";

export const USER_ROLE = {
  attendee: "attendee",
  organizer: "organizer",
} as const;

export const USER_ROLES = [USER_ROLE.attendee, USER_ROLE.organizer] as const;

export type TAuthUser = {
  id: number;
  role: Role;
};

// Extends Express's Request with `user` (set by the auth middleware).
declare global {
  namespace Express {
    interface Request {
      user?: TAuthUser;
    }
  }
}

export type TErrorDetail = {
  field: string;
  message: string;
};
