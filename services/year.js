import mongoose from "mongoose";
import EpisodeView from "../models/episodeView.js";
import Rating from "../models/rating.js";
import User from "../models/user.js";
import { TYPICAL_MINUTES } from "./stats.js";

const TOP_SHOWS = 10;

/** Calendar days in the user's time zone, as "YYYY-MM-DD". */
const dayFormatter = (timezone) => {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (date) => format.format(date);
};

const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);

/** What the user watched in a calendar year. Episodes marked in bulk have no real date. */
export const getYear = async (userId, { year, timezone }) => {
  const user = new mongoose.Types.ObjectId(String(userId));
  const [account, views, ratings] = await Promise.all([
    User.findById(userId).select("wishlist tvwishlist").lean(),
    EpisodeView.aggregate([
      { $match: { user, backfill: { $ne: true } } },
      {
        $group: {
          _id: {
            tvID: "$tvID",
            day: { $dateToString: { date: "$watchedAt", format: "%Y-%m-%d", timezone } },
          },
          episodes: { $sum: 1 },
          minutes: { $sum: { $ifNull: ["$runtime", TYPICAL_MINUTES.episode] } },
        },
      },
    ]),
    Rating.find({ user: userId, mediaType: "movie" }).select("mediaID value -_id").lean(),
  ]);

  const dayOf = dayFormatter(timezone);
  const ratingOf = new Map(ratings.map(({ mediaID, value }) => [mediaID, value]));
  const allMovies = account.wishlist
    .filter(({ watched, watchedAt }) => watched && watchedAt instanceof Date)
    .map((item) => ({
      id: item.movieID,
      title: item.name,
      posterPath: item.movieImg ?? null,
      day: dayOf(item.watchedAt),
      minutes: item.runtime || TYPICAL_MINUTES.movie,
      rating: ratingOf.get(item.movieID) ?? null,
    }));
  const inYear = (day) => day.startsWith(`${year}-`);
  const movies = allMovies
    .filter(({ day }) => inYear(day))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
  const episodes = views
    .map(({ _id, ...rest }) => ({ ..._id, ...rest }))
    .filter(({ day }) => inYear(day));

  const days = new Map();
  for (const { day, minutes } of [...movies, ...episodes]) {
    days.set(day, (days.get(day) ?? 0) + minutes);
  }
  const [busiest] = [...days].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

  const shows = new Map();
  for (const { tvID, episodes: count, minutes } of episodes) {
    const show = shows.get(tvID) ?? { id: tvID, episodes: 0, minutes: 0 };
    shows.set(tvID, { ...show, episodes: show.episodes + count, minutes: show.minutes + minutes });
  }
  const saved = new Map(account.tvwishlist.map((item) => [item.tvID, item]));

  return {
    year,
    // Years with anything to look back on, latest first.
    years: [...new Set([...allMovies, ...views.map(({ _id }) => _id)].map(({ day }) => Number(day.slice(0, 4))))].sort(
      (a, b) => b - a
    ),
    movies,
    movieMinutes: sum(movies, ({ minutes }) => minutes),
    episodes: sum(episodes, ({ episodes: count }) => count),
    episodeMinutes: sum(episodes, ({ minutes }) => minutes),
    showCount: shows.size,
    shows: [...shows.values()]
      .sort((a, b) => b.minutes - a.minutes || a.id - b.id)
      .slice(0, TOP_SHOWS)
      .map((show) => ({
        ...show,
        title: saved.get(show.id)?.name ?? null,
        posterPath: saved.get(show.id)?.tvImg ?? null,
      })),
    months: Array.from({ length: 12 }, (_, index) => {
      const month = `${year}-${String(index + 1).padStart(2, "0")}`;
      return sum([...days], ([day, minutes]) => (day.startsWith(month) ? minutes : 0));
    }),
    activeDays: days.size,
    busiestDay: busiest ? { day: busiest[0], minutes: busiest[1] } : null,
  };
};
