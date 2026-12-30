import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const file = () =>
  join(
    process.platform === 'win32'
      ? (process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'))
      : process.env['XDG_CONFIG_HOME'] || join(homedir(), '.config'),
    'postaluma',
    'key',
  );

/** The one from `postaluma login`. The environment comes first. */
export const readKey = (): string | undefined => {
  if (process.env['POSTALUMA_KEY']) return process.env['POSTALUMA_KEY'];
  try {
    return readFileSync(file(), 'utf8').trim() || undefined;
  } catch {
    return undefined;
  }
};

/** Only its owner can read it. */
export const keepKey = (key: string): string => {
  const path = file();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  // Written anew: the mode only counts for a file that wasn't there.
  rmSync(path, { force: true });
  writeFileSync(path, `${key}\n`, { mode: 0o600 });
  return path;
};

export const forgetKey = () => rmSync(file(), { force: true });
