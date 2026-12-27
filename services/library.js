import mongoose from "mongoose";
import Rating from "../models/rating.js";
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

const seen = (items, id) => items.map((item) => ({ id: item[id], watched: Boolean(item.watched) }));

/** Every saved title by its id only: enough to tick off what was seen in long lists. */
export const getLibraryIndex = async (userId) => {
  const user = await User.findById(userId)
    .select("wishlist.movieID wishlist.watched tvwishlist.tvID tvwishlist.watched")
    .lean();
  return { movies: seen(user.wishlist, "movieID"), shows: seen(user.tvwishlist, "tvID") };
};

const IMAGES = { movie: "movieImg", tv: "tvImg" };

/**
 * Titles from another service. What is already here wins: nothing is unmarked,
 * and existing dates and ratings stay as they are.
 *
 * @returns {Promise<{ added: number }>} how many titles were not saved before
 */
export const importTitles = async (userId, items) => {
  const now = Date.now();
  const operations = items.flatMap((item, index) => {
    const list = LISTS[item.mediaType];
    const seenBefore = item.watched && {
      watched: true,
      watchedAt: item.watchedAt ?? null, // unknown is not "today"
      ...(item.runtime && { runtime: item.runtime }),
    };
    const add = {
      updateOne: {
        filter: { _id: userId, [`${list.field}.${list.id}`]: { $ne: item.id } },
        update: {
          $push: {
            [list.field]: {
              [list.id]: item.id,
              name: item.title,
              [IMAGES[item.mediaType]]: item.posterPath ?? null,
              [list.date]: item.date ?? null,
              wishlistedDate: new Date(now - index),
              ...seenBefore,
            },
          },
        },
      },
    };
    if (!seenBefore) return [add];
    const mark = {
      updateOne: {
        filter: {
          _id: userId,
          [list.field]: { $elemMatch: { [list.id]: item.id, watched: { $ne: true } } },
        },
        update: {
          $set: Object.fromEntries(
            Object.entries(seenBefore).map(([key, value]) => [`${list.field}.$.${key}`, value])
          ),
        },
      },
    };
    return [mark, add]; // in this order, or a new title would match twice
  });
  const before = await getLibraryIndex(userId);
  await User.bulkWrite(operations, { ordered: true });

  const rated = items.filter(({ rating }) => rating);
  if (rated.length) {
    await Rating.bulkWrite(
      rated.map(({ mediaType, id, title, rating, watchedAt }) => ({
        updateOne: {
          filter: { user: userId, mediaType, mediaID: id },
          update: { $setOnInsert: { value: rating, title, ratedAt: watchedAt ?? new Date(now) } },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  const known = {
    movie: new Set(before.movies.map(({ id }) => id)),
    tv: new Set(before.shows.map(({ id }) => id)),
  };
  const fresh = new Set(
    items.filter(({ mediaType, id }) => !known[mediaType].has(id)).map(({ mediaType, id }) => `${mediaType}${id}`)
  );
  return { added: fresh.size };
};
