import { stripVTControlCharacters } from 'node:util';

/** Texts from the network can't move the cursor or change the colours. */
const plain = (text: string) =>
  stripVTControlCharacters(text)
    .replace(/\s+/g, ' ')
    .replace(/\p{Cc}/gu, '')
    .trim();

export const short = (text: string, length = 50) => {
  const letters = [...plain(text)];
  return letters.length > length
    ? `${letters.slice(0, length - 1).join('')}…`
    : letters.join('');
};

/** Columns, each as wide as its widest cell. */
export const table = (rows: ReadonlyArray<readonly string[]>): string => {
  const clean = rows.map((row) => row.map(plain));
  const widths = (clean[0] ?? []).map((_, i) =>
    Math.max(...clean.map((row) => [...(row[i] ?? '')].length)),
  );
  return clean
    .map((row) =>
      row
        .map((cell, i) => cell + ' '.repeat(widths[i]! - [...cell].length))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
};

/** The answer, and nothing else. */
export const say = (text: string) => process.stdout.write(`${text}\n`);
/** Good to know, for a person. */
export const mention = (text: string) => process.stderr.write(`${text}\n`);
