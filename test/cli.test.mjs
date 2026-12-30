import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inTurn, standIn } from './stand-in.mjs';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'postaluma-cli-'));
const channel = (id, network, name, more = {}) => ({
  ...{ id, network, name, needs_reconnecting: false, paused: false },
  ...{ drafts_only: false, ...more },
});
const CHANNELS = [
  channel('1', 'bluesky', 'Ember'),
  channel('2', 'telegram', 'News'),
  channel('3', 'telegram', 'Offers'),
  channel('4', 'mastodon', 'Old', { needs_reconnecting: true }),
  channel('5', 'tiktok', 'Clips', { drafts_only: true }),
];
const made = (status = 'draft', target = {}) => ({
  post: {
    ...{ id: 'p1', status, time: null, text: 'Hi' },
    channels: [
      { network: 'bluesky', name: 'Ember', status, link: null, ...target },
    ],
  },
  problems: [],
  notes: [{ network: 'bluesky', text: 'Good to know' }],
});
const answers = {};
let server;
before(async () => {
  server = await standIn(
    new Proxy(answers, {
      get: (all, id) =>
        all[id] ??
        { listChannels: { project: 'Ember', channels: CHANNELS } }[id] ??
        { createPost: made() }[id],
    }),
  );
});
after(async () => {
  await server.close();
  rmSync(folder, { recursive: true });
});

const run = async (args, { env = {}, input = '', says = {} } = {}) => {
  for (const id of Object.keys(answers)) delete answers[id];
  Object.assign(answers, says);
  server.asked.length = 0;
  const child = spawn(process.execPath, [CLI, ...args], {
    env: {
      ...process.env,
      ...{ POSTALUMA_API: server.url, POSTALUMA_KEY: 'test' },
      ...{ XDG_CONFIG_HOME: folder, APPDATA: folder },
      ...env,
    },
  });
  const out = { stdout: '', stderr: '' };
  child.stdout.on('data', (data) => (out.stdout += data));
  child.stderr.on('data', (data) => (out.stderr += data));
  child.stdin.end(input);
  const code = await new Promise((done) => child.on('close', done));
  return { code, ...out, asked: [...server.asked] };
};
const sent = ({ asked }) => asked.find(({ id }) => id === 'createPost');

describe('postaluma post', () => {
  it('saves a draft unless there is a time', async () => {
    const ran = await run(['post', 'Hi', '--to', 'bluesky']);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(sent(ran).body, { text: 'Hi', channels: [{ id: '1' }] });
    assert.match(ran.stdout, /^draft {2}p1\nHi\nbluesky {2}Ember/);
    assert.match(ran.stderr, /Good to know/);
  });

  it('takes ids, names, a time and a request id', async () => {
    const ran = await run([
      ...['post', 'Hi', '--to', '3,ember', '--to', '1'],
      ...['--time', 'next', '--request-id', 'release-7'],
    ]);
    const { body, headers } = sent(ran);
    assert.deepEqual(body.channels, [{ id: '3' }, { id: '1' }]);
    assert.equal(body.time, 'next');
    assert.equal(headers['idempotency-key'], 'release-7');
  });

  it('doesn’t choose between two, or invent one', async () => {
    const two = await run(['post', 'Hi', '--to', 'telegram']);
    assert.equal(two.code, 1);
    assert.match(two.stderr, /fits several.*\n.*News\n.*Offers/);
    const none = await run(['post', 'Hi', '--to', 'x']);
    assert.match(none.stderr, /There is no channel “x”/);
    const nowhere = await run(['post', 'Hi']);
    assert.match(nowhere.stderr, /Say where/);
    for (const ran of [two, none, nowhere]) assert.equal(sent(ran), undefined);
  });

  it('with all, takes the channels that can, and says which can’t', async () => {
    const now = await run(['post', 'Hi', '--to', 'all', '--time', 'now']);
    const ids = ({ body }) => body.channels.map(({ id }) => id);
    assert.deepEqual(ids(sent(now)), ['1', '2', '3']);
    assert.match(now.stderr, /Left out: mastodon Old \(needs reconnecting\)/);
    assert.match(now.stderr, /Left out: tiktok Clips \(only drafts\)/);
    const draft = await run(['post', 'Hi', '--to', 'all']);
    assert.deepEqual(ids(sent(draft)), ['1', '2', '3', '5']);
  });

  it('takes the text from a file or a pipe', async () => {
    const notes = join(folder, 'notes.md');
    writeFileSync(notes, 'From a file\n\nTwo\n');
    const file = await run(['post', '--file', notes, '--to', '1']);
    assert.equal(sent(file).body.text, 'From a file\n\nTwo');
    const pipe = await run(['post', '-', '--to', '1'], { input: 'Piped\n' });
    assert.equal(sent(pipe).body.text, 'Piped');
  });

  it('sends files and addresses in order, with what they show', async () => {
    const cup = join(folder, 'cup.jpg');
    writeFileSync(cup, 'x');
    const ran = await run(
      [
        ...['post', 'Hi', '--to', '1', '--media', cup, '--alt', 'A cup'],
        ...['--media', 'https://x.test/b.jpg', '--alt', 'A bean'],
      ],
      { says: { addMedia: { media: { id: 'm' } } } },
    );
    assert.deepEqual(sent(ran).body.media, [
      { id: 'm', alt: 'A cup' },
      { url: 'https://x.test/b.jpg', alt: 'A bean' },
    ]);
  });

  it('checks without saving', async () => {
    const no = { ok: false, problems: [{ text: 'Too long' }], notes: [] };
    const ran = await run(['post', 'Hi', '--to', '1', '--check'], {
      says: { checkPost: no },
    });
    assert.equal(ran.code, 1);
    assert.match(ran.stdout, /can’t go out like this\nToo long/);
    assert.equal(sent(ran), undefined);
  });

  it('waits, and fails if a channel failed', async () => {
    const args = ['post', 'Hi', '--to', '1', '--time', 'now', '--wait'];
    const good = await run(args, {
      says: { getPost: made('published', { link: 'https://b.test/1' }) },
    });
    assert.equal(good.code, 0, good.stderr);
    assert.match(good.stdout, /https:\/\/b\.test\/1/);
    const bad = await run([...args, '--json'], {
      says: { getPost: made('partial', { error: 'No' }) },
    });
    assert.equal(bad.code, 1);
    assert.equal(JSON.parse(bad.stdout).post.status, 'partial');
  });

  it('refuses what doesn’t fit together before anything is sent', async () => {
    for (const [args, words] of [
      [['Two', 'words', '--to', '1'], /in quotes/],
      [['Hi', '--to', '1', '--wait'], /only goes with --time now/],
      [['Hi', '--to', '1', '--check', '--media', 'a.jpg'], /saves nothing/],
      [['Hi', '--to', '1', '--alt', 'A cup'], /belongs to a --media/],
      [['Hi', '--file', 'a', '--to', '1'], /not both/],
      [['  ', '--to', '1'], /empty/],
      [['Hi', '--too', '1'], /Unknown option/],
      [['Hi', '--to', '1', '--request-id', ''], /--request-id is empty/],
    ]) {
      const ran = await run(['post', ...args]);
      assert.equal(ran.code, 1);
      assert.match(ran.stderr, words);
      assert.equal(ran.asked.length, 0);
    }
  });
});

