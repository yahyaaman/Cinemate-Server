import mongoose from "mongoose";
import EpisodeView from "../models/episodeView.js";

/** @returns {Promise<{season: number, episodes: number[]}[]>} */
export const getProgress = async (userId, tvID) => {
  const views = await EpisodeView.find({ user: userId, tvID })
    .sort({ season: 1, episode: 1 })
    .select("season episode -_id")
    .lean();
  const seasons = new Map();
  for (const { season, episode } of views) {
    if (!seasons.has(season)) seasons.set(season, []);
    seasons.get(season).push(episode);
  }
  return [...seasons].map(([season, episodes]) => ({ season, episodes }));
};

const MAX_STARTED = 30;

/** Shows the user has started, latest first, with the furthest episode seen. */
export const listStarted = (userId) =>
  EpisodeView.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)), season: { $gt: 0 } } },
    { $sort: { season: -1, episode: -1 } },
    {
      $group: {
        _id: "$tvID",
        season: { $first: "$season" },
        episode: { $first: "$episode" },
        lastWatchedAt: { $max: "$watchedAt" },
      },
    },
    { $sort: { lastWatchedAt: -1, _id: 1 } },
    { $limit: MAX_STARTED },
    { $project: { _id: 0, tvID: "$_id", season: 1, episode: 1, lastWatchedAt: 1 } },
  ]);

/** Idempotent. An episode that is already marked keeps its original date. */
export const markEpisodes = async (userId, tvID, { seasons, watched, backfill }) => {
  if (!watched) {
    await EpisodeView.deleteMany({
      user: userId,
      tvID,
      $or: seasons.map(({ season, episodes }) => ({ season, episode: { $in: episodes } })),
    });
    return;
  }

  const watchedAt = new Date();
  const operations = seasons.flatMap(({ season, episodes, runtimes = [] }) =>
    [...new Set(episodes)].map((episode) => ({
      updateOne: {
        filter: { user: userId, tvID, season, episode },
        update: {
          $setOnInsert: {
            watchedAt,
            runtime: runtimes[episodes.indexOf(episode)] || undefined,
            backfill: backfill || undefined,
          },
        },
        upsert: true,
      },
    }))
  );
  try {
    await EpisodeView.bulkWrite(operations, { ordered: false });
  } catch (error) {
    // Simultaneous requests for the same episode: the other one saved it.
    const failures = error.writeErrors ?? [];
    if (!failures.length || failures.some(({ code }) => code !== 11000)) throw error;
  }
};
