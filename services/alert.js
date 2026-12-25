import Alert from "../models/alert.js";
import { HttpError } from "../utils/http.js";

/** The app looks up the dates of every followed title, so the list is bounded. */
export const MAX_ALERTS = 200;

export const listAlerts = (userId) =>
  Alert.find({ user: userId })
    .sort({ _id: -1 })
    .select("mediaType mediaID title posterPath -_id")
    .lean();

/** Idempotent: following a title twice only refreshes its name and poster. */
export const addAlert = async (userId, { mediaType, mediaID }, details) => {
  const key = { user: userId, mediaType, mediaID };
  if (!(await Alert.exists(key)) && (await Alert.countDocuments({ user: userId })) >= MAX_ALERTS) {
    throw new HttpError(409, `You can follow up to ${MAX_ALERTS} titles`);
  }
  try {
    await Alert.updateOne(key, { $set: details }, { upsert: true });
  } catch (error) {
    // Two identical requests raced to insert; the other one saved it.
    if (error.code !== 11000) throw error;
  }
};

export const removeAlert = (userId, { mediaType, mediaID }) =>
  Alert.deleteOne({ user: userId, mediaType, mediaID });
