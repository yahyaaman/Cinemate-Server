import * as progress from "../services/progress.js";

export const getProgress = async (req, res) => {
  res
    .status(200)
    .json({ seasons: await progress.getProgress(req.user._id, req.valid.params.tvID) });
};

export const listStarted = async (req, res) => {
  res.status(200).json({ shows: await progress.listStarted(req.user._id) });
};

export const markEpisodes = async (req, res) => {
  const { tvID } = req.valid.params;
  await progress.markEpisodes(req.user._id, tvID, req.valid.body);
  res.status(200).json({ seasons: await progress.getProgress(req.user._id, tvID) });
};
