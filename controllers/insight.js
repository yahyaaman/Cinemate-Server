import { exportData } from "../services/export.js";
import { getLibraryIndex, importTitles } from "../services/library.js";
import { getStats } from "../services/stats.js";
import { getYear } from "../services/year.js";

export const stats = async (req, res) => {
  res.status(200).json(await getStats(req.user._id, req.valid.query.timezone));
};

export const year = async (req, res) => {
  res.status(200).json(await getYear(req.user._id, req.valid.query));
};

export const libraryIndex = async (req, res) => {
  res.status(200).json(await getLibraryIndex(req.user._id));
};

export const importLibrary = async (req, res) => {
  res.status(200).json(await importTitles(req.user._id, req.valid.body.items));
};

export const download = async (req, res) => {
  res.status(200).json(await exportData(req.user._id));
};
