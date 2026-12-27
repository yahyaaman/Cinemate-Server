import * as people from "../services/people.js";

export const getPeople = async (req, res) => {
  res.status(200).json({ people: await people.listPeople(req.user._id) });
};

export const followPerson = async (req, res) => {
  await people.followPerson(req.user._id, req.valid.params.personID, req.valid.body);
  res.status(200).json({ following: true });
};

export const unfollowPerson = async (req, res) => {
  await people.unfollowPerson(req.user._id, req.valid.params.personID);
  res.status(200).json({ following: false });
};
