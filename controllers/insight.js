import { exportData } from "../services/export.js";
import { getStats } from "../services/stats.js";

export const stats = async (req, res) => {
  res.status(200).json(await getStats(req.user._id, req.valid.query.timezone));
};

export const download = async (req, res) => {
  res.status(200).json(await exportData(req.user._id));
};
