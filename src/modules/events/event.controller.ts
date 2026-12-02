import type { Request, Response } from "express";
import { eventService } from "./event.service.js";
import sendResponse from "../../utils/sendResponse.js";
import getAuthUser from "../../utils/getAuthUser.js";

const createEvent = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  const result = await eventService.createEventIntoDB(req.body, user.id);
  sendResponse(res, {
    statusCode: 201,
    message: "Event created successfully",
    data: result,
  });
};

const getAllEvents = async (req: Request, res: Response) => {
  const { search } = req.query;
  const result = await eventService.getAllEventsFromDB(
    typeof search === "string" ? search : undefined,
  );
  sendResponse(res, {
    statusCode: 200,
    message: "Events retrieved successfully",
    data: result,
  });
};

const getSingleEvent = async (req: Request, res: Response) => {
  const result = await eventService.getSingleEventFromDB(Number(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    message: "Event retrieved successfully",
    data: result,
  });
};

const updateEvent = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  const result = await eventService.updateEventIntoDB(Number(req.params.id), req.body, user);
  sendResponse(res, {
    statusCode: 200,
    message: "Event updated successfully",
    data: result,
  });
};

const deleteEvent = async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  await eventService.deleteEventFromDB(Number(req.params.id), user);
  sendResponse(res, {
    statusCode: 200,
    message: "Event deleted successfully",
    data: null,
  });
};

export const eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
