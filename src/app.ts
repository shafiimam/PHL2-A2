import express, {
  type Application,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import { ensureDB } from "./db/index.js";
import { authRoute } from "./modules/auth/auth.route.js";
import { eventRoute } from "./modules/events/event.route.js";
import { bookingRoute } from "./modules/bookings/booking.route.js";
import globalErrorHandler from "./middleware/globalErrorHandler.js";
import notFound from "./middleware/notFound.js";

const app: Application = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ensure tables exist before handling requests (once per serverless cold start).
app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  await ensureDB();
  next();
});

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
  });
});

app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);

app.use(notFound);
app.use(globalErrorHandler);

export default app;
