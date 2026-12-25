import Rating from "../models/rating.js";

export const getRating = async (userId, { mediaType, mediaID }) =>
  (await Rating.findOne({ user: userId, mediaType, mediaID }).select("value").lean())?.value ??
  null;

export const setRating = async (userId, { mediaType, mediaID }, { value, title }) => {
  const save = () =>
    Rating.updateOne(
      { user: userId, mediaType, mediaID },
      { $set: { value, title, ratedAt: new Date() } },
      { upsert: true }
    );
  try {
    await save();
  } catch (error) {
    if (error.code !== 11000) throw error;
    await save(); // a parallel first rating got in between: update that one
  }
};

export const removeRating = (userId, { mediaType, mediaID }) =>
  Rating.deleteOne({ user: userId, mediaType, mediaID });
