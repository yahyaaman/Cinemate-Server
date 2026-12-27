import mongoose from "mongoose";

/**
 * How the user set up the app. The app owns the content of the sections, the
 * server only checks their form (validators/schemas.js) and hands them to the
 * user's other devices.
 */
const settingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, ref: "User", required: true, unique: true },
    appearance: { type: Object },
    themes: { type: [Object], default: undefined },
    homeLayout: { type: Object },
    preferences: { type: Object },
    goals: { type: Object },
    tastes: { type: Object },
  },
  { minimize: false } // an empty section differs from one that was never saved
);

const Settings = mongoose.model("Settings", settingsSchema);

export default Settings;
