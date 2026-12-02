import { Router } from "express";
import { bookingController } from "./booking.controller.js";
import auth from "../../middleware/auth.js";
import validateRequest from "../../middleware/validateRequest.js";
import { USER_ROLE } from "../../types/index.js";
import { idParamSchema } from "../../utils/commonValidation.js";
import { createBookingSchema } from "./booking.validation.js";

const router = Router();

// /api/v1/bookings
router.post(
  "/",
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  validateRequest(createBookingSchema),
  bookingController.createBooking,
);
router.get("/", auth(), bookingController.getUserBookings);
router.patch(
  "/:id/cancel",
  auth(),
  validateRequest(idParamSchema, "params"),
  bookingController.cancelBooking,
);

export const bookingRoute = router;
