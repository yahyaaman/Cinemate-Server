import { z } from "zod";
import { SORT_KEYS } from "../services/library.js";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Invalid email"));
// bcrypt ignores everything past 72 bytes.
const newPassword = z.string().min(8, "Must be at least 8 characters").max(72);
const existingPassword = z.string().min(1, "Required").max(200);
const mediaId = z.coerce.number().int().positive();
const mediaType = z.enum(["movie", "tv"]);
const title = z.string().trim().min(1).max(300);
const imagePath = z.string().max(300).nullish();
const date = z.string().max(40).nullish();
const runtime = z.number().int().min(0).max(2000).nullish(); // minutes
const queryFlag = z.enum(["true", "false"]).transform((value) => value === "true");
const year = z.coerce.number().int().min(1870).max(2200);
const collectionName = z.string().trim().min(1, "Required").max(60);

export const idParams = z.object({ id: objectId });
export const mediaParams = z.object({ mediaType, mediaID: mediaId });

export const signupBody = z.object({
  name: z.string().trim().min(1, "Required").max(80),
  email,
  password: newPassword,
});
export const loginBody = z.object({ email, password: existingPassword });
export const deleteUserBody = z.object({ email, password: existingPassword });
export const changePasswordBody = z.object({
  currentPassword: existingPassword,
  newPassword,
});
export const resetCodeBody = z.object({ email });
export const forgotPasswordBody = z.object({
  email,
  resetToken: z.string().regex(/^\d{5}$/, "Invalid code"),
  password: newPassword,
});

export const libraryQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(15),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(SORT_KEYS).catch("date_added_desc"),
  watched: queryFlag.optional(),
  yearFrom: year.optional(),
  yearTo: year.optional(),
});

export const addMovieBody = z.object({
  movieID: mediaId,
  name: title,
  movieImg: imagePath,
  movieDate: date,
});
export const addTvBody = z.object({
  tvID: mediaId,
  name: title,
  tvImg: imagePath,
  tvDate: date,
});
export const removeMovieBody = z.object({ movieID: mediaId });
export const removeTvBody = z.object({ tvID: mediaId });
export const watchedBody = z.object({
  watched: z.boolean(),
  runtime,
});

export const ratingBody = z.object({ value: z.number().int().min(1).max(5), title });

const isTimezone = (value) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: value }));
  } catch {
    return false;
  }
};
export const statsQuery = z.object({
  timezone: z.string().max(60).refine(isTimezone).catch("UTC"),
});

export const yearQuery = statsQuery.extend({ year });

/* From other services */
export const importBody = z.object({
  items: z
    .array(
      z.object({
        mediaType,
        id: mediaId,
        title,
        posterPath: imagePath,
        date,
        watched: z.boolean().default(false),
        watchedAt: z.coerce.date().min(new Date("1900-01-01")).max(new Date("2200-01-01")).nullish(),
        runtime,
        rating: z.number().int().min(1).max(5).nullish(),
      })
    )
    .min(1)
    .max(100),
});

/* Diary */
const day = z.iso.date("Invalid date");
const diaryText = z.string().trim().max(4000);
export const diaryQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  limit: z.coerce.number().int().min(1).max(50).catch(30),
  mediaType: mediaType.optional(),
  mediaID: mediaId.optional(),
});
export const diaryBody = z.object({
  mediaType,
  mediaID: mediaId,
  title,
  posterPath: imagePath,
  date: day,
  text: diaryText.default(""),
});
export const diaryChanges = z
  .object({ date: day, text: diaryText })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to save");

/* Followed people */
export const personParams = z.object({ personID: mediaId });
export const personBody = z.object({ name: title, profilePath: imagePath });

export const alertBody = z.object({ title, posterPath: imagePath });

/* Reels */
const youtubeKey = z.string().regex(/^[\w-]{1,32}$/, "Invalid video");
export const clipParams = z.object({ mediaType, mediaID: mediaId, key: youtubeKey });
export const clipsBody = z.object({
  clips: z
    .array(
      clipParams.extend({
        name: z.string().max(300),
        type: z.string().max(40),
        vertical: z.boolean(),
        title,
        posterPath: imagePath,
        backdropPath: imagePath,
        overview: z.string().max(2000).default(""),
        date,
        rating: z.number().min(0).max(10).nullish(),
      })
    )
    .min(1)
    .max(50), // stays under the size limit of a request
});

/*
 * Settings. The names of colours, layouts and sections belong to the app and
 * change with it; checked here are the form and the size. Keys are plain words,
 * so nothing can be mistaken for a database operator.
 */
const word = z.string().regex(/^[A-Za-z]{1,30}$/, "Invalid name");
const flat = z
  .record(word, z.union([z.string().max(60), z.number(), z.boolean(), z.null()]))
  .refine((entry) => Object.keys(entry).length <= 40, "Too many entries");
const names = z.array(word).max(60);
const layout = z.object({ order: names, hidden: names.optional() });
export const settingsBody = z
  .object({
    appearance: flat,
    themes: z.array(flat).max(24),
    homeLayout: z.object({ movie: layout.optional(), tv: layout.optional() }),
    preferences: z.object({
      region: z.string().regex(/^[A-Z]{2}$/, "Invalid country").nullable(),
      services: z.array(z.number().int().positive()).max(300),
    }),
    goals: z.object({
      movies: z.number().int().min(0).max(5000),
      episodes: z.number().int().min(0).max(50_000),
    }),
    tastes: z.object({
      kind: z.enum(["both", "movie", "tv"]),
      genres: z.array(z.number().int().positive()).max(40),
      languages: z.array(z.string().regex(/^[a-z]{2}$/, "Invalid language")).max(20),
      era: word.nullable(),
      favorites: z
        .array(z.object({ mediaType, id: mediaId, title, posterPath: imagePath }))
        .max(20),
    }),
  })
  .partial()
  .refine((sections) => Object.keys(sections).length > 0, "Nothing to save");

const MAX_EPISODES = 5000; // the longest-running shows, marked in one go
export const tvParams = z.object({ tvID: mediaId });
export const markEpisodesBody = z.object({
  watched: z.boolean(),
  backfill: z.boolean().optional(),
  seasons: z
    .array(
      z.object({
        season: z.number().int().min(0).max(10_000), // some shows number seasons by year
        episodes: z.array(z.number().int().min(0).max(100_000)).min(1),
        runtimes: z.array(runtime).optional(), // same order as episodes
      })
    )
    .min(1)
    .max(500)
    .refine(
      (seasons) => seasons.reduce((sum, { episodes }) => sum + episodes.length, 0) <= MAX_EPISODES,
      "Too many episodes"
    ),
});

export const collectionBody = z.object({ name: collectionName });
export const collectionListQuery = z.object({
  itemID: mediaId.optional(),
  itemType: mediaType.optional(),
});
export const addItemBody = z.object({
  collectionID: objectId,
  itemID: mediaId,
  itemType: mediaType,
  name: title,
  itemImg: imagePath,
  itemDate: date,
});
export const removeItemBody = z.object({
  collectionID: objectId,
  itemID: mediaId,
  itemType: mediaType,
});

export const suggestionBody = z.object({
  mood: z.string().trim().min(1).max(40),
  mediaType,
  exclude: z.array(z.string().max(200)).max(20).default([]),
});
