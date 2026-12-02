import type { Response } from "express";

type TResponse<T> = {
  statusCode: number;
  message: string;
  data: T;
};

const sendResponse = <T>(res: Response, payload: TResponse<T>): void => {
  res.status(payload.statusCode).json({
    success: true,
    message: payload.message,
    data: payload.data,
  });
};

export default sendResponse;
