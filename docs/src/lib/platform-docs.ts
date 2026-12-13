import { parseSync } from '@tsrx/oxc/parser';

export function platformDocs(source: string) {
  const { program, comments, errors } = parseSync('availability.d.ts', source, { lang: 'ts' });
  if (!program || errors.length) throw new Error(errors[0]?.message ?? 'Missing TypeScript program');
  const preceding = comments.slice().reverse();
  const result = new Map<string, { name: string; limits: Map<string, string> }>();
  for (const node of program.body) {
    if (node.type !== 'ExportNamedDeclaration' || node.exportKind !== 'type' || node.specifiers.length !== 1) {
      throw new Error('Expected one module type per availability entry');
    }
    const path = node.source?.value.match(/^\.\/modules\/([a-z0-9-]+)\/(\w+)\.native$/);
    const local = node.specifiers[0]!.local;
    if (!path || local.type !== 'Identifier' || local.name !== path[2] || result.has(path[1]!)) {
      throw new Error('Invalid or duplicate module export in registry/availability.d.ts');
    }
    const doc = preceding.find((c) => c.end <= node.start);
    if (!doc || doc.type !== 'Block' || !doc.value.startsWith('*') || source.slice(doc.end, node.start).trim()) {
      throw new Error('Missing platform documentation for ' + local.name);
    }
    const limits = new Map<string, string>();
    for (const line of doc.value.split('\n')) {
      const tag = line.trim().replace(/^\*\s*/, '');
      if (!tag) continue;
      const match = tag.match(/^@platform (\w+) (unavailable|React|Octane|\d+(?:\.\d+)*\+)$/);
      if (!match || limits.has(match[1]!)) throw new Error('Invalid or duplicate @platform for ' + local.name);
      limits.set(match[1]!, match[2]!);
    }
    if (!limits.size) throw new Error('Empty platform documentation for ' + local.name);
    result.set(path[1]!, { name: local.name, limits });
  }
  return result;
}
