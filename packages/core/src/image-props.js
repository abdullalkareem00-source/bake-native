const objectFit = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'scale-down' };

export function imageFit(mode) {
  if (mode == null) return objectFit.cover;
  if (!Object.hasOwn(objectFit, mode)) {
    throw new Error('Unsupported Image resizeMode. Use cover, contain, stretch or center.');
  }
  return objectFit[mode];
}

export function imageSource(source) {
  if (source == null) return undefined;
  if (typeof source === 'string' && source.trim()) return source;
  if (
    typeof source === 'object' &&
    Object.hasOwn(source, 'uri') &&
    Object.keys(source).length === 1 &&
    typeof source.uri === 'string' &&
    source.uri.trim()
  )
    return source.uri;
  throw new Error(
    'Image source must be an imported image or a single { uri } object. Import local images at the top of the file.',
  );
}
