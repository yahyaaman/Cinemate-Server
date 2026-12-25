import { HttpError } from "../utils/http.js";

export const notFound = (_req, res) =>
  res.status(404).json({ message: "Not found" });

// eslint-disable-next-line no-unused-vars -- Express identifies this by arity
export const errorHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message });
  }
  // body-parser errors (malformed or oversized JSON)
  if (error.type && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: "Invalid request body" });
  }
  console.error(error);
  return res.status(500).json({ message: "Internal server error" });
};
