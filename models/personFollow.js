import mongoose from "mongoose";

/** An actor or director whose new titles the user wants to hear about. */
const personFollowSchema = new mongoose.Schema({
  user: { type: mongoose.Types.ObjectId, ref: "User", required: true },
  personID: { type: Number, required: true },
  name: { type: String, required: true },
  profilePath: { type: String, default: null },
});

personFollowSchema.index({ user: 1, personID: 1 }, { unique: true });

const PersonFollow = mongoose.model("PersonFollow", personFollowSchema);

export default PersonFollow;
