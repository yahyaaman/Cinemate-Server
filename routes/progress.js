import express from "express";
import * as progress from "../controllers/progress.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

router.get("/", asyncHandler(progress.listStarted));
router
  .route("/:tvID")
  .get(validate({ params: schema.tvParams }), asyncHandler(progress.getProgress))
  .post(
    validate({ params: schema.tvParams, body: schema.markEpisodesBody }),
    asyncHandler(progress.markEpisodes)
  );

export default router;
