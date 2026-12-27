import * as diary from "../services/diary.js";

export const getEntries = async (req, res) => {
  res.status(200).json(await diary.listEntries(req.user._id, req.valid.query));
};

export const addEntry = async (req, res) => {
  res.status(201).json(await diary.addEntry(req.user._id, req.valid.body));
};

export const updateEntry = async (req, res) => {
  res.status(200).json(await diary.updateEntry(req.user._id, req.valid.params.id, req.valid.body));
};

export const removeEntry = async (req, res) => {
  await diary.removeEntry(req.user._id, req.valid.params.id);
  res.status(200).json({ removed: true });
};
