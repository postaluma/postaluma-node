/** What went wrong, in words you can show. It never holds the key. */
export class PostalumaError extends Error {
  override name = 'PostalumaError';
  /** The answer's status: 400, 401, 404, 409, 429, 5xx. Without one, no answer came. */
  readonly status: number | undefined;
  /**
   * Only after `posts.create`: give the same one again, and the post isn't
   * made twice.
   */
  readonly idempotencyKey: string | undefined;

  constructor(
    message: string,
    details: {
      status?: number | undefined;
      idempotencyKey?: string | undefined;
      cause?: unknown;
    } = {},
  ) {
    super(message, 'cause' in details ? { cause: details.cause } : undefined);
    this.status = details.status;
    this.idempotencyKey = details.idempotencyKey;
  }
}
