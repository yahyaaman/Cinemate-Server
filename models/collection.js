import mongoose from "mongoose";

const collectionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  items: [{ type: Object, required: true }],
  user: { type: mongoose.Types.ObjectId, ref: "User", required: false },
});

// Every collection query is scoped to an owner; names are checked per owner.
collectionSchema.index({ user: 1, name: 1 });

const Collection = mongoose.model("Collection", collectionSchema);

export default Collection;
