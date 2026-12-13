export const SVG_CHILD_TAGS = new Set([
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'defs',
  'symbol',
  'use',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'tspan',
  'title',
  'desc',
  'text',
]);

function escapeXml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SVG_ATTR_MAP = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeDashoffset: 'stroke-dashoffset',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  clipPath: 'clip-path',
  stopColor: 'stop-color',
  stopOpacity: 'stop-opacity',
  gradientUnits: 'gradientUnits',
  viewBox: 'viewBox',
  preserveAspectRatio: 'preserveAspectRatio',
};

function serializeSvgNode(rec) {
  if (rec.type === '#text') return escapeXml(rec.textValue || '');
  let tag = rec.type;
  let out = '<' + tag;
  const props = rec.props || {};
  const classes = props.class ?? props.className;
  if (classes) out += ` class="${escapeXml(classes)}"`;
  for (const k of Object.keys(props)) {
    if (k === 'children' || k === 'style' || k === 'class' || k === 'className' || k.startsWith('on')) continue;
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    const attrName = SVG_ATTR_MAP[k] || k;
    out += ` ${attrName}="${escapeXml(v === true ? 'true' : v)}"`;
  }
  if (props.style && typeof props.style === 'object') {
    const css = Object.entries(props.style)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`)
      .join(';');
    if (css) out += ` style="${escapeXml(css)}"`;
  }
  if (!rec.children.length) return out + '/>';
  out += '>';
  for (let i = 0; i < rec.children.length; i++) {
    out += serializeSvgNode(rec.children[i]);
  }
  return out + `</${tag}>`;
}

export function flushDirtySvgs(bn, dirtySvgs) {
  if (dirtySvgs.size === 0) return;
  for (const svgRec of dirtySvgs) {
    if (!svgRec.handle || svgRec.destroyed) continue;
    const xml = serializeSvgNode(svgRec);
    bn.customPayload(svgRec.handle, xml);
  }
  dirtySvgs.clear();
}
