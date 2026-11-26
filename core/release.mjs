// Release building from a directory on disk (Node). The format and hashing live in
// release-core.mjs, which the browser console uses too.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { buildReleaseFromFiles } from './release-core.mjs';

export * from './release-core.mjs';

function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === '.DS_Store' || name.startsWith('.git')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
}

/** Build a release from a directory. */
export async function buildRelease(dir, opts) {
  const files = walk(dir).map((path) => ({ path, data: new Uint8Array(readFileSync(join(dir, path))) }));
  return buildReleaseFromFiles(files, opts);
}
