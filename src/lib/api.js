export class ApiError extends Error {
  constructor(message, status = 0, code = "ERROR", fields = undefined) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

/**
 * Calls the school API. Cookies carry the session; the custom header adds
 * protection against cross-site request forgery.
 */
export async function apiRequest(path, { method = "GET", body, signal, headers = {} } = {}) {
  const options = {
    method,
    credentials: "same-origin",
    signal,
    headers: { "X-Requested-With": "cais-web", ...headers },
  };
  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("Cannot reach the school server. Check your connection and try again.", 0, "NETWORK_ERROR");
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    throw new ApiError(
      data?.message || `The request could not be completed (error ${response.status}).`,
      response.status,
      data?.code || "ERROR",
      data?.fields,
    );
  }
  return data;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiRequest(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => apiRequest(path, { ...options, method: "DELETE" }),
};

export function errorMessage(error) {
  if (error instanceof ApiError) return error.message;
  return error?.message || "Something went wrong. Please try again.";
}
