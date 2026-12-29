/** Thrown for bad input. Answered with status 400 and the list of problems. */
export class BadRequestError extends Error {
  constructor(
    message: string,
    readonly problems: string[] = [message],
  ) {
    super(message);
  }
}

/** Answered with status 404. */
export class NotFoundError extends Error {}

/** Answered with status 409, for example a recording that is already in the library. */
export class ConflictError extends Error {}
