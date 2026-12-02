import type { PoolClient } from "pg";
import { pool } from "../../db/index.js";
import { withTransaction } from "../../db/transaction.js";
import AppError from "../../utils/AppError.js";
import type { TAuthUser } from "../../types/index.js";
import type { ICreateEventPayload, IEvent, IUpdateEventPayload } from "./event.interface.js";

const EVENT_COLUMNS = `
  id, title, description, category, date, location,
  total_seats, available_seats, price, organizer_id, created_at, updated_at
`;

// Whitelist of columns that may appear in a dynamic UPDATE ... SET clause.
const UPDATABLE_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price",
] as const;

const createEventIntoDB = async (
  payload: ICreateEventPayload,
  organizerId: number,
): Promise<IEvent> => {
  const { title, description, category, date, location, total_seats, price } = payload;

  const result = await pool.query<IEvent>(
    `
    INSERT INTO events
      (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING ${EVENT_COLUMNS}
    `,
    [title, description, category, date, location, total_seats, price, organizerId],
  );

  return result.rows[0] as IEvent;
};

const getAllEventsFromDB = async (search?: string): Promise<IEvent[]> => {
  const term = search?.trim();

  if (!term) {
    const result = await pool.query<IEvent>(
      `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC, id DESC`,
    );
    return result.rows;
  }

  const result = await pool.query<IEvent>(
    `
    SELECT ${EVENT_COLUMNS} FROM events
    WHERE title ILIKE $1 OR description ILIKE $1
    ORDER BY created_at DESC, id DESC
    `,
    [`%${term}%`],
  );
  return result.rows;
};

const getSingleEventFromDB = async (id: number) => {
  const result = await pool.query(
    `
    SELECT e.id, e.title, e.description, e.category, e.date, e.location,
           e.total_seats, e.available_seats, e.price, e.organizer_id,
           e.created_at, e.updated_at,
           u.name AS organizer_name, u.email AS organizer_email
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE e.id = $1
    `,
    [id],
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(404, "Event not found");
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    date: row.date,
    location: row.location,
    total_seats: row.total_seats,
    available_seats: row.available_seats,
    price: row.price,
    organizer_id: row.organizer_id,
    organizer: {
      id: row.organizer_id,
      name: row.organizer_name,
      email: row.organizer_email,
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

/** Locks the event row and ensures it exists (404) and belongs to the user (403). */
const findOwnedEventForUpdate = async (
  client: PoolClient,
  id: number,
  user: TAuthUser,
): Promise<IEvent> => {
  const result = await client.query<IEvent>(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const event = result.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== user.id) {
    throw new AppError(403, "Forbidden: you can only modify your own events");
  }
  return event;
};

const countSoldTickets = async (client: PoolClient, eventId: number): Promise<number> => {
  const result = await client.query<{ sold: number }>(
    `
    SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
    FROM bookings
    WHERE event_id = $1 AND status = 'confirmed'
    `,
    [eventId],
  );
  return result.rows[0]?.sold ?? 0;
};

/** Builds a parameterized SET clause from whitelisted fields only. */
const buildUpdateSet = (payload: IUpdateEventPayload, availableSeats: number | null) => {
  const setClauses: string[] = [];
  const values: unknown[] = [];

  for (const field of UPDATABLE_FIELDS) {
    const value = payload[field];
    if (value !== undefined) {
      values.push(value);
      setClauses.push(`${field} = $${values.length}`);
    }
  }

  if (availableSeats !== null) {
    values.push(availableSeats);
    setClauses.push(`available_seats = $${values.length}`);
  }

  setClauses.push("updated_at = NOW()");
  return { setClauses, values };
};

const updateEventIntoDB = async (
  id: number,
  payload: IUpdateEventPayload,
  user: TAuthUser,
): Promise<IEvent> => {
  return withTransaction(async (client) => {
    await findOwnedEventForUpdate(client, id, user);

    let availableSeats: number | null = null;
    if (payload.total_seats !== undefined) {
      const sold = await countSoldTickets(client, id);
      availableSeats = payload.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(
          400,
          `Total seats cannot be lower than tickets already sold (${sold})`,
        );
      }
    }

    const { setClauses, values } = buildUpdateSet(payload, availableSeats);
    const result = await client.query<IEvent>(
      `
      UPDATE events SET ${setClauses.join(", ")}
      WHERE id = $${values.length + 1}
      RETURNING ${EVENT_COLUMNS}
      `,
      [...values, id],
    );
    return result.rows[0] as IEvent;
  });
};

const deleteEventFromDB = async (id: number, user: TAuthUser): Promise<void> => {
  await withTransaction(async (client) => {
    await findOwnedEventForUpdate(client, id, user);

    const confirmed = await client.query(
      `SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1`,
      [id],
    );
    if ((confirmed.rowCount ?? 0) > 0) {
      throw new AppError(400, "Cannot delete an event that has confirmed bookings");
    }

    await client.query(`DELETE FROM events WHERE id = $1`, [id]);
  });
};

export const eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventIntoDB,
  deleteEventFromDB,
};
