import express from "express";
import * as sync from "../controllers/sync.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

router
  .route("/")
  .get(asyncHandler(sync.getClips))
  .post(validate({ body: schema.clipsBody }), asyncHandler(sync.addClips));
router.delete(
  "/:mediaType/:mediaID/:key",
  validate({ params: schema.clipParams }),
  asyncHandler(sync.removeClip)
);

export default router;
