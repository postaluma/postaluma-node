import { createHmac, timingSafeEqual } from 'node:crypto';
import { PostalumaError } from './error.js';
import type { WebhookEvent } from './types.js';

const FIVE_MINUTES = 300;

export type WebhookHeaders =
  | Headers
  | Record<string, string | string[] | undefined>;

/**
 * Checks that a message is from Postaluma and not an old one sent again, and
 * gives you what's in it. Throws a `PostalumaError` if it isn't.
 *
 * `body` has to be the text exactly as it arrived, not parsed JSON.
 */
export function verifyWebhook(
  headers: WebhookHeaders,
  body: string | Uint8Array,
  secret: string,
): WebhookEvent {
  if (!secret) throw new PostalumaError('The webhook’s secret is missing');
  const header = (name: string) =>
    String(
      (headers instanceof Headers ? headers.get(name) : headers[name]) ?? '',
    );
  const time = header('webhook-timestamp');
  // Written so that something that isn't a number is refused as well.
  const isFresh = Math.abs(Date.now() / 1000 - Number(time)) < FIVE_MINUTES;
  const right = createHmac(
    'sha256',
    Buffer.from(secret.replace(/^whsec_/, ''), 'base64'),
  )
    .update(`${header('webhook-id')}.${time}.`)
    .update(body)
    .digest();
  const isSigned = header('webhook-signature')
    .split(' ')
    .filter((one) => one.startsWith('v1,'))
    .map((one) => Buffer.from(one.slice(3), 'base64'))
    .some((one) => one.length === right.length && timingSafeEqual(one, right));
  if (!time || !isFresh || !isSigned) {
    throw new PostalumaError('This message isn’t from Postaluma, or it’s old');
  }
  return JSON.parse(Buffer.from(body).toString('utf8')) as WebhookEvent;
}
