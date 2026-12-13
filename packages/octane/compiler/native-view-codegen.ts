// @ts-ignore -- bake-native/compiler is built into packages/cli/dist/compiler.js without .d.ts
import { viewClientParts, viewDeclarations } from 'bake-native/compiler';

export function octaneViewFiles(v: any, options: any): { path: string; text: string }[] {
  const parts = viewClientParts(v, options);
  const L = [
    parts.header,
    "import { useImperativeHandle, useLayoutEffect, useRef } from 'octane';",
    "import { viewCommand } from '@bake-native/core';",
    ...parts.webRegistration,
    ...parts.wire,
    parts.doc + `export function ${v.name}(props) @{`,
  ];
  L.push(`  const el = useRef(null);`);
  L.push(`  useImperativeHandle(props.ref, () => ({`);
  L.push(`    get node() { return el.current; },`);
  L.push(...parts.commands);
  L.push(`  }), []);`);
  L.push(`  // Web: typed properties on the element (attributes would turn them into strings).`);
  L.push(`  useLayoutEffect(() => {`);
  L.push(`    const e = el.current;`);
  L.push(`    if (!WEB || !e) return;`);
  L.push(...parts.webSetters);
  L.push(`    e.flush?.();`);
  L.push(`  });`);
  L.push(`  @if (WEB) {`);
  L.push(`    <${v.tag}`);
  L.push(`      ref={el}`);
  L.push(`      class={props.class}`);
  L.push(`      style={props.style}`);
  L.push(`      id={props.id}`);
  L.push(`      hidden={props.hidden}`);
  L.push(`      role={props.role ?? '${v.role}'}`);
  L.push(`      aria-label={props['aria-label']}`);
  L.push(`      data-testid={props.testID ?? props['data-testid']}`);
  for (const e of parts.events) L.push(`      ${e.web}={${e.webHandler}}`);
  L.push(`    />`);
  L.push(`  } @else {`);
  L.push(`    <${v.tag}`);
  L.push(`      ref={el}`);
  L.push(`      data-bake-view={VIEW}`);
  L.push(`      data-bake-props={slots(props)}`);
  L.push(`      class={props.class}`);
  L.push(`      style={props.style}`);
  L.push(`      id={props.id}`);
  L.push(`      hidden={props.hidden}`);
  L.push(`      role={props.role ?? '${v.role}'}`);
  L.push(`      aria-label={props['aria-label']}`);
  L.push(`      testID={props.testID ?? props['data-testid']}`);
  for (const e of parts.events) L.push(`      ${e.native}={${e.nativeHandler}}`);
  L.push(`    />`);
  L.push(`  }`);
  L.push(`}`);
  return [
    { path: `${v.name}.tsrx`, text: L.join('\n') + '\n' },
    { path: `${v.name}.d.ts`, text: viewDeclarations(v, options.source) },
  ];
}
