import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { text as readAll } from 'node:stream/consumers';
import {
  type ListPostsQuery,
  type GetResultsQuery,
  type NewPostMedia,
  type Note,
  type Post,
  Postaluma,
} from '../index.js';
import { ask, canAsk } from './ask.js';
import { pick, stateOf } from './channels.js';
import { forgetKey, keepKey, readKey } from './key.js';
import { mention, say, short, table } from './print.js';
import { Refusal } from './refusal.js';

export interface Options {
  json?: boolean;
  to?: string[];
  time?: string;
  media?: string[];
  alt?: string[];
  file?: string;
  check?: boolean;
  wait?: boolean;
  'request-id'?: string;
  status?: string[];
  from?: string;
  until?: string;
  limit?: string;
  days?: string;
  sort?: string;
  yes?: boolean;
}

const KEYS = 'https://app.postaluma.com/settings';

const connect = () => {
  const key = readKey();
  if (!key) {
    throw new Refusal(
      `No key yet. Make one under Settings → API (${KEYS}), then type “postaluma login” or set POSTALUMA_KEY`,
    );
  }
  return new Postaluma({ key });
};

const answer = (options: Options, data: unknown, words: () => string) =>
  say(options.json ? JSON.stringify(data, null, 2) : words());

const count = (name: string, value: string | undefined) => {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Refusal(`--${name} takes a number`);
  return Number(value);
};

const notes = (all: readonly Note[]) =>
  all.map(({ network, text }) => (network ? `${network}: ${text}` : text));

const shown = (post: Post) =>
  [
    `${post.status}${post.time ? `, ${post.time}` : ''}  ${post.id}`,
    short(post.text, 200),
    table(
      post.channels.map((one) => [
        one.network,
        one.name,
        one.status,
        one.link ?? one.error ?? '',
      ]),
    ),
  ]
    .filter(Boolean)
    .join('\n');

export const login = async (_words: string[], options: Options) => {
  if (!canAsk()) {
    throw new Refusal('Nobody can type a key here. Set POSTALUMA_KEY instead');
  }
  mention(`Make a key under Settings → API: ${KEYS}`);
  const key = await ask('Key (it stays hidden): ', true);
  if (!key) throw new Refusal('No key was given');
  const { project } = await new Postaluma({ key }).channels.list();
  const path = keepKey(key);
  answer(options, { project }, () => `Signed in to “${project}”`);
  mention(`The key is in ${path}`);
  if (process.env['POSTALUMA_KEY']) {
    mention('POSTALUMA_KEY is set as well, and it comes first');
  }
};

export const logout = async (_words: string[], options: Options) => {
  forgetKey();
  answer(
    options,
    { signed_in: false },
    () =>
      'Forgotten here. To make the key useless everywhere, delete it in Settings',
  );
};

export const channels = async (_words: string[], options: Options) => {
  const all = await connect().channels.list();
  answer(options, all, () =>
    all.channels.length
      ? table(
          all.channels.map((one) => [
            one.id,
            one.network,
            one.name,
            stateOf(one),
          ]),
        )
      : 'No channels yet. Connect one in Postaluma',
  );
};

const textOf = async ([word, ...more]: string[], { file }: Options) => {
  if (more.length) {
    throw new Refusal('Put the text in quotes: postaluma post "Two words"');
  }
  if (word !== undefined && file !== undefined) {
    throw new Refusal('Give the text or --file, not both');
  }
  const text =
    file !== undefined
      ? await readFile(file, 'utf8').catch(() => {
          throw new Refusal(`Can’t read ${file}`);
        })
      : word === '-'
        ? await readAll(process.stdin)
        : word;
  // Without the last line break of a file.
  if (text === undefined) throw new Refusal('Write the text in quotes');
  return text.trimEnd();
};

const isAddress = (one: string) => /^https?:\/\//i.test(one);

