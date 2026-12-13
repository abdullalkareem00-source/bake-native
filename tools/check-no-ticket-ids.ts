#!/usr/bin/env node
// No private tracker ids in the repository: the
// tracker is private, so no tracked file may name a Linear issue (the team key, a dash and the
// issue number). Scans every file `git ls-files` lists, skipping binaries:
//   node tools/check-no-ticket-ids.ts [file...]   (part of pnpm check, --quick too)
// Exit 1 on any match, with path:line:col, the match and the fix. Commit messages are not checked.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The team key. Kept apart from the digits so this file does not match itself. */
const TEAM = 'OCT';
/** A tracker id: the team key, a dash and a number (as `git grep -E "<key>-[0-9]+"` finds it). */
export const TICKET_ID = new RegExp(`${TEAM}-[0-9]+`, 'g');

export const HOW_TO_FIX =
  'Tracker ids never go into the repository: the tracker is private. Delete the id, or say in a few words what it refers to ' +
  '(the feature, the bug, the measurement), e.g. "(see the image pipeline)" instead of the id.';

/** Every match in `text`: [{ line, column, match }] (1-based). */
export function findTicketIds(text) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    for (const m of lines[i].matchAll(TICKET_ID)) out.push({ line: i + 1, column: m.index + 1, match: m[0] });
  }
  return out;
}

/** A binary file: a NUL byte in its first 8 KB (as git decides). */
export const isBinary = (bytes) => bytes.subarray(0, 8192).includes(0);

/** The repository's tracked files (paths relative to `root`). */
export function trackedFiles(root = repo) {
  return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20 })
    .split('\0')
    .filter(Boolean);
}

/** Violations in `files` (relative to `root`): [{ file, line, column, match }]. */
export function checkFiles(files, root = repo) {
  const out = [];
  for (const file of files) {
    const path = join(root, file);
    let bytes;
    try {
      // Only regular files: a symlink is checked where it points (if tracked), a submodule not at all.
      if (!lstatSync(path).isFile()) continue;
      bytes = readFileSync(path);
    } catch {
      continue; // deleted in the working tree
    }
    if (isBinary(bytes)) continue;
    for (const v of findTicketIds(bytes.toString('utf8'))) out.push({ file, ...v });
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const files = args.length ? args : trackedFiles();
  const violations = checkFiles(files, args.length ? process.cwd() : repo);
  if (violations.length === 0) {
    console.log(`check-no-ticket-ids: ${files.length} files, no tracker ids`);
  } else {
    for (const v of violations) console.error(`${v.file}:${v.line}:${v.column}: ${v.match}`);
    console.error(
      `\ncheck-no-ticket-ids: ${violations.length} tracker id${violations.length === 1 ? '' : 's'} in ${new Set(violations.map((v) => v.file)).size} file(s).`,
    );
    console.error(HOW_TO_FIX);
    process.exit(1);
  }
}
