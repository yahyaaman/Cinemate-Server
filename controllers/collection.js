import * as collections from "../services/collection.js";

export const getCollections = async (req, res) => {
  res.status(200).json({
    collections: await collections.listCollections(
      req.user._id,
      req.valid.query
    ),
  });
};

export const getCollectionByID = async (req, res) => {
  res.status(200).json({
    existingCollection: await collections.getCollection(
      req.user._id,
      req.valid.params.id
    ),
  });
};

export const createCollection = async (req, res) => {
  res
    .status(201)
    .json(await collections.createCollection(req.user._id, req.valid.body.name));
};

export const editCollection = async (req, res) => {
  res.status(201).json({
    updatedCollection: await collections.renameCollection(
      req.user._id,
      req.valid.params.id,
      req.valid.body.name
    ),
  });
};

export const deleteCollection = async (req, res) => {
  await collections.deleteCollection(req.user._id, req.valid.params.id);
  res.status(200).json({ message: "Collection Deleted Successfully" });
};

export const addItemToCollection = async (req, res) => {
  await collections.addItem(req.user._id, req.valid.body);
  res.status(201).json({ message: "Item added to collection successfully" });
};

export const removeItemFromCollection = async (req, res) => {
  await collections.removeItem(req.user._id, req.valid.body);
  res
    .status(200)
    .json({ message: "Item removed from collection successfully" });
};
