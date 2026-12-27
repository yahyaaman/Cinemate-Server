import Alert from "../models/alert.js";
import Clip from "../models/clip.js";
import Collection from "../models/collection.js";
import DiaryEntry from "../models/diaryEntry.js";
import EpisodeView from "../models/episodeView.js";
import PersonFollow from "../models/personFollow.js";
import Rating from "../models/rating.js";
import Settings from "../models/settings.js";
import User from "../models/user.js";

/** Everything the user has put into Cinemate, without credentials or internal ids. */
export const exportData = async (userId) => {
  const mine = { user: userId };
  const [user, collections, episodes, ratings, alerts, clips, settings, diary, people] = await Promise.all([
    User.findById(userId).select("name email wishlist tvwishlist").lean(),
    Collection.find(mine).select("name items -_id").lean(),
    EpisodeView.find(mine)
      .sort({ tvID: 1, season: 1, episode: 1 })
      .select("tvID season episode watchedAt backfill -_id")
      .lean(),
    Rating.find(mine).sort({ ratedAt: 1 }).select("mediaType mediaID title value ratedAt -_id").lean(),
    Alert.find(mine).select("mediaType mediaID title createdAt -_id").lean(),
    Clip.find(mine)
      .sort({ likedAt: 1 })
      .select("mediaType mediaID title key name likedAt -_id")
      .lean(),
    Settings.findOne(mine).select("-_id -__v -user").lean(),
    DiaryEntry.find(mine)
      .sort({ date: 1, _id: 1 })
      .select("mediaType mediaID title date text -_id")
      .lean(),
    PersonFollow.find(mine).select("personID name -_id").lean(),
  ]);
  const withoutOwner = ({ user: _owner, ...item }) => item;
  return {
    exportedAt: new Date(),
    name: user.name,
    email: user.email,
    movies: user.wishlist.map(withoutOwner),
    shows: user.tvwishlist.map(withoutOwner),
    collections,
    episodes,
    ratings,
    alerts,
    clips,
    settings: settings ?? {},
    diary,
    people,
  };
};
