import mongoose from "mongoose";
import { env } from "../config/env.js";

export const connectDB = async () => {
  try {
    await mongoose.connect(env.mongoUri, {
      maxPoolSize: 10,
      // Fail fast instead of leaving clients hanging when the DB is down.
      serverSelectionTimeoutMS: 8000,
    });
    console.log("Database connected");
  } catch (error) {
    console.error("Database connection failed:", error.message);
  }
};
