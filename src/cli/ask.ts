import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

/** Somebody is there to answer. */
export const canAsk = () => !!process.stdin.isTTY && !!process.stderr.isTTY;

/** Asks on stderr, so stdout has only the answer. */
export const ask = async (question: string, isHidden = false) => {
  // A hidden prompt writes nothing by itself, the other one shows the question.
  if (isHidden) process.stderr.write(question);
  const lines = createInterface({
    input: process.stdin,
    output: isHidden
      ? new Writable({ write: (_chunk, _encoding, done) => done() })
      : process.stderr,
    terminal: true,
  });
  const stop = new AbortController();
  // Ctrl+C and Ctrl+D: an answer that never comes.
  lines.once('SIGINT', () => stop.abort());
  lines.once('close', () => stop.abort());
  try {
    return (
      await lines.question(isHidden ? '' : question, { signal: stop.signal })
    ).trim();
  } catch {
    return '';
  } finally {
    lines.close();
    if (isHidden) process.stderr.write('\n');
  }
};
