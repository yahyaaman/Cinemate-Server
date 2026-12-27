import mongoose from "mongoose";
import EpisodeView from "../models/episodeView.js";
import Rating from "../models/rating.js";
import User from "../models/user.js";

// For titles whose length was not known when they were marked.
export const TYPICAL_MINUTES = { movie: 110, episode: 40 };
const MONTHS = 12;

const minutes = (kind) => ({ $ifNull: ["$runtime", TYPICAL_MINUTES[kind]] });
const isUnknown = { $cond: [{ $eq: [{ $ifNull: ["$runtime", null] }, null] }, 1, 0] };

/** Totals, and minutes per month for whatever has a real viewing date. */
const summarize = (kind, timezone) => ({
  $facet: {
    total: [
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          minutes: { $sum: minutes(kind) },
          estimated: { $sum: isUnknown },
          shows: { $addToSet: "$tvID" },
        },
      },
    ],
    months: [
      { $match: { watchedAt: { $type: "date" }, backfill: { $ne: true } } },
      {
        $group: {
          _id: { $dateToString: { date: "$watchedAt", format: "%Y-%m", timezone } },
          minutes: { $sum: minutes(kind) },
        },
      },
    ],
  },
});

/** The last twelve calendar months, oldest first, including empty ones. */
const recentMonths = (timezone, now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit" })
    .formatToParts(now)
    .reduce((all, { type, value }) => ({ ...all, [type]: Number(value) }), {});
  return Array.from({ length: MONTHS }, (_, index) => {
    const date = new Date(Date.UTC(parts.year, parts.month - 1 - (MONTHS - 1 - index), 1));
    return date.toISOString().slice(0, 7);
  });
};

export const getStats = async (userId, timezone) => {
  const user = new mongoose.Types.ObjectId(String(userId));
  const [[movies], [episodes], [ratings]] = await Promise.all([
    User.aggregate([
      { $match: { _id: user } },
      { $unwind: "$wishlist" },
      { $replaceRoot: { newRoot: "$wishlist" } },
      { $match: { watched: true } },
      summarize("movie", timezone),
    ]),
    EpisodeView.aggregate([{ $match: { user } }, summarize("episode", timezone)]),
    Rating.aggregate([
      { $match: { user } },
      { $group: { _id: null, count: { $sum: 1 }, average: { $avg: "$value" } } },
    ]),
  ]);

  const movieTotal = movies?.total[0];
  const episodeTotal = episodes?.total[0];
  const perMonth = new Map();
  for (const { _id, minutes: amount } of [...(movies?.months ?? []), ...(episodes?.months ?? [])]) {
    perMonth.set(_id, (perMonth.get(_id) ?? 0) + amount);
  }
  return {
    movies: movieTotal?.count ?? 0,
    episodes: episodeTotal?.count ?? 0,
    shows: episodeTotal?.shows.length ?? 0,
    minutes: (movieTotal?.minutes ?? 0) + (episodeTotal?.minutes ?? 0),
    estimated: Boolean(movieTotal?.estimated || episodeTotal?.estimated),
    ratings: { count: ratings?.count ?? 0, average: ratings?.average ?? null },
    months: recentMonths(timezone).map((month) => ({ month, minutes: perMonth.get(month) ?? 0 })),
  };
};
