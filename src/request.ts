import { setTimeout as sleep } from 'node:timers/promises';
import { PostalumaError } from './error.js';
import { VERSION } from './version.js';

export interface Connection {
  key: string;
  url: string;
  /** Waits in milliseconds before each further try. */
  waits: readonly number[];
}

export interface Call {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: object | undefined;
  json?: object;
  /** Made anew for every try. */
  form?: () => Promise<FormData>;
  idempotencyKey?: string;
  /**
   * Doing it twice would do something twice. Then it's only tried again when
   * the first one surely did nothing.
   */
  isOnce?: boolean;
  timeoutMs?: number;
}

const TIMEOUT_MS = 2 * 60_000;
/** It never got there. */
const NOT_SENT = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
]);

const codeOf = (error: unknown): string | undefined => {
  const { code, cause } = Object(error) as { code?: unknown; cause?: unknown };
  if (typeof code === 'string') return code;
  return cause ? codeOf(cause) : undefined;
};

const queryOf = (query: object = {}): string => {
  const given = Object.entries(query)
    // An empty list means no wish, not a wish for nothing.
    .filter(([, value]) => value !== undefined && String(value) !== '')
    .map(([name, value]): [string, string] => [name, String(value)]);
  return given.length ? `?${new URLSearchParams(given)}` : '';
};

/** One request and its answer, tried again where that is safe. */
export async function request<T>(
  { key, url, waits }: Connection,
  path: string,
  call: Call = {},
): Promise<T> {
  const { method = 'GET', query, json, form, idempotencyKey } = call;
  const fail = (message: string, more: { status?: number; cause?: unknown }) =>
    new PostalumaError(message, { ...more, idempotencyKey });

  for (let tries = 0; ; tries++) {
    const wait = waits[tries];
    // Outside the try: a file that isn't there is no broken connection.
    const body = form ? await form() : json && JSON.stringify(json);
    let answer: Response;
    let text: string;
    try {
      answer = await fetch(`${url}/v1${path}${queryOf(query)}`, {
        method,
        headers: {
          authorization: `Bearer ${key}`,
          'user-agent': `postaluma-node/${VERSION}`,
          ...(json ? { 'content-type': 'application/json' } : {}),
          ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        },
        ...(body === undefined ? {} : { body }),
        redirect: 'error',
        signal: AbortSignal.timeout(call.timeoutMs ?? TIMEOUT_MS),
      });
      text = await answer.text();
    } catch (cause) {
      const isSent = !NOT_SENT.has(codeOf(cause) ?? '');
      if (wait !== undefined && !(call.isOnce && isSent)) {
        await sleep(wait);
        continue;
      }
      throw fail(
        call.isOnce && isSent
          ? 'The connection broke, so this may have worked or not. Look before you do it again'
          : `Postaluma can’t be reached at ${url}`,
        { cause },
      );
    }

    const { status } = answer;
    let said: unknown;
    try {
      said = JSON.parse(text);
    } catch {
      // A page from something in between, such as a proxy.
    }
    if (answer.ok && said && typeof said === 'object') return said as T;

    const isBusy = status === 429;
    const isBroken = status >= 500 && !call.isOnce;
    if (wait !== undefined && (isBusy || isBroken)) {
      await sleep(wait);
      continue;
    }
    const { error } = Object(said) as { error?: unknown };
    throw fail(
      typeof error === 'string'
        ? error
        : `Postaluma gave an answer that isn’t from its API (${status})`,
      { status },
    );
  }
}
