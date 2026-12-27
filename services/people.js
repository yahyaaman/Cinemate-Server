import PersonFollow from "../models/personFollow.js";
import { HttpError } from "../utils/http.js";

/** The app looks up the new titles of everyone followed, so the list is bounded. */
export const MAX_PEOPLE = 50;

export const listPeople = (userId) =>
  PersonFollow.find({ user: userId })
    .sort({ _id: -1 })
    .select("personID name profilePath -_id")
    .lean();

/** Idempotent: following someone twice only refreshes the name and picture. */
export const followPerson = async (userId, personID, details) => {
  const key = { user: userId, personID };
  if (
    !(await PersonFollow.exists(key)) &&
    (await PersonFollow.countDocuments({ user: userId })) >= MAX_PEOPLE
  ) {
    throw new HttpError(409, `You can follow up to ${MAX_PEOPLE} people`);
  }
  try {
    await PersonFollow.updateOne(key, { $set: details }, { upsert: true });
  } catch (error) {
    // Two identical requests raced to insert; the other one saved it.
    if (error.code !== 11000) throw error;
  }
};

export const unfollowPerson = (userId, personID) =>
  PersonFollow.deleteOne({ user: userId, personID });
