import Clip from "../models/clip.js";
import { HttpError } from "../utils/http.js";

/** The app shows and synchronises the whole list, so it is bounded. */
export const MAX_CLIPS = 300;

export const listClips = (userId) =>
  Clip.find({ user: userId })
    .sort({ likedAt: -1 })
    .limit(MAX_CLIPS)
    .select("-_id -__v -user -likedAt")
    .lean();

/** Idempotent. `clips` are newest first, and keep that order in the list. */
export const addClips = async (userId, clips) => {
  const keys = clips.map(({ mediaType, mediaID, key }) => ({ mediaType, mediaID, key }));
  const [total, known] = await Promise.all([
    Clip.countDocuments({ user: userId }),
    Clip.countDocuments({ user: userId, $or: keys }),
  ]);
  if (total + clips.length - known > MAX_CLIPS) {
    throw new HttpError(409, `You can like up to ${MAX_CLIPS} clips`);
  }
  const now = Date.now();
  const save = () =>
    Clip.bulkWrite(
      clips.map(({ mediaType, mediaID, key, ...details }, index) => ({
        updateOne: {
          filter: { user: userId, mediaType, mediaID, key },
          update: { $set: details, $setOnInsert: { likedAt: new Date(now - index) } },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  try {
    await save();
  } catch (error) {
    if (error.code !== 11000) throw error;
    await save(); // another device liked the same clip at the same moment
  }
};

export const removeClip = (userId, { mediaType, mediaID, key }) =>
  Clip.deleteOne({ user: userId, mediaType, mediaID, key });
