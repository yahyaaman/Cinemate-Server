import * as alerts from "../services/alert.js";

export const getAlerts = async (req, res) => {
  res.status(200).json({ alerts: await alerts.listAlerts(req.user._id) });
};

export const addAlert = async (req, res) => {
  await alerts.addAlert(req.user._id, req.valid.params, req.valid.body);
  res.status(200).json({ following: true });
};

export const removeAlert = async (req, res) => {
  await alerts.removeAlert(req.user._id, req.valid.params);
  res.status(200).json({ following: false });
};
