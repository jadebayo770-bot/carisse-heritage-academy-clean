export class ApiError extends Error {
  constructor(status, message, code = "ERROR", fields = undefined) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function badRequest(message, code = "BAD_REQUEST", fields) {
  return new ApiError(400, message, code, fields);
}

export function unauthorized(message = "Please sign in to continue.", code = "UNAUTHENTICATED") {
  return new ApiError(401, message, code);
}

export function forbidden(message = "You do not have permission to perform this action.", code = "FORBIDDEN") {
  return new ApiError(403, message, code);
}

export function notFound(message = "The requested record was not found.", code = "NOT_FOUND") {
  return new ApiError(404, message, code);
}

export function conflict(message, code = "CONFLICT", fields) {
  return new ApiError(409, message, code, fields);
}

export function unprocessable(message, fields, code = "VALIDATION_ERROR") {
  return new ApiError(422, message, code, fields);
}

/** Wrap async route handlers so rejected promises reach the error middleware. */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
