import DiaryEntry from "../models/diaryEntry.js";
import { HttpError } from "../utils/http.js";

export const MAX_ENTRIES = 5000;

const toEntry = ({ _id, mediaType, mediaID, title, posterPath, date, text }) => ({
  id: String(_id),
  mediaType,
  mediaID,
  title,
  posterPath,
  date,
  text,
});

/** Latest day first; of one title only, if it is given. */
export const listEntries = async (userId, { page, limit, mediaType, mediaID }) => {
  const filter = { user: userId, ...(mediaID && { mediaType, mediaID }) };
  const [entries, total] = await Promise.all([
    DiaryEntry.find(filter)
      .sort({ date: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DiaryEntry.countDocuments(filter),
  ]);
  return { entries: entries.map(toEntry), total, page, hasMore: page * limit < total };
};

export const addEntry = async (userId, details) => {
  if ((await DiaryEntry.countDocuments({ user: userId })) >= MAX_ENTRIES) {
    throw new HttpError(409, "Your diary is full");
  }
  return toEntry(await DiaryEntry.create({ ...details, user: userId }));
};

export const updateEntry = async (userId, id, changes) => {
  const entry = await DiaryEntry.findOneAndUpdate(
    { _id: id, user: userId },
    { $set: changes },
    { returnDocument: "after" }
  ).lean();
  if (!entry) throw new HttpError(404, "Entry not found");
  return toEntry(entry);
};

export const removeEntry = (userId, id) => DiaryEntry.deleteOne({ _id: id, user: userId });