export const post = async (words: string[], options: Options) => {
  const { time, wait, check, media = [], alt = [] } = options;
  if (wait && time !== 'now') {
    throw new Refusal('--wait only goes with --time now');
  }
  if (check && media.length) {
    throw new Refusal('--check saves nothing, so it can’t look at files');
  }
  if (alt.length > media.length) {
    throw new Refusal('Each --alt belongs to a --media, in the same order');
  }
  if (options['request-id'] !== undefined && !options['request-id'].trim()) {
    throw new Refusal('--request-id is empty');
  }
  const text = await textOf(words, options);
  if (!text && !media.length) throw new Refusal('The text is empty');
  const postaluma = connect();
  const all = (await postaluma.channels.list()).channels;
  const { chosen, left } = pick(all, options.to ?? [], time !== undefined);
  for (const one of left) {
    mention(`Left out: ${one.network} ${one.name} (${stateOf(one)})`);
  }
  const body = {
    text,
    channels: chosen.map(({ id }) => ({ id })),
    ...(time === undefined ? {} : { time }),
  };

  if (check) {
    const checked = await postaluma.posts.check(body);
    answer(options, checked, () =>
      [
        checked.ok ? 'The networks would take it' : 'It can’t go out like this',
        ...notes([...checked.problems, ...checked.notes]),
      ].join('\n'),
    );
    return checked.ok;
  }

  const files: NewPostMedia[] = [];
  for (const [i, one] of media.entries()) {
    const about = alt[i] ? { alt: alt[i] } : {};
    if (isAddress(one)) {
      files.push({ url: one, ...about });
      continue;
    }
    mention(`Sending ${basename(one)}`);
    const { media: sent } = await postaluma.media.upload(one);
    files.push({ id: sent.id, ...about });
  }
  const requestId = options['request-id'];
  const made = await postaluma.posts.create(
    { ...body, ...(files.length ? { media: files } : {}) },
    requestId === undefined ? {} : { idempotencyKey: requestId },
  );
  if (!wait) {
    answer(options, made, () => shown(made.post));
    if (!options.json) notes(made.notes).forEach(mention);
    return true;
  }
  mention('Going out. This can take a few minutes for a video');
  const done = await postaluma.posts.wait(made.post.id);
  answer(options, done, () => shown(done.post));
  return done.post.status === 'published';
};

export const posts = async ([id]: string[], options: Options) => {
  const postaluma = connect();
  if (id !== undefined) {
    const one = await postaluma.posts.get(id);
    return answer(options, one, () => shown(one.post));
  }
  const { from, until: to } = options;
  const limit = count('limit', options.limit);
  const status = options.status?.flatMap((one) => one.split(','));
  const found = await postaluma.posts.list({
    ...(from === undefined ? {} : { from }),
    ...(to === undefined ? {} : { to }),
    ...(limit === undefined ? {} : { limit }),
    // The API says which ones there are.
    ...(status
      ? { status: status as NonNullable<ListPostsQuery['status']> }
      : {}),
  });
  answer(options, found, () =>
    found.posts.length
      ? table(
          found.posts.map((one) => [
            one.id,
            one.status,
            one.time ?? '-',
            [...new Set(one.channels.map(({ network }) => network))].join(','),
            short(one.text),
          ]),
        )
      : 'No posts',
  );
  if (found.has_more)
    mention('There are more: use --from, --until or --status');
};

export const remove = async ([id]: string[], options: Options) => {
  if (id === undefined) throw new Refusal('Which one? postaluma delete ID');
  const postaluma = connect();
  if (!options.yes) {
    if (!canAsk()) throw new Refusal('Add --yes to delete it without asking');
    const { post: one } = await postaluma.posts.get(id);
    mention(shown(one));
    const said = await ask('Delete it? (y/N) ');
    if (!/^y(es)?$/i.test(said)) throw new Refusal('Nothing was deleted');
  }
  const gone = await postaluma.posts.delete(id);
  answer(options, gone, () => `Deleted ${gone.id}`);
};

const of = (value: number | null | undefined) => String(value ?? '-');

export const results = async (_words: string[], options: Options) => {
  const days = count('days', options.days);
  const limit = count('limit', options.limit);
  const { sort } = options;
  // The API says what it takes.
  const query = {
    ...(days === undefined ? {} : { days }),
    ...(limit === undefined ? {} : { limit }),
    ...(sort === undefined ? {} : { sort }),
  } as GetResultsQuery;
  const found = await connect().results.get(query);
  answer(options, found, () =>
    found.channels.length
      ? table([
          ['NETWORK', 'NAME', 'POSTS', 'VIEWS', 'LIKES', 'COMMENTS', 'CLICKS'],
          ...found.channels.map((one) => [
            one.network,
            one.name,
            of(one.posts),
            of(one.numbers?.views),
            of(one.numbers?.likes),
            of(one.numbers?.comments),
            of(one.link_clicks),
          ]),
        ])
      : `Nothing went out in the last ${found.days} days`,
  );
};
