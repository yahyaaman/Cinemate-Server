import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import Alert from "../models/alert.js";
import Clip from "../models/clip.js";
import DiaryEntry from "../models/diaryEntry.js";
import EpisodeView from "../models/episodeView.js";
import PersonFollow from "../models/personFollow.js";
import Rating from "../models/rating.js";
import Settings from "../models/settings.js";
import User from "../models/user.js";
import Collection from "../models/collection.js";
import { HttpError } from "../utils/http.js";
import { sendResetCode } from "./mail.js";

const SALT_ROUNDS = 10;
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

// Compared against when the account does not exist, so that response time does
// not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("no-such-account", SALT_ROUNDS);

const hashPassword = (password) => bcrypt.hash(password, SALT_ROUNDS);
const hashCode = (code) => createHash("sha256").update(code).digest();

export const registerUser = async ({ name, email, password }) => {
  try {
    return await User.create({
      name,
      email,
      password: await hashPassword(password),
    });
  } catch (error) {
    // The unique index decides, so simultaneous signups cannot both succeed.
    if (error.code === 11000) throw new HttpError(409, "User already exists");
    throw error;
  }
};

export const verifyCredentials = async (email, password) => {
  const user = await User.findOne({ email })
    .select("name email +password")
    .lean();
  const matches = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (!user || !matches) {
    throw new HttpError(401, "Incorrect email or password");
  }
  return user;
};

export const updatePassword = async (userId, currentPassword, newPassword) => {
  const { password } = await User.findById(userId).select("+password").lean();
  if (!(await bcrypt.compare(currentPassword, password))) {
    throw new HttpError(400, "Current password is incorrect");
  }
  await User.updateOne(
    { _id: userId },
    { password: await hashPassword(newPassword), passwordChangedAt: new Date() }
  );
};

export const removeAccount = async (user, email, password) => {
  if (user.email !== email) throw new HttpError(400, "Incorrect credentials");
  try {
    await verifyCredentials(email, password);
  } catch (error) {
    // 401 means "session expired" to the client; this is only a wrong password.
    if (error.status === 401) throw new HttpError(400, "Incorrect credentials");
    throw error;
  }
  await Collection.deleteMany({ user: user._id });
  await Alert.deleteMany({ user: user._id });
  await EpisodeView.deleteMany({ user: user._id });
  await Rating.deleteMany({ user: user._id });
  await Clip.deleteMany({ user: user._id });
  await Settings.deleteOne({ user: user._id });
  await DiaryEntry.deleteMany({ user: user._id });
  await PersonFollow.deleteMany({ user: user._id });
  await User.deleteOne({ _id: user._id });
};

export const issueResetCode = async (email) => {
  const user = await User.findOne({ email }).select("_id").lean();
  if (!user) return; // The response is identical either way.

  const code = String(randomInt(0, 100_000)).padStart(5, "0");
  await User.updateOne(
    { _id: user._id },
    {
      resetToken: hashCode(code).toString("hex"),
      resetTokenExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
      resetTokenAttempts: 0,
    }
  );
  await sendResetCode(email, code);
};

export const resetPassword = async ({ email, resetToken, password }) => {
  const invalid = new HttpError(400, "Invalid or expired reset token");

  // Claim an attempt atomically before comparing: a 5-digit code is only safe
  // if guesses are strictly limited, including parallel ones.
  const user = await User.findOneAndUpdate(
    {
      email,
      resetToken: { $ne: null },
      resetTokenExpiresAt: { $gt: new Date() },
      resetTokenAttempts: { $lt: MAX_RESET_ATTEMPTS },
    },
    { $inc: { resetTokenAttempts: 1 } }
  )
    .select("+resetToken")
    .lean();
  if (!user) throw invalid;

  const expected = Buffer.from(user.resetToken, "hex");
  const actual = hashCode(resetToken);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw invalid;
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        password: await hashPassword(password),
        passwordChangedAt: new Date(),
        resetToken: null,
      },
      $unset: { resetTokenExpiresAt: 1, resetTokenAttempts: 1 },
    }
  );
};
