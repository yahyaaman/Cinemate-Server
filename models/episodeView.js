import mongoose from "mongoose";

/** One episode a user has watched. Dated, so history and statistics can build on it. */
const episodeViewSchema = new mongoose.Schema({
  user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
  tvID: { type: Number, required: true },
  season: { type: Number, required: true },
  episode: { type: Number, required: true },
  watchedAt: { type: Date, required: true },
  runtime: { type: Number }, // minutes, when TMDB knows it
  // Marked in bulk to catch up: seen at some point, not on `watchedAt`.
  backfill: { type: Boolean },
});

episodeViewSchema.index({ user: 1, tvID: 1, season: 1, episode: 1 }, { unique: true });

const EpisodeView = mongoose.model("EpisodeView", episodeViewSchema);

export default EpisodeView;