describe('The other commands', () => {
  it('list channels and posts', async () => {
    const all = await run(['channels']);
    assert.match(all.stdout, /4 {2}mastodon {2}Old {5}needs reconnecting/);
    const json = await run(['channels', '--json']);
    assert.equal(JSON.parse(json.stdout).channels.length, 5);
    const listed = await run(
      ['posts', '--status', 'draft,failed', '--until', '2027-02-01'],
      {
        says: {
          listPosts: {
            posts: [{ ...made().post, text: 'One\n\u001b[31mtwo' }],
            has_more: true,
          },
        },
      },
    );
    assert.deepEqual(listed.asked[0].query, {
      status: 'draft,failed',
      to: '2027-02-01',
    });
    assert.equal(listed.stdout, 'p1  draft  -  bluesky  One two\n');
    assert.match(listed.stderr, /There are more/);
  });

  it('show results', async () => {
    const ran = await run(['results', '--days', '7', '--limit', '3']);
    assert.equal(ran.code, 0, ran.stderr);
    assert.deepEqual(ran.asked[0].query, { days: '7', limit: '3' });
    assert.match(ran.stdout, /^NETWORK/);
    const wrong = await run(['results', '--days', 'ten']);
    assert.match(wrong.stderr, /takes a number/);
  });

  it('delete only with --yes when nobody can be asked', async () => {
    const no = await run(['delete', 'p1']);
    assert.equal(no.code, 1);
    assert.equal(no.asked.length, 0);
    const yes = await run(['delete', 'p1', '--yes'], {
      says: { deletePost: { id: 'p1' } },
    });
    assert.equal(yes.stdout, 'Deleted p1\n');
  });
});

describe('Keys and errors', () => {
  it('asks for a key when there is none', async () => {
    const ran = await run(['channels'], { env: { POSTALUMA_KEY: '' } });
    assert.equal(ran.code, 1);
    assert.match(ran.stderr, /No key yet/);
    const login = await run(['login']);
    assert.match(login.stderr, /Set POSTALUMA_KEY/);
  });

  it('keeps stdout empty and says errors as JSON when asked', async () => {
    const ran = await run(['channels', '--json'], {
      env: { POSTALUMA_KEY: 'wrong' },
    });
    assert.equal(ran.code, 1);
    assert.equal(ran.stdout, '');
    assert.deepEqual(JSON.parse(ran.stderr), {
      error: 'This key doesn’t work.',
    });
  });

  it('goes on after a broken connection without a second post', async () => {
    const ran = await run(['post', 'Hi', '--to', '1'], {
      says: { createPost: inTurn('broken', made()) },
    });
    assert.equal(ran.code, 0, ran.stderr);
    const keys = ran.asked
      .filter(({ id }) => id === 'createPost')
      .map(({ headers }) => headers['idempotency-key']);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
  });
});
