import * as clips from "../services/clip.js";
import * as settings from "../services/settings.js";

export const getSettings = async (req, res) => {
  res.status(200).json({ settings: await settings.getSettings(req.user._id) });
};

export const saveSettings = async (req, res) => {
  await settings.saveSettings(req.user._id, req.valid.body);
  res.status(200).json({ settings: await settings.getSettings(req.user._id) });
};

export const getClips = async (req, res) => {
  res.status(200).json({ clips: await clips.listClips(req.user._id) });
};

export const addClips = async (req, res) => {
  await clips.addClips(req.user._id, req.valid.body.clips);
  res.status(200).json({ liked: true });
};

export const removeClip = async (req, res) => {
  await clips.removeClip(req.user._id, req.valid.params);
  res.status(200).json({ liked: false });
};
