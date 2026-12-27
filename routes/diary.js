import express from "express";
import * as diary from "../controllers/diary.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

router
  .route("/")
  .get(validate({ query: schema.diaryQuery }), asyncHandler(diary.getEntries))
  .post(validate({ body: schema.diaryBody }), asyncHandler(diary.addEntry));
router
  .route("/:id")
  .patch(
    validate({ params: schema.idParams, body: schema.diaryChanges }),
    asyncHandler(diary.updateEntry)
  )
  .delete(validate({ params: schema.idParams }), asyncHandler(diary.removeEntry));

export default router;
