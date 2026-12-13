#!/usr/bin/env node
// The release notes of one version: its section of packages/core/CHANGELOG.md (written by
// `changeset version`), for the GitHub release.
//   node tools/release/notes.ts <version>   (Markdown on stdout)
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const version = process.argv[2];
const log = readFileSync(join(repo, 'packages/core/CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
const start = log.indexOf(`\n## ${version}\n`);
if (!version || start < 0) {
  console.error(`no "## ${version}" section in packages/core/CHANGELOG.md`);
  process.exit(1);
}
const rest = log.slice(start + 1);
const end = rest.indexOf('\n## ', 1);
process.stdout.write((end < 0 ? rest : rest.slice(0, end)).split('\n').slice(1).join('\n').trim() + '\n');
