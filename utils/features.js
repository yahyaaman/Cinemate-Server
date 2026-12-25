import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const createSession = (user, message) => ({
  success: true,
  message,
  token: jwt.sign({ _id: user._id }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  }),
});

/** The only user fields that ever leave the API. */
export const toPublicUser = ({ _id, name, email }) => ({ _id, name, email });

export const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
