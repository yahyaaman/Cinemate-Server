/** An error whose message is safe to show to API clients. */
export class HttpError extends Error {
  constructor(status, message, options) {
    super(message, options);
    this.status = status;
  }
}

/** Forwards rejected promises to the error middleware (Express 4 does not). */
export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
