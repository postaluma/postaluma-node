#!/usr/bin/env node
import { parseArgs, type ParseArgsConfig } from 'node:util';
import * as commands from './cli/commands.js';
import type { Options } from './cli/commands.js';
import { Refusal } from './cli/refusal.js';
import { PostalumaError } from './error.js';
import { VERSION } from './version.js';

const HELP = `Plan and publish social media posts with Postaluma.

  postaluma login                      Keep a key from Settings → API
  postaluma logout                     Forget it
  postaluma channels                   Your channels and their ids
  postaluma post "Text" --to bluesky   Save a draft
  postaluma posts [ID]                 Your posts, or one of them
  postaluma delete ID                  Delete a draft or a planned post
  postaluma results                    How your posts did

For post:
  --to NAMES          Networks, names or ids, with commas between them, or all
  --time TIME         now, next (your next free posting time) or 2027-01-15T09:00
                      Without it, the post is a draft
  --media FILE        A file or an https address. Several times for several files
  --alt TEXT          What the picture shows, in the order of --media
  --file FILE         Take the text from a file. Or write - to take it from a pipe
  --check             Would the networks take it? Saves nothing
  --wait              With --time now: wait until it's out, and fail if it isn't
  --request-id TEXT   The same one again makes no second post

For posts:            --status scheduled,draft  --from DAY  --until DAY  --limit 20
For results:          --days 7, 30 or 90  --sort likes  --limit 5
For delete:           --yes  Don't ask
Everywhere:           --json  The API's whole answer

POSTALUMA_KEY comes before the key from login. Help: https://postaluma.com/docs/api`;

const text = { type: 'string' } as const;
const texts = { type: 'string', multiple: true } as const;
const flag = { type: 'boolean' } as const;
const FLAGS = { json: flag, help: { ...flag, short: 'h' } } as const;

type Command = {
  run: (words: string[], options: Options) => Promise<boolean | void>;
  options?: NonNullable<ParseArgsConfig['options']>;
  /** How many words it takes, when not any number. */
  words: number;
};
const COMMANDS: Record<string, Command> = {
  login: { run: commands.login, words: 0 },
  logout: { run: commands.logout, words: 0 },
  channels: { run: commands.channels, words: 0 },
  post: {
    run: commands.post,
    words: Infinity,
    options: {
      ...{ to: texts, time: text, media: texts, alt: texts, file: text },
      ...{ check: flag, wait: flag, 'request-id': text },
    },
  },
  posts: {
    run: commands.posts,
    words: 1,
    options: { status: texts, from: text, until: text, limit: text },
  },
  delete: { run: commands.remove, words: 1, options: { yes: flag } },
  results: {
    run: commands.results,
    words: 0,
    options: { days: text, sort: text, limit: text },
  },
};

const start = async (args: string[]): Promise<boolean> => {
  const [name = 'help', ...rest] = args;
  if (['help', '--help', '-h'].includes(name)) {
    process.stdout.write(`${HELP}\n`);
    return true;
  }
  if (['--version', '-v'].includes(name)) {
    process.stdout.write(`${VERSION}\n`);
    return true;
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) {
    throw new Refusal(`There is no “${name}”. See: postaluma help`);
  }
  let parsed;
  try {
    parsed = parseArgs({
      args: rest,
      options: { ...FLAGS, ...command.options },
      allowPositionals: true,
    });
  } catch (error) {
    throw new Refusal(`${(error as Error).message}. See: postaluma help`);
  }
  if ((parsed.values as { help?: boolean }).help) {
    process.stdout.write(`${HELP}\n`);
    return true;
  }
  if (parsed.positionals.length > command.words) {
    throw new Refusal(`Too many words after “${name}”. See: postaluma help`);
  }
  const done = await command.run(parsed.positionals, parsed.values as Options);
  return done !== false;
};

const args = process.argv.slice(2);
try {
  // Not process.exit: a long answer in a pipe would be cut off.
  if (!(await start(args))) process.exitCode = 1;
} catch (error) {
  process.exitCode = 1;
  const isOurs = error instanceof PostalumaError || error instanceof Refusal;
  const said = isOurs ? error.message : String(error);
  const again =
    error instanceof PostalumaError &&
    error.idempotencyKey &&
    (error.status === undefined || error.status >= 500)
      ? `To try again without a second post: --request-id ${error.idempotencyKey}`
      : undefined;
  process.stderr.write(
    args.includes('--json')
      ? `${JSON.stringify({ error: said, ...(again ? { again } : {}) })}\n`
      : `${said}\n${again ? `${again}\n` : ''}`,
  );
}
