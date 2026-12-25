import express from "express";
import * as alert from "../controllers/alert.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

router.get("/", asyncHandler(alert.getAlerts));
router
  .route("/:mediaType/:mediaID")
  .put(
    validate({ params: schema.mediaParams, body: schema.alertBody }),
    asyncHandler(alert.addAlert)
  )
  .delete(validate({ params: schema.mediaParams }), asyncHandler(alert.removeAlert));

export default router;
