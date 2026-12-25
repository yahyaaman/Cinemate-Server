import mongoose from "mongoose";
import { env } from "../config/env.js";
import { HttpError, asyncHandler } from "../utils/http.js";

let connecting = null;

/**
 * Connects once and shares the result. A failed attempt is forgotten, so the
 * next request tries again; after a success the driver reconnects by itself.
 */
export const connectDB = () => {
  connecting ??= mongoose
    .connect(env.mongoUri, {
      maxPoolSize: 10,
      // Well inside the time a serverless function may take, so that clients
      // get an answer instead of a gateway timeout.
      serverSelectionTimeoutMS: 5000,
    })
    .then(() => console.log("Database connected"))
    .catch((error) => {
      connecting = null;
      console.error("Database connection failed:", error.message);
      throw error;
    });
  return connecting;
};

/**
 * Serverless hosts pause the process as soon as it has answered. A connection
 * that is only started in the background may never finish, so requests wait.
 */
export const requireDatabase = asyncHandler(async (_req, _res, next) => {
  try {
    await connectDB();
  } catch (error) {
    throw new HttpError(503, "The service is starting. Please try again.", { cause: error });
  }
  next();
});
