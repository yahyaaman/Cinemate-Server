import express from "express";
import * as collection from "../controllers/collection.js";
import { isAuthenticated } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { asyncHandler } from "../utils/http.js";
import * as schema from "../validators/schemas.js";

const router = express.Router();

router.use(isAuthenticated);

const byId = validate({ params: schema.idParams });

router.get(
  "/",
  validate({ query: schema.collectionListQuery }),
  asyncHandler(collection.getCollections)
);
router.get(
  "/get-collection/:id",
  byId,
  asyncHandler(collection.getCollectionByID)
);
router.post(
  "/create-collection",
  validate({ body: schema.collectionBody }),
  asyncHandler(collection.createCollection)
);
router.post(
  "/edit-collection/:id",
  validate({ params: schema.idParams, body: schema.collectionBody }),
  asyncHandler(collection.editCollection)
);
router.post(
  "/delete-collection/:id",
  byId,
  asyncHandler(collection.deleteCollection)
);
router.post(
  "/add-to-collection",
  validate({ body: schema.addItemBody }),
  asyncHandler(collection.addItemToCollection)
);
router.post(
  "/remove-from-collection",
  validate({ body: schema.removeItemBody }),
  asyncHandler(collection.removeItemFromCollection)
);

export default router;
