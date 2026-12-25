import mongoose from "mongoose";
import Collection from "../models/collection.js";
import User from "../models/user.js";
import { HttpError } from "../utils/http.js";

const notFound = () => new HttpError(404, "Collection not found");

const assertNameIsFree = async (userId, name, exceptId) => {
  const duplicate = await Collection.exists({
    user: userId,
    name,
    ...(exceptId && { _id: { $ne: exceptId } }),
  }).collation({ locale: "en", strength: 2 });
  if (duplicate) {
    throw new HttpError(409, "Collection with this name already exists");
  }
};

/**
 * Collections with a count and cover instead of every item. When an item is
 * given, `contains` tells whether each collection already holds it.
 */
export const listCollections = (userId, { itemID, itemType } = {}) =>
  Collection.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)) } },
    { $sort: { _id: -1 } },
    {
      $project: {
        name: 1,
        itemCount: { $size: "$items" },
        covers: {
          $map: {
            input: { $slice: ["$items", -3] },
            in: "$$this.itemImg",
          },
        },
        ...(itemID && {
          contains: {
            $anyElementTrue: {
              $map: {
                input: "$items",
                in: {
                  $and: [
                    { $eq: ["$$this.itemID", itemID] },
                    { $eq: ["$$this.itemType", itemType] },
                  ],
                },
              },
            },
          },
        }),
      },
    },
  ]);

export const getCollection = async (userId, id) => {
  const collection = await Collection.findOne({ _id: id, user: userId }).lean();
  if (!collection) throw notFound();
  return collection;
};

export const createCollection = async (userId, name) => {
  await assertNameIsFree(userId, name);
  const collection = await Collection.create({ name, user: userId });
  await User.updateOne(
    { _id: userId },
    { $addToSet: { collections: collection._id } }
  );
  return collection;
};

export const renameCollection = async (userId, id, name) => {
  await assertNameIsFree(userId, name, id);
  const collection = await Collection.findOneAndUpdate(
    { _id: id, user: userId },
    { name },
    { returnDocument: "after" }
  )
    .select("name")
    .lean();
  if (!collection) throw notFound();
  return collection;
};

export const deleteCollection = async (userId, id) => {
  const { deletedCount } = await Collection.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw notFound();
  await User.updateOne({ _id: userId }, { $pull: { collections: id } });
};

export const addItem = async (userId, { collectionID, ...item }) => {
  const { itemID, itemType } = item;
  const { modifiedCount } = await Collection.updateOne(
    {
      _id: collectionID,
      user: userId,
      items: { $not: { $elemMatch: { itemID, itemType } } },
    },
    { $push: { items: { ...item, addedAt: new Date() } } }
  );
  if (!modifiedCount) {
    await getCollection(userId, collectionID); // 404 when it is not theirs
    throw new HttpError(400, "Item already exists in the collection");
  }
};

export const removeItem = async (userId, { collectionID, itemID, itemType }) => {
  const { matchedCount, modifiedCount } = await Collection.updateOne(
    { _id: collectionID, user: userId },
    { $pull: { items: { itemID, itemType } } }
  );
  if (!matchedCount) throw notFound();
  if (!modifiedCount) {
    throw new HttpError(404, "Item not found in the collection");
  }
};
