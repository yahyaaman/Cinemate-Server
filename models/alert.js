import mongoose from "mongoose";

/** A title whose releases the user wants to be notified about. */
const alertSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
    mediaType: { type: String, enum: ["movie", "tv"], required: true },
    mediaID: { type: Number, required: true },
    title: { type: String, required: true },
    posterPath: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

alertSchema.index({ user: 1, mediaType: 1, mediaID: 1 }, { unique: true });

const Alert = mongoose.model("Alert", alertSchema);

export default Alert;
