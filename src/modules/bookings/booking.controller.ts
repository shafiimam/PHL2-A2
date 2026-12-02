import type { Request, Response } from "express";
import { bookingService } from "./booking.service.js";
import sendResponse from "../../utils/sendResponse.js";
import getAuthUser from "../../utils/getAuthUser.js";

const createBooking = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  const result = await bookingService.createBookingIntoDB(req.body, user);
  sendResponse(res, {
    statusCode: 201,
    message: "Tickets booked successfully",
    data: result,
  });
};

const getUserBookings = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  const result = await bookingService.getUserBookingsFromDB(user.id);
  sendResponse(res, {
    statusCode: 200,
    message: "Bookings retrieved successfully",
    data: result,
  });
};

const cancelBooking = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  const result = await bookingService.cancelBookingIntoDB(Number(req.params.id), user);
  sendResponse(res, {
    statusCode: 200,
    message: "Booking cancelled successfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
  getUserBookings,
  cancelBooking,
};
