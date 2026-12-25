import User from "../models/user.js";
import * as account from "../services/account.js";
import * as library from "../services/library.js";
import { isMailConfigured } from "../services/mail.js";
import { createSession, toPublicUser } from "../utils/features.js";
import { HttpError } from "../utils/http.js";

/* Account */

export const signup = async (req, res) => {
  const user = await account.registerUser(req.valid.body);
  res.status(201).json({
    result: createSession(user, "Signup Successful"),
    newUser: toPublicUser(user),
  });
};

export const login = async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await account.verifyCredentials(email, password);
  res.status(200).json({
    result: createSession(user, "Login Successful"),
    existingUser: toPublicUser(user),
  });
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  await account.updatePassword(req.user._id, currentPassword, newPassword);
  // Older tokens stop working now, so hand this device a fresh one.
  res.status(202).json({
    message: "Password changed successfully",
    result: createSession(req.user, "Session renewed"),
  });
};

export const deleteUser = async (req, res) => {
  const { email, password } = req.valid.body;
  await account.removeAccount(req.user, email, password);
  res.status(200).json({ success: true, message: "User Deleted successfully" });
};

export const generateResetToken = async (req, res) => {
  if (!isMailConfigured()) {
    throw new HttpError(503, "Password reset is not available right now");
  }
  await account.issueResetCode(req.valid.body.email);
  res.status(200).json({
    message: "If that email has an account, a reset code is on its way",
  });
};

export const forgotPassword = async (req, res) => {
  await account.resetPassword(req.valid.body);
  res.status(200).json({ message: "Password successfully changed" });
};

export const getAUser = async (req, res) => {
  const existingUser = await User.findById(req.user._id)
    .select("name email wishlist tvwishlist")
    .lean();
  res.status(200).json({ existingUser });
};

/* Watchlists: one handler per action, bound to a media type by the router */

export const getLibrary = (mediaType) => async (req, res) => {
  res
    .status(200)
    .json(await library.listLibrary(req.user._id, mediaType, req.valid.query));
};

export const addToLibrary = (mediaType) => async (req, res) => {
  res
    .status(201)
    .json(await library.addToLibrary(req.user._id, mediaType, req.valid.body));
};

export const removeFromLibrary = (mediaType) => async (req, res) => {
  const { movieID, tvID } = req.valid.body;
  res
    .status(200)
    .json(
      await library.removeFromLibrary(req.user._id, mediaType, movieID ?? tvID)
    );
};

export const getLibraryStatus = async (req, res) => {
  const { mediaType, mediaID } = req.valid.params;
  res
    .status(200)
    .json(await library.getLibraryStatus(req.user._id, mediaType, mediaID));
};

export const setWatched = async (req, res) => {
  const { mediaType, mediaID } = req.valid.params;
  res
    .status(200)
    .json(await library.setWatched(req.user._id, mediaType, mediaID, req.valid.body));
};
