import express from "express";
import * as people from "../controllers/people.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

router.get("/", asyncHandler(people.getPeople));
router
  .route("/:personID")
  .put(
    validate({ params: schema.personParams, body: schema.personBody }),
    asyncHandler(people.followPerson)
  )
  .delete(validate({ params: schema.personParams }), asyncHandler(people.unfollowPerson));

export default router;
