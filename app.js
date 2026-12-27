import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import userRoutes from "./routes/user.js";
import collectionRoutes from "./routes/collection.js";
import alertRoutes from "./routes/alert.js";
import progressRoutes from "./routes/progress.js";
import ratingRoutes from "./routes/rating.js";
import clipRoutes from "./routes/clip.js";
import diaryRoutes from "./routes/diary.js";
import peopleRoutes from "./routes/people.js";
import settingsRoutes from "./routes/settings.js";
import suggestionRoutes from "./routes/suggestion.js";
import { requireDatabase } from "./data/database.js";
import { apiLimiter } from "./middlewares/rateLimit.js";
import { errorHandler, notFound } from "./middlewares/error.js";

export const app = express();

// One proxy hop (Vercel). Needed for correct client IPs when rate limiting.
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "100kb" }));

app.get("/health", requireDatabase, (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({ ok: connected });
});

app.use("/api/v1", apiLimiter, requireDatabase);
app.use("/api/v1/user", userRoutes);
app.use("/api/v1/collection", collectionRoutes);
app.use("/api/v1/alerts", alertRoutes);
app.use("/api/v1/progress", progressRoutes);
app.use("/api/v1/ratings", ratingRoutes);
app.use("/api/v1/clips", clipRoutes);
app.use("/api/v1/diary", diaryRoutes);
app.use("/api/v1/people", peopleRoutes);
app.use("/api/v1/settings", settingsRoutes);
app.use("/api/v1/suggestion", suggestionRoutes);

app.use(notFound);
app.use(errorHandler);
