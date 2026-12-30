import type { Channel } from '../index.js';
import { Refusal } from './refusal.js';

const isReady = (channel: Channel) =>
  !channel.needs_reconnecting && !channel.paused;

export const stateOf = (channel: Channel) =>
  channel.needs_reconnecting
    ? 'needs reconnecting'
    : channel.paused
      ? 'paused'
      : channel.drafts_only
        ? 'only drafts'
        : 'ready';

const line = ({ id, network, name }: Channel) => `  ${id}  ${network}  ${name}`;

/** `--to bluesky,ID` or `all`, as channels. Never guesses between two. */
export const pick = (
  channels: readonly Channel[],
  to: readonly string[],
  isPlanned: boolean,
): { chosen: Channel[]; left: Channel[] } => {
  const wanted = to
    .flatMap((word) => word.split(','))
    .map((word) => word.trim())
    .filter(Boolean);
  if (!wanted.length) {
    throw new Refusal('Say where: --to bluesky, --to ID, or --to all');
  }
  if (wanted.some((word) => word.toLowerCase() === 'all')) {
    // With one that only takes drafts, the whole post would stay a draft.
    const fits = (channel: Channel) =>
      isReady(channel) && !(isPlanned && channel.drafts_only);
    const chosen = channels.filter(fits);
    if (!chosen.length) throw new Refusal('No channel can take a post now');
    return { chosen, left: channels.filter((channel) => !fits(channel)) };
  }
  const chosen = wanted.map((word) => {
    const byId = channels.find(({ id }) => id === word);
    if (byId) return byId;
    const found = channels.filter(({ network, name }) =>
      [network, name].some((one) => one.toLowerCase() === word.toLowerCase()),
    );
    const [first] = found;
    if (!first) {
      throw new Refusal(
        channels.length
          ? `There is no channel “${word}”. Yours are:\n${channels
              .map(line)
              .join('\n')}`
          : 'This project has no channels yet. Connect one in Postaluma first',
      );
    }
    if (found.length > 1) {
      throw new Refusal(
        `“${word}” fits several channels. Take the id of one:\n${found
          .map(line)
          .join('\n')}`,
      );
    }
    return first;
  });
  return { chosen: [...new Set(chosen)], left: [] };
};
