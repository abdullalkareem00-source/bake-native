import { existsSync, realpathSync, statSync, readFileSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { bundledFonts } from '../src/config.js';

type ConfigFont =
  | (typeof bundledFonts)[number]
  | { file: string; read: () => Buffer; family: string; weight: string; style: string };
const validWeight = (value: unknown): value is number => typeof value === 'number' && value >= 1 && value <= 1000;

// Check the container and its table bounds before a font can enter a baked first frame.
function validFont(bytes: Buffer, ext: string): boolean {
  const signature = bytes.toString('latin1', 0, 4);
  if (ext === '.woff2' || ext === '.woff') {
    const woff2 = ext === '.woff2';
    const header = woff2 ? 48 : 44;
    if (bytes.length < header || signature !== (woff2 ? 'wOF2' : 'wOFF') || bytes.readUInt32BE(8) !== bytes.length)
      return false;
    const count = bytes.readUInt16BE(12);
    if (count === 0 || bytes.readUInt32BE(16) < 12 + 16 * count) return false;
    if (woff2) {
      const compressedSize = bytes.readUInt32BE(20);
      return compressedSize > 0 && header + 2 * count + compressedSize <= bytes.length;
    }
    if (header + 20 * count > bytes.length) return false;
    for (let offset = header; offset < header + 20 * count; offset += 20)
      if (bytes.readUInt32BE(offset + 4) + bytes.readUInt32BE(offset + 8) > bytes.length) return false;
    return true;
  }
  if (bytes.length < 12) return false;
  const trueType = bytes.readUInt32BE(0) === 0x10000 || signature === 'true';
  if (!trueType && !(ext === '.otf' && signature === 'OTTO')) return false;
  const count = bytes.readUInt16BE(4);
  if (count === 0 || 12 + 16 * count > bytes.length) return false;
  const tables = new Set<string>();
  for (let offset = 12; offset < 12 + 16 * count; offset += 16) {
    if (bytes.readUInt32BE(offset + 8) + bytes.readUInt32BE(offset + 12) > bytes.length) return false;
    tables.add(bytes.toString('ascii', offset, offset + 4));
  }
  return ['cmap', 'head', 'name'].every((tag) => tables.has(tag));
}

export function configFonts(
  value: unknown,
  root: string,
  targets: string[],
  fail: (needle: string, message: string) => never,
): ConfigFont[] {
  if (value === undefined) return [];
  if (!Array.isArray(value))
    return fail(
      'fonts',
      "fonts must be an array, for example fonts: ['geist', { family: 'Brand', src: './assets/Brand.ttf' }]",
    );
  return value.map((face: unknown, i) => {
    const at = `fonts[${i}]`;
    if (typeof face === 'string') {
      return (
        bundledFonts.find((name) => name === face) ??
        fail(face, `${at}: unknown preset "${face}". Use ${bundledFonts.join(', ')} or a local { family, src } face.`)
      );
    }
    if (!face || typeof face !== 'object' || Array.isArray(face))
      return fail('fonts', `${at}: use a preset name or { family: 'Brand', src: './assets/Brand.ttf' }.`);
    for (const key of Object.keys(face))
      if (!['family', 'src', 'weight', 'style'].includes(key))
        return fail(key, `${at}.${key}: use family, src, weight or style.`);
    if (
      !('family' in face) ||
      typeof face.family !== 'string' ||
      !face.family.trim() ||
      /[\x00-\x1f]/u.test(face.family)
    )
      return fail('family', `${at}.family: use a non-empty CSS family name without control characters.`);
    if (
      !('src' in face) ||
      typeof face.src !== 'string' ||
      !face.src.trim() ||
      isAbsolute(face.src) ||
      /^(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(face.src)
    )
      return fail('src', `${at}.src: use a file relative to the app root, for example './assets/Brand.ttf'.`);
    const { src } = face;
    const ext = extname(src).toLowerCase();
    const supported = targets.includes('android')
      ? ['.ttf', '.otf']
      : targets.some((t) => t !== 'web')
        ? ['.ttf', '.otf', '.woff2']
        : ['.ttf', '.otf', '.woff2', '.woff'];
    if (!supported.includes(ext))
      return fail(
        src,
        `${at}.src: "${src}" cannot be bundled for ${targets.join(', ')}. Use ${supported.join(' or ')}.`,
      );
    const file = resolve(root, src);
    const read = () => {
      if (!existsSync(file) || !statSync(file).isFile())
        return fail(src, `${at}.src: missing font "${src}". Add this file under the app root or correct its path.`);
      const path = relative(realpathSync(root), realpathSync(file));
      if (path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path))
        return fail(
          src,
          `${at}.src: "${src}" resolves outside the app. Copy the font into the app and reference that copy.`,
        );
      const bytes = readFileSync(file);
      if (!validFont(bytes, ext))
        return fail(src, `${at}.src: "${src}" is not a readable ${ext} font. Replace it with a valid font file.`);
      return bytes;
    };
    const weight = 'weight' in face ? face.weight : 400;
    if (
      !validWeight(weight) &&
      !(Array.isArray(weight) && weight.length === 2 && weight.every(validWeight) && weight[0] <= weight[1])
    )
      return fail('weight', `${at}.weight: use a number from 1 through 1000 or an ascending range such as [100, 900].`);
    const style = 'style' in face ? face.style : 'normal';
    if (style !== 'normal' && style !== 'italic') return fail('style', `${at}.style: use 'normal' or 'italic'.`);
    return {
      file,
      read,
      family: face.family,
      weight: Array.isArray(weight) ? weight.join(' ') : String(weight),
      style,
    };
  });
}
