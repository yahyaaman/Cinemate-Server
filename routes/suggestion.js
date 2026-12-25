import express from "express";
import { createSuggestion } from "../controllers/suggestion.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { suggestionLimiter } from "../middlewares/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import { suggestionBody } from "../validators/schemas.js";

const router = express.Router();

router.post(
  "/",
  isAuthenticated,
  suggestionLimiter,
  validate({ body: suggestionBody }),
  asyncHandler(createSuggestion)
);

export default router;
