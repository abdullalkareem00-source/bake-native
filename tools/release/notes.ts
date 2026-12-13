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
const MAX_GITHUB_RELEASE_BODY = 120_000;
const rest = log.slice(start + 1);
const end = rest.indexOf('\n## ', 1);
let body = (end < 0 ? rest : rest.slice(0, end)).split('\n').slice(1).join('\n').trim();
if (body.length > MAX_GITHUB_RELEASE_BODY) {
  const footer = `\n\n---\n\n*(Truncated to fit GitHub Releases' 125,000-character limit. See full changelog in [packages/core/CHANGELOG.md](https://github.com/gronxb/bake-native/blob/main/packages/core/CHANGELOG.md).)*`;
  const cutoff = body.lastIndexOf('\n', MAX_GITHUB_RELEASE_BODY - footer.length);
  body = body.slice(0, cutoff > 0 ? cutoff : MAX_GITHUB_RELEASE_BODY - footer.length) + footer;
}
process.stdout.write(body + '\n');
