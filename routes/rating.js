import express from "express";
import * as rating from "../controllers/rating.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

const byTitle = validate({ params: schema.mediaParams });

router
  .route("/:mediaType/:mediaID")
  .get(byTitle, asyncHandler(rating.getRating))
  .put(
    validate({ params: schema.mediaParams, body: schema.ratingBody }),
    asyncHandler(rating.setRating)
  )
  .delete(byTitle, asyncHandler(rating.removeRating));

export default router;
