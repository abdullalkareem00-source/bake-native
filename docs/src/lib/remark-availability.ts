import { replaceSource } from 'fumadocs-core/mdx-plugins/stringifier';
import { availability } from './availability.ts';

type File = Parameters<typeof replaceSource>[0];
type Root = Extract<Parameters<typeof replaceSource>[1], { type: 'root' }>;

// Expand before Fumadocs indexes the page so copied Markdown includes the same information.
export function remarkAvailability() {
  return (tree: Root, file: File) => {
    tree.children.forEach((node, i, children) => {
      if (node.type !== 'mdxJsxFlowElement' || node.name !== 'Availability') return;
      const props: Record<string, string> = {};
      for (const attribute of node.attributes) {
        if (attribute.type !== 'mdxJsxAttribute') throw new Error('Use literal availability attributes');
        const { name, value } = attribute;
        if (!name || !['module', 'scope', 'targets'].includes(name) || typeof value !== 'string') {
          throw new Error('Availability accepts literal module, scope and targets attributes');
        }
        props[name] = value;
      }
      const info = availability(props);
      const label = info.platforms.join(' · ');
      replaceSource(file, node, '**' + label + '** — ' + info.version);
      children[i] = {
        position: node.position,
        type: 'paragraph',
        data: { hProperties: { className: ['docs-availability'] } },
        children: [
          ...info.platforms.map((platform) => ({
            type: 'strong' as const,
            children: [{ type: 'text' as const, value: platform }],
          })),
          { type: 'emphasis', children: [{ type: 'text', value: info.version }] },
        ],
      };
    });
  };
}
