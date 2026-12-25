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
  .get(asyncHandler(sync.getSettings))
  .patch(validate({ body: schema.settingsBody }), asyncHandler(sync.saveSettings));

export default router;
