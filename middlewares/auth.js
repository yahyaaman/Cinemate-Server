import jwt from "jsonwebtoken";
import User from "../models/user.js";
import { env } from "../config/env.js";
import { HttpError, asyncHandler } from "../utils/http.js";

export const isAuthenticated = asyncHandler(async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new HttpError(401, "Unauthorized: No token provided");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new HttpError(401, "Unauthorized: Invalid token");
  }

  // This runs on every request: fetch identity only, never the watchlists.
  const user = await User.findById(decoded._id)
    .select("name email passwordChangedAt")
    .lean();

  // JWT `iat` has one-second resolution.
  const issuedBeforePasswordChange =
    user?.passwordChangedAt &&
    decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000);

  if (!user || issuedBeforePasswordChange) {
    throw new HttpError(401, "Unauthorized: Invalid token");
  }

  req.user = user;
  next();
});

/** For legacy routes that carry the user id in the URL. */
export const requireSelf = (req, _res, next) =>
  String(req.user._id) === req.params.id
    ? next()
    : next(new HttpError(403, "Forbidden"));
