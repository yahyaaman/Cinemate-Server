import mongoose from "mongoose";

/** One viewing with a private note. A title may have several, for rewatches. */
const diaryEntrySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
    mediaType: { type: String, enum: ["movie", "tv"], required: true },
    mediaID: { type: Number, required: true },
    title: { type: String, required: true },
    posterPath: { type: String, default: null },
    date: { type: String, required: true }, // "YYYY-MM-DD", a day without a time zone
    text: { type: String, default: "" },
  },
  { timestamps: true }
);

diaryEntrySchema.index({ user: 1, date: -1, _id: -1 });
diaryEntrySchema.index({ user: 1, mediaType: 1, mediaID: 1 });

const DiaryEntry = mongoose.model("DiaryEntry", diaryEntrySchema);

export default DiaryEntry;
