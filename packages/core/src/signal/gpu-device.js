import { commandEncoder, requireGpu } from './gpu-pass.js';

// Device-local handles. Batched descriptors contain ids only, with typed-array
// uploads passed separately so geometry never becomes a JSON number array.
export function createDevice(send) {
  const ids = new WeakMap();
  let serial = 0;
  let pending = [];
  let lose;
  const scopes = [];
  function id(resource) {
    const key = ids.get(resource);
    requireGpu(key !== undefined, 'invalid, destroyed or foreign resource');
    return key;
  }
  function flush(buffer, offset, length, target) {
    requireGpu(send, 'device destroyed');
    const batch = pending;
    pending = [];
    return send(JSON.stringify(batch), buffer, offset, length, target);
  }
  function make(type, args, resource = {}) {
    const key = ++serial;
    ids.set(resource, key);
    pending.push({ [type]: [key, ...args] });
    return resource;
  }
  function destroy(resource) {
    if (ids.has(resource)) {
      pending.push({ Drop: id(resource) });
      ids.delete(resource);
    }
  }
  // Keep one readback per canvas in flight. If rendering outruns the GPU,
  // present the newest texture once the current copy completes.
  function present(target, copies) {
    const texture = target.texture;
    if (target.reading) {
      target.dirty = true;
      return;
    }
    target.reading = true;
    copies.push(id(texture));
    requestAnimationFrame(function poll() {
      if (!send || !ids.has(texture)) return;
      const node = target.node();
      if (!node) {
        target.reading = false;
        return;
      }
      pending.push({ Poll: id(texture) });
      if (!flush(null, 0, 0, node)) {
        requestAnimationFrame(poll);
        return;
      }
      target.reading = false;
      target.commit();
      if (target.dirty) {
        target.dirty = false;
        submit([], [target]);
        flush();
      }
    });
  }
  function submit(passes, targets) {
    const copies = [];
    for (const target of targets) present(target, copies);
    pending.push({ Submit: [passes, copies] });
  }
  const queue = {
    writeBuffer(buffer, offset, data, start = 0, count) {
      const unit = data.BYTES_PER_ELEMENT || 1;
      const length = count === undefined ? data.byteLength - start * unit : count * unit;
      requireGpu(
        start >= 0 &&
          length >= 0 &&
          start * unit + length <= data.byteLength &&
          length % 4 === 0 &&
          offset % 4 === 0 &&
          offset >= 0 &&
          offset + length <= buffer.size,
        'invalid writeBuffer range',
      );
      pending.push({ Write: [id(buffer), offset] });
      flush(data.buffer ?? data, (data.byteOffset ?? 0) + start * unit, length);
    },
    writeTexture({ texture, mipLevel = 0, origin = {}, aspect = 'all' }, data, layout, size) {
      const key = id(texture);
      const { width, height, format, usage } = texture;
      requireGpu(
        format === 'rgba8unorm' &&
          usage & 2 &&
          mipLevel === 0 &&
          aspect === 'all' &&
          (origin.x ?? origin[0] ?? 0) === 0 &&
          (origin.y ?? origin[1] ?? 0) === 0 &&
          (origin.z ?? origin[2] ?? 0) === 0 &&
          (size.width ?? size[0]) === width &&
          (size.height ?? size[1] ?? 1) === height &&
          (size.depthOrArrayLayers ?? size[2] ?? 1) === 1,
        'writeTexture requires a full rgba8unorm texture with COPY_DST',
      );
      const { offset = 0, bytesPerRow, rowsPerImage = height } = layout;
      const length = width * height * 4;
      requireGpu(
        (bytesPerRow === width * 4 || (height === 1 && bytesPerRow === undefined)) &&
          Number.isSafeInteger(rowsPerImage) &&
          rowsPerImage >= height &&
          Number.isSafeInteger(offset) &&
          offset >= 0 &&
          offset + length <= data.byteLength,
        'writeTexture requires tightly packed RGBA rows within the data range',
      );
      pending.push({ WriteTexture: key });
      flush(data.buffer ?? data, (data.byteOffset ?? 0) + offset, length);
    },
    submit(buffers) {
      const entries = buffers.flat();
      const targets = new Set(entries.map((item) => item.target).filter(Boolean));
      submit(
        entries.map((item) => item.pass),
        targets,
      );
      flush();
    },
  };
  return {
    queue,
    features: new Set(),
    limits: {},
    lost: new Promise((resolve) => {
      lose = resolve;
    }),
    destroy() {
      send = null;
      pending = [];
      lose({ reason: 'destroyed', message: 'Device destroyed' });
    },
    createCommandEncoder() {
      return commandEncoder(id);
    },
    createBuffer({ size, usage, mappedAtCreation }) {
      requireGpu(Number.isSafeInteger(size) && size > 0 && size <= 268435456, 'invalid buffer size');
      let mapped = mappedAtCreation ? new ArrayBuffer(size) : null;
      const buffer = make('Buffer', [size, usage | (mapped ? 8 : 0)], {
        size,
        usage,
        getMappedRange(offset = 0, len = size) {
          requireGpu(mapped && !offset && len === size, 'expected a mapped buffer');
          return mapped;
        },
        unmap() {
          if (mapped) {
            queue.writeBuffer(buffer, 0, mapped);
            mapped = null;
          }
        },
        destroy() {
          destroy(buffer);
          mapped = null;
        },
      });
      return buffer;
    },
    createTexture({ size, format, usage, mipLevelCount = 1, sampleCount = 1, dimension = '2d' }) {
      const width = size.width ?? size[0],
        height = size.height ?? size[1] ?? 1;
      requireGpu(
        (size.depthOrArrayLayers ?? size[2] ?? 1) === 1 &&
          mipLevelCount === 1 &&
          sampleCount === 1 &&
          dimension === '2d',
        'only single-layer 2D textures supported',
      );
      const texture = make('Texture', [width, height, format, usage], {
        width,
        height,
        format,
        usage,
        mipLevelCount,
        sampleCount,
        dimension,
        depthOrArrayLayers: 1,
        createView(d = {}) {
          requireGpu(
            !d.baseMipLevel &&
              !d.baseArrayLayer &&
              (!d.format || d.format === format) &&
              (!d.dimension || d.dimension === '2d'),
            'only full texture views supported',
          );
          return texture;
        },
        destroy() {
          destroy(texture);
        },
      });
      return texture;
    },
    createSampler(d = {}) {
      requireGpu(
        ['addressModeU', 'addressModeV', 'addressModeW'].every((k) => !d[k] || d[k] === 'clamp-to-edge') && !d.compare,
        'only clamp-to-edge filtering supported',
      );
      return make('Sampler', [d.magFilter ?? 'nearest', d.minFilter ?? 'nearest']);
    },
    createShaderModule({ code }) {
      return make('Shader', [code]);
    },
    createBindGroupLayout({ entries }) {
      return make('GroupLayout', [
        entries.map((e) => {
          const kind =
            e.buffer && (e.buffer.type ?? 'uniform') === 'uniform' && !e.buffer.hasDynamicOffset
              ? 'Uniform'
              : e.texture &&
                  (e.texture.sampleType ?? 'float') === 'float' &&
                  (e.texture.viewDimension ?? '2d') === '2d' &&
                  !e.texture.multisampled
                ? 'Texture'
                : e.sampler && (e.sampler.type ?? 'filtering') === 'filtering'
                  ? 'Filtering'
                  : null;
          requireGpu(kind, 'unsupported bind group layout');
          return [e.binding, e.visibility, kind];
        }),
      ]);
    },
    createBindGroup({ layout, entries }) {
      return make('Group', [
        id(layout),
        entries.map(({ binding, resource: r }) => {
          requireGpu(
            !r.offset && (!r.buffer || r.size == null || r.size === r.buffer.size),
            'partial buffer binding unsupported',
          );
          return [binding, id(r.buffer ?? r)];
        }),
      ]);
    },
    createPipelineLayout({ bindGroupLayouts }) {
      return make('Layout', [bindGroupLayouts.map(id)]);
    },
    pushErrorScope(filter) {
      requireGpu(filter === 'validation', 'only validation scopes supported');
      scopes.push(null);
    },
    async popErrorScope() {
      requireGpu(scopes.length, 'missing error scope');
      return scopes.pop();
    },
    createRenderPipeline({ layout, vertex: v, fragment: f, primitive: p = {}, depthStencil: d, multisample: m = {} }) {
      const t = f.targets[0];
      requireGpu(
        f.targets.length === 1 &&
          !t.blend &&
          (m.count ?? 1) === 1 &&
          !m.alphaToCoverageEnabled &&
          !d?.stencilFront &&
          !d?.stencilBack &&
          !d?.depthBias,
        'unsupported render pipeline',
      );
      requireGpu(
        [v, f].every((s) => (s.entryPoint ?? 'main') === 'main' && !Object.keys(s.constants ?? {}).length),
        'expected main shader entry points without overrides',
      );
      const pipeline = make('Pipeline', [
        {
          layout: id(layout),
          vertex: id(v.module),
          fragment: id(f.module),
          buffers: (v.buffers ?? []).map((b) => [b.arrayStride, b.stepMode ?? 'vertex', b.attributes]),
          topology: p.topology ?? 'triangle-list',
          front: p.frontFace ?? 'ccw',
          cull: p.cullMode === 'none' ? null : p.cullMode,
          depth: d ? [d.format, d.depthWriteEnabled ?? false, d.depthCompare ?? 'always'] : null,
          format: t.format,
          mask: t.writeMask ?? 15,
        },
      ]);
      try {
        flush();
      } catch (error) {
        if (!scopes.length) throw error;
        scopes[scopes.length - 1] = error;
      }
      return pipeline;
    },
  };
}
