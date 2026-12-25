import Settings from "../models/settings.js";

/** Only the sections that were ever saved. */
export const getSettings = async (userId) =>
  (await Settings.findOne({ user: userId }).select("-_id -__v -user").lean()) ?? {};

export const saveSettings = async (userId, sections) => {
  const save = () =>
    Settings.updateOne({ user: userId }, { $set: sections }, { upsert: true });
  try {
    await save();
  } catch (error) {
    if (error.code !== 11000) throw error;
    await save(); // a parallel first save got in between: update that one
  }
};
