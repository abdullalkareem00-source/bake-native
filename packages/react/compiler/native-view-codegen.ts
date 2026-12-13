import { basename, dirname, relative, resolve } from 'node:path';
// @ts-ignore -- bake-native/compiler is built into packages/cli/dist/compiler.js without .d.ts
import { viewClientParts, viewDeclarations } from 'bake-native/compiler';

function reactViewComponent(v, { source, web }) {
  const parts = viewClientParts(v, { source, web });
  const L = [
    parts.header,
    `import { createElement, useImperativeHandle, ${web ? 'useLayoutEffect, ' : ''}useRef } from 'react';`,
    "import { viewCommand } from '@bake-native/react';",
    ...parts.webRegistration,
    ...parts.wire,
    parts.doc + `export function ${v.name}(props) {`,
  ];
  L.push(`  const el = useRef(null);`);
  L.push(`  useImperativeHandle(props.ref, () => ({`);
  L.push(`    get node() { return el.current; },`);
  L.push(...parts.commands);
  L.push(`  }), []);`);
  if (web) {
    L.push(`  // Web: typed properties on the element (attributes would turn them into strings).`);
    L.push(`  useLayoutEffect(() => {`);
    L.push(`    const e = el.current;`);
    L.push(`    if (!WEB || !e) return;`);
    L.push(...parts.webSetters);
    L.push(`    e.flush?.();`);
    L.push(`  });`);
  }
  L.push(`  const box = {`);
  L.push(`    ref: el, className: props.className, style: props.style, id: props.id, hidden: props.hidden,`);
  L.push(
    `    role: props.role ?? '${v.role}', 'aria-label': props['aria-label'], 'data-testid': props.testID ?? props['data-testid'],`,
  );
  L.push(`  };`);
  if (web) {
    L.push(`  if (WEB) return createElement('${v.tag}', {`);
    L.push(`    ...box,`);
    for (const e of parts.events) L.push(`    ${e.web}: ${e.webHandler},`);
    L.push(`  });`);
  }
  L.push(`  return createElement('${v.tag}', {`);
  L.push(`    ...box, 'data-bake-view': VIEW, 'data-bake-props': slots(props),`);
  for (const e of parts.events) L.push(`    ${e.native}: ${e.nativeHandler},`);
  L.push(`  });`);
  L.push(`}`);
  return L.join('\n') + '\n';
}

export function reactViewFiles(v, { source, web, targets }) {
  const webImport = targets && !targets.includes('web') ? null : web;
  return [
    { path: `${v.name}.js`, text: reactViewComponent(v, { source, web: webImport }) },
    {
      path: `${v.name}.d.ts`,
      text: viewDeclarations(v, source, {
        from: '@bake-native/react',
        box: `Omit<BakeNativeViewBoxProps<${v.name}Ref>, 'class' | 'style' | 'ref'>`,
        boxFields: `  className?: string;\n  style?: import('react').CSSProperties;\n  ref?: import('react').Ref<${v.name}Ref>;\n`,
        result: "import('react').ReactElement",
      }),
    },
  ];
}

// Only the component the generator writes for this app's spec may emit its marker and slots.
// --out can place the component anywhere, and changes its relative web implementation import.
export function reactViewWrapper(root: any, catalog: any) {
  const files = new Map<string, any>(
    catalog.filter((v: any) => v.source === 'app').map((v: any) => [v.name + '.js', v]),
  );
  return (file, source) => {
    const view = files.get(basename(file));
    if (!view) return;
    const implementation = resolve(root, dirname(view.file), view.name + '.web.js');
    const web = relative(dirname(file), implementation).replaceAll('\\', '/');
    const text = source.replace(/\r\n/g, '\n');
    const options = { source: basename(view.file), web: web.startsWith('.') ? web : './' + web };
    if (text === reactViewComponent(view.spec, options)) return view;
    if (text === reactViewComponent(view.spec, { ...options, web: null })) return { ...view, nativeOnly: true };
    if (text.includes("'data-bake-custom-type'") && text.includes(view.spec.signature)) {
      return { ...view, nativeOnly: true };
    }
  };
}
