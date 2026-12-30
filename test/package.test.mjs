// What people get: the packed file, installed in an empty folder.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { after, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'postaluma-pack-'));
after(() => rmSync(folder, { recursive: true, force: true }));
// npm is a script on Windows, which only starts through a shell.
const npm = (args, cwd) =>
  execFileSync(`npm ${args}`, { cwd, encoding: 'utf8', shell: true });

it('works once it’s installed, and holds only what belongs in it', () => {
  const [packed] = JSON.parse(
    npm(`pack --json --ignore-scripts --pack-destination "${folder}"`, here),
  );
  for (const { path } of packed.files)
    assert.match(
      path,
      /^(dist\/[\w/-]+\.(js|d\.ts)|package\.json|README\.md|LICENSE)$/,
    );
  for (const name of ['README.md', 'LICENSE', 'dist/cli.js', 'dist/index.d.ts'])
    assert.ok(
      packed.files.some(({ path }) => path === name),
      name,
    );
  // Nobody's name or folder from the computer it was made on.
  const all = packed.files
    .map(({ path }) => readFileSync(join(here, path), 'utf8'))
    .join('\n');
  assert.ok(!all.includes(homedir()));
  assert.ok(!new RegExp(`\\b${userInfo().username}\\b`, 'i').test(all));

  writeFileSync(join(folder, 'package.json'), '{"private":true}');
  npm(`install --no-audit --no-fund "./${packed.filename}"`, folder);
  const { dependencies = {} } = JSON.parse(
    readFileSync(join(folder, 'node_modules/postaluma/package.json'), 'utf8'),
  );
  assert.deepEqual(dependencies, {});
  assert.match(
    npm('exec -- postaluma --version', folder),
    /^\d+\.\d+\.\d+\s*$/,
  );
  writeFileSync(
    join(folder, 'a.mjs'),
    `import { Postaluma } from 'postaluma';
     console.log(typeof new Postaluma({ key: 'x' }).posts.create);`,
  );
  const ran = execFileSync(process.execPath, ['a.mjs'], { cwd: folder });
  assert.equal(String(ran).trim(), 'function');
});
