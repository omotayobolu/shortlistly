import { logger } from "./logger";

const HttpStatusCode = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER: 500,
};

class CustomError extends Error {
  readonly status: string;
  readonly httpCode: number;
  readonly isOperational: boolean;

  constructor(
    status: string,
    httpCode: number,
    message: string,
    isOperational = true,
  ) {
    super(message);

    Object.setPrototypeOf(this, new.target.prototype);

    this.status = status;
    this.httpCode = httpCode;
    this.isOperational = isOperational;

    Error.captureStackTrace(this);
  }
}

class APIError extends CustomError {
  constructor(
    status: string,
    httpCode = HttpStatusCode.INTERNAL_SERVER,
    isOperational = false,
    message = "Internal Server Error",
  ) {
    super(status, httpCode, message, isOperational);
  }
}

export function describeError(err: unknown): { message: string; stack: string } {
  const error = err instanceof Error ? err : new Error(String(err));
  const cause = error.cause instanceof Error ? error.cause : undefined;
  const message = cause?.message ? `${error.message}: ${cause.message}` : error.message;
  const stack = [error.stack, cause?.stack].filter(Boolean).join("\nCaused by: ");
  return { message, stack };
}

function upstreamDetail(data: unknown): string {
  if (!data || typeof data !== "object" || !("error" in data)) return "";
  const message = (data as { error?: { message?: unknown } }).error?.message;
  return typeof message === "string" && message.trim() ? `: ${message.trim().slice(0, 240)}` : "";
}

export function upstreamError(label: string, status: number, data: unknown): Error {
  return new Error(`${label} (${status})${upstreamDetail(data)}`);
}

export async function errorFromResponse(response: Response, label: string): Promise<Error> {
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = undefined;
  }
  return upstreamError(label, response.status, data);
}

class ErrorHandler {
  handleError(err: unknown): void {
    const described = describeError(err);
    logger.error(described.message, { stack: described.stack });
  }

  isTrustedError(error: unknown): error is CustomError {
    return error instanceof CustomError && error.isOperational === true;
  }
}

// function getErrorMessage(error) {
//   if (error instanceof Error) {
//     return error.message;
//   }
//   if (error && typeof error === "object" && "message" in error) {
//     return String(error.message);
//   }
//   if (typeof error === "string") {
//     return error;
//   }
//   return "An error occurred";
// }

const errorHandler = new ErrorHandler();
export { HttpStatusCode, CustomError, APIError, errorHandler };
