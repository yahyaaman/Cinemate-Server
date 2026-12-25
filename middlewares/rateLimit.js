import { rateLimit } from "express-rate-limit";

const MINUTE = 60 * 1000;

const createLimiter = (options) =>
  rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many requests. Please try again later." },
    ...options,
  });

export const apiLimiter = createLimiter({ windowMs: MINUTE, limit: 300 });

/** Password guessing: only failed attempts count. */
export const credentialLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
});

/** Sends email, so successful requests count too. */
export const resetCodeLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 5,
});

export const signupLimiter = createLimiter({ windowMs: 60 * MINUTE, limit: 20 });

export const suggestionLimiter = createLimiter({ windowMs: MINUTE, limit: 10 });
