import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { select } from '@clack/prompts';
import { answer, interactiveTerminal } from './terminal.ts';
import { execTool } from './tool-run.ts';

// The number in an Apple Development identity's display name is a user ID.
// The team is the certificate subject's organizational unit. Only offer teams
// backed by a usable signing identity (certificate with an accessible key).
export function signingTeams(
  identities: string,
  certificates: Iterable<Pick<X509Certificate, 'subject' | 'fingerprint'>>,
) {
  const usable = new Set(
    Array.from(identities.matchAll(/\b([\da-f]{40})\s+"(?:Apple Development|iPhone Developer):/gi), (match) =>
      match[1].toUpperCase(),
    ),
  );
  const teams = new Map<string, string>();
  for (const certificate of certificates) {
    if (!usable.has(certificate.fingerprint.replaceAll(':', '').toUpperCase())) continue;
    const id = /^OU=([A-Z0-9]{10})$/m.exec(certificate.subject)?.[1];
    const name = /^O=(.+)$/m.exec(certificate.subject)?.[1];
    if (id) teams.set(id, name || 'Apple Development');
  }
  return Array.from(teams, ([id, name]) => ({ id, name }));
}

function localTeams() {
  const identities = execTool('security', ['find-identity', '-v', '-p', 'codesigning']);
  const pem = ['Apple Development', 'iPhone Developer']
    .filter((kind) => identities.includes(`"${kind}:`))
    .map((kind) => execTool('security', ['find-certificate', '-a', '-c', kind, '-p']))
    .join('\n');
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];
  return signingTeams(
    identities,
    blocks.map((block) => new X509Certificate(block)),
  );
}

export async function selectSigningTeam(root: string, team?: string, json = false) {
  if (team || process.env.DEVELOPMENT_TEAM) return team || process.env.DEVELOPMENT_TEAM;
  if (process.platform !== 'darwin') return undefined;
  const project = readFileSync(join(root, 'ios/project.yml'), 'utf8');
  if (/^\s*DEVELOPMENT_TEAM:\s*\S+/m.test(project)) return undefined;
  const hint = 'Pass --team <Apple Team ID> or set DEVELOPMENT_TEAM for iOS device signing.';
  if (json || !process.stdin.isTTY || !interactiveTerminal(process.stderr)) throw new Error(hint);
  const teams = localTeams();
  if (!teams.length) throw new Error(`No Apple Development identity found. Sign in to Xcode. ${hint}`);
  return answer(
    await select<string>({
      message: 'Choose an iOS signing team',
      output: process.stderr,
      options: teams.map(({ id, name }) => ({ value: id, label: name, hint: id })),
    }),
  );
}
