import { suggestTitle } from "../services/suggestion.js";

export const createSuggestion = async (req, res) => {
  res.status(200).json({ title: await suggestTitle(req.valid.body) });
};
