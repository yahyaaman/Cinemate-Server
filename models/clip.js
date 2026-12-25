import mongoose from "mongoose";

/** A clip the user liked in the reels: a title with one of its YouTube videos. */
const clipSchema = new mongoose.Schema({
  user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
  mediaType: { type: String, enum: ["movie", "tv"], required: true },
  mediaID: { type: Number, required: true },
  key: { type: String, required: true }, // YouTube's id of the video
  name: { type: String, required: true },
  type: { type: String, required: true },
  vertical: { type: Boolean, required: true },
  title: { type: String, required: true },
  posterPath: { type: String, default: null },
  backdropPath: { type: String, default: null },
  overview: { type: String, default: "" },
  date: { type: String, default: null },
  rating: { type: Number, default: null },
  likedAt: { type: Date, required: true },
});

clipSchema.index({ user: 1, mediaType: 1, mediaID: 1, key: 1 }, { unique: true });
clipSchema.index({ user: 1, likedAt: -1 });

const Clip = mongoose.model("Clip", clipSchema);

export default Clip;
