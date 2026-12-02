import { pool } from "../../db/index.js";
import { withTransaction } from "../../db/transaction.js";
import AppError from "../../utils/AppError.js";
import type { TAuthUser } from "../../types/index.js";
import type { IBooking, ICreateBookingPayload, IUserBooking } from "./booking.interface.js";

const BOOKING_COLUMNS = `
  id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at
`;

type TLockedEvent = {
  id: number;
  date: Date;
  available_seats: number;
  price: string;
  organizer_id: number;
};

const hasEventStarted = (date: Date): boolean => new Date(date).getTime() <= Date.now();

const createBookingIntoDB = async (
  payload: ICreateBookingPayload,
  user: TAuthUser,
): Promise<IBooking> => {
  const { event_id, tickets_booked } = payload;

  return withTransaction(async (client) => {
    // Lock the event row so concurrent bookings cannot oversell seats.
    const eventResult = await client.query<TLockedEvent>(
      `
      SELECT id, date, available_seats, price, organizer_id
      FROM events WHERE id = $1 FOR UPDATE
      `,
      [event_id],
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id === user.id) {
      throw new AppError(403, "Organizers cannot book tickets for their own events");
    }
    if (hasEventStarted(event.date)) {
      throw new AppError(400, "Cannot book tickets for an event that has already passed");
    }
    if (event.available_seats < tickets_booked) {
      throw new AppError(400, "Insufficient available seats for this event");
    }

    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats - $1, updated_at = NOW()
      WHERE id = $2
      `,
      [tickets_booked, event_id],
    );

    // total_price = price * tickets_booked, computed in NUMERIC to avoid float drift.
    const bookingResult = await client.query<IBooking>(
      `
      INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
      VALUES ($1, $2, $3::int, $4::numeric * $3::int, 'confirmed')
      RETURNING ${BOOKING_COLUMNS}
      `,
      [event_id, user.id, tickets_booked, event.price],
    );

    return bookingResult.rows[0] as IBooking;
  });
};

const getUserBookingsFromDB = async (userId: number): Promise<IUserBooking[]> => {
  const result = await pool.query(
    `
    SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
           e.id AS event_id, e.title AS event_title,
           e.date AS event_date, e.location AS event_location
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    WHERE b.attendee_id = $1
    ORDER BY b.created_at DESC, b.id DESC
    `,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

const cancelBookingIntoDB = async (bookingId: number, user: TAuthUser): Promise<IBooking> => {
  return withTransaction(async (client) => {
    const bookingResult = await client.query<IBooking>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
    );
    const booking = bookingResult.rows[0];

    if (!booking) {
      throw new AppError(404, "Booking not found");
    }
    if (booking.attendee_id !== user.id) {
      throw new AppError(403, "Forbidden: this booking belongs to another user");
    }
    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }

    const eventResult = await client.query<{ date: Date }>(
      `SELECT date FROM events WHERE id = $1 FOR UPDATE`,
      [booking.event_id],
    );
    const event = eventResult.rows[0];
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (hasEventStarted(event.date)) {
      throw new AppError(400, "Cannot cancel a booking after the event has started");
    }

    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats + $1, updated_at = NOW()
      WHERE id = $2
      `,
      [booking.tickets_booked, booking.event_id],
    );

    const updated = await client.query<IBooking>(
      `
      UPDATE bookings SET status = 'cancelled', updated_at = NOW()
      WHERE id = $1
      RETURNING ${BOOKING_COLUMNS}
      `,
      [bookingId],
    );

    return updated.rows[0] as IBooking;
  });
};

export const bookingService = {
  createBookingIntoDB,
  getUserBookingsFromDB,
  cancelBookingIntoDB,
};
