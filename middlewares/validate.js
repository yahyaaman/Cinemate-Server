import { HttpError } from "../utils/http.js";

/**
 * Parses params, query and body with the given Zod schemas and exposes the
 * result as `req.valid`. Handlers read only validated input, which also rules
 * out NoSQL operator injection ({"$ne": null}) from JSON bodies.
 */
export const validate = (schemas) => (req, _res, next) => {
  const valid = {};
  for (const [source, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue.path.join(".");
      return next(
        new HttpError(400, path ? `${path}: ${issue.message}` : issue.message)
      );
    }
    valid[source] = result.data;
  }
  req.valid = valid;
  next();
};
