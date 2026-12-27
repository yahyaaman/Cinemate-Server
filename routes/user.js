import express from "express";
import * as insight from "../controllers/insight.js";
import * as user from "../controllers/user.js";
import { isAuthenticated, requireSelf } from "../middlewares/auth.js";
import {
  credentialLimiter,
  resetCodeLimiter,
  signupLimiter,
} from "../middlewares/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

/* Public */
router.post(
  "/signup",
  signupLimiter,
  validate({ body: schema.signupBody }),
  asyncHandler(user.signup)
);
router.post(
  "/login",
  credentialLimiter,
  validate({ body: schema.loginBody }),
  asyncHandler(user.login)
);
router.post(
  "/generate-token",
  resetCodeLimiter,
  validate({ body: schema.resetCodeBody }),
  asyncHandler(user.generateResetToken)
);
router.post(
  "/forgot-password",
  credentialLimiter,
  validate({ body: schema.forgotPasswordBody }),
  asyncHandler(user.forgotPassword)
);

/* Signed in. The user always comes from the token, never from the request. */
router.use(isAuthenticated);

router.post(
  "/change-password",
  credentialLimiter,
  validate({ body: schema.changePasswordBody }),
  asyncHandler(user.changePassword)
);
router.delete(
  "/delete-user",
  credentialLimiter,
  validate({ body: schema.deleteUserBody }),
  asyncHandler(user.deleteUser)
);

router
  .route("/library/:mediaType/:mediaID")
  .get(
    validate({ params: schema.mediaParams }),
    asyncHandler(user.getLibraryStatus)
  )
  .patch(
    validate({ params: schema.mediaParams, body: schema.watchedBody }),
    asyncHandler(user.setWatched)
  );

router.post(
  "/addToWishlist",
  validate({ body: schema.addMovieBody }),
  asyncHandler(user.addToLibrary("movie"))
);
router.post(
  "/removeFromWishlist",
  validate({ body: schema.removeMovieBody }),
  asyncHandler(user.removeFromLibrary("movie"))
);
router.post(
  "/addToTvWishlist",
  validate({ body: schema.addTvBody }),
  asyncHandler(user.addToLibrary("tv"))
);
router.post(
  "/removeFromTvWishlist",
  validate({ body: schema.removeTvBody }),
  asyncHandler(user.removeFromLibrary("tv"))
);

router.get("/stats", validate({ query: schema.statsQuery }), asyncHandler(insight.stats));
router.get("/year", validate({ query: schema.yearQuery }), asyncHandler(insight.year));
router.get("/library-index", asyncHandler(insight.libraryIndex));
router.post(
  "/import",
  validate({ body: schema.importBody }),
  asyncHandler(insight.importLibrary)
);
router.get("/export", asyncHandler(insight.download));
router.get("/get-user/:id", requireSelf, asyncHandler(user.getAUser));
router.get(
  "/:id/wishlist",
  requireSelf,
  validate({ query: schema.libraryQuery }),
  asyncHandler(user.getLibrary("movie"))
);
router.get(
  "/:id/tvwishlist",
  requireSelf,
  validate({ query: schema.libraryQuery }),
  asyncHandler(user.getLibrary("tv"))
);

export default router;
