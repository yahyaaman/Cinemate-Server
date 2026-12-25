import mongoose from "mongoose";

const ratingSchema = new mongoose.Schema({
  user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
  mediaType: { type: String, enum: ["movie", "tv"], required: true },
  mediaID: { type: Number, required: true },
  value: { type: Number, min: 1, max: 5, required: true },
  title: { type: String, required: true },
  ratedAt: { type: Date, required: true },
});

ratingSchema.index({ user: 1, mediaType: 1, mediaID: 1 }, { unique: true });

const Rating = mongoose.model("Rating", ratingSchema);

export default Rating;
