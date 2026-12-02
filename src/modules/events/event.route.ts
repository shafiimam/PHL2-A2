import { Router } from "express";
import { eventController } from "./event.controller.js";
import auth from "../../middleware/auth.js";
import validateRequest from "../../middleware/validateRequest.js";
import { USER_ROLE } from "../../types/index.js";
import { idParamSchema } from "../../utils/commonValidation.js";
import { createEventSchema, updateEventSchema } from "./event.validation.js";

const router = Router();

// /api/v1/events
router.post(
  "/",
  auth(USER_ROLE.organizer),
  validateRequest(createEventSchema),
  eventController.createEvent,
);
router.get("/", eventController.getAllEvents);
router.get("/:id", validateRequest(idParamSchema, "params"), eventController.getSingleEvent);

// Update/Delete: existence (404) is checked before ownership (403) in the service,
// so any authenticated non-owner (attendees included) receives 403.
router.patch(
  "/:id",
  auth(),
  validateRequest(idParamSchema, "params"),
  validateRequest(updateEventSchema),
  eventController.updateEvent,
);
router.delete(
  "/:id",
  auth(),
  validateRequest(idParamSchema, "params"),
  eventController.deleteEvent,
);

export const eventRoute = router;
