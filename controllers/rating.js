import * as ratings from "../services/rating.js";

export const getRating = async (req, res) => {
  res.status(200).json({ value: await ratings.getRating(req.user._id, req.valid.params) });
};

export const setRating = async (req, res) => {
  await ratings.setRating(req.user._id, req.valid.params, req.valid.body);
  res.status(200).json({ value: req.valid.body.value });
};

export const removeRating = async (req, res) => {
  await ratings.removeRating(req.user._id, req.valid.params);
  res.status(200).json({ value: null });
};
