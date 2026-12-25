import mongoose from "mongoose";
import User from "../models/user.js";
import { HttpError } from "../utils/http.js";
import { escapeRegex } from "../utils/features.js";

/** Movies and TV shows share every rule and differ only in field names. */
const LISTS = {
  movie: { field: "wishlist", id: "movieID", date: "movieDate" },
  tv: { field: "tvwishlist", id: "tvID", date: "tvDate" },
};

const SORTS = {
  date_added_desc: () => ({ wishlistedDate: -1 }),
  date_added_asc: () => ({ wishlistedDate: 1 }),
  name_asc: () => ({ name: 1 }),
  name_desc: () => ({ name: -1 }),
  release_date_desc: (list) => ({ [list.date]: -1 }),
  release_date_asc: (list) => ({ [list.date]: 1 }),
};
export const SORT_KEYS = Object.keys(SORTS);

/** Search, filter, sort and paginate inside MongoDB; only one page is sent. */
export const listLibrary = async (
  userId,
  mediaType,
  { page, limit, q, sort, watched, yearFrom, yearTo }
) => {
  const list = LISTS[mediaType];

  const filter = {};
  if (q) filter.name = { $regex: escapeRegex(q), $options: "i" };
  if (watched !== undefined) filter.watched = watched ? true : { $ne: true };
  if (yearFrom || yearTo) {
    // Release dates are stored as "YYYY-MM-DD", which orders correctly as text.
    filter[list.date] = {
      ...(yearFrom && { $gte: `${yearFrom}-01-01` }),
      ...(yearTo && { $lte: `${yearTo}-12-31` }),
    };
  }

  const [result] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(userId)) } },
    { $project: { item: `$${list.field}` } },
    { $unwind: "$item" },
    { $replaceRoot: { newRoot: "$item" } },
    { $match: filter },
    // The id is a tie-breaker, so pages never overlap.
    { $sort: { ...SORTS[sort](list), wishlistedDate: sort === "date_added_asc" ? 1 : -1, [list.id]: 1 } },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $project: { user: 0 } },
        ],
        count: [{ $count: "total" }],
      },
    },
  ]).collation({ locale: "en", strength: 2 });

  const total = result.count[0]?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  return {
    items: result.items,
    page,
    limit,
    total,
    totalPages,
    hasMore: page < totalPages,
    sort,
  };
};

export const getLibraryStatus = async (userId, mediaType, mediaID) => {
  const list = LISTS[mediaType];
  const user = await User.findOne(
    { _id: userId, [`${list.field}.${list.id}`]: mediaID },
    { [`${list.field}.$`]: 1 }
  ).lean();
  const item = user?.[list.field]?.[0];
  return { saved: Boolean(item), watched: Boolean(item?.watched) };
};

/** Atomic and idempotent: concurrent taps cannot create duplicates. */
export const addToLibrary = async (userId, mediaType, item) => {
  const list = LISTS[mediaType];
  await User.updateOne(
    { _id: userId, [`${list.field}.${list.id}`]: { $ne: item[list.id] } },
    { $push: { [list.field]: { ...item, wishlistedDate: new Date() } } }
  );
  return { saved: true };
};

export const removeFromLibrary = async (userId, mediaType, mediaID) => {
  const list = LISTS[mediaType];
  const { modifiedCount } = await User.updateOne(
    { _id: userId },
    { $pull: { [list.field]: { [list.id]: mediaID } } }
  );
  if (!modifiedCount) throw new HttpError(404, "Item not found in wishlist");
  return { saved: false, watched: false };
};

export const setWatched = async (userId, mediaType, mediaID, { watched, runtime }) => {
  const list = LISTS[mediaType];
  const { matchedCount } = await User.updateOne(
    { _id: userId, [`${list.field}.${list.id}`]: mediaID },
    {
      $set: {
        [`${list.field}.$.watched`]: watched,
        [`${list.field}.$.watchedAt`]: watched ? new Date() : null,
        ...(runtime && { [`${list.field}.$.runtime`]: runtime }),
      },
    }
  );
  if (!matchedCount) throw new HttpError(404, "Item not found in wishlist");
  return { saved: true, watched };
};
