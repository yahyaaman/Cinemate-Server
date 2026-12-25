import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  // Secrets are opt-in: a query has to ask for them with select("+password").
  password: { type: String, required: true, minlength: 8, select: false },
  salt: { type: String, required: false, select: false },
  passwordChangedAt: { type: Date },
  // Embedded lists. Items are plain objects written by services/library.js.
  wishlist: [{ type: Object, required: true }],
  tvwishlist: [{ type: Object, required: true }],
  collections: [
    { type: mongoose.Types.ObjectId, ref: "Collection", required: true },
  ],
  resetToken: { type: String, default: null, select: false },
  resetTokenExpiresAt: { type: Date, select: false },
  resetTokenAttempts: { type: Number, select: false },
});

const User = mongoose.model("User", userSchema);

export default User;
