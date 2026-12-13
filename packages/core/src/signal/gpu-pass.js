export function requireGpu(condition, message) {
  if (!condition) throw new Error('WebGPU: ' + message);
}

export function commandEncoder(id) {
  const passes = [];
  let active = false;
  let finished = false;
  return {
    beginRenderPass({ colorAttachments, depthStencilAttachment: depth }) {
      requireGpu(!active && !finished, 'encoder is locked');
      const [color] = colorAttachments;
      requireGpu(
        colorAttachments.length === 1 && !color.resolveTarget && !depth?.stencilLoadOp,
        'expected one color target without MSAA or stencil',
      );
      const value = color.clearValue ?? [0, 0, 0, 0];
      const clear = Array.isArray(value) ? value : [value.r, value.g, value.b, value.a];
      const draws = [];
      const pass = {
        color: [id(color.view), color.loadOp === 'clear' ? clear : null, color.storeOp],
        depth: depth
          ? [id(depth.view), depth.depthLoadOp === 'clear' ? depth.depthClearValue : null, depth.depthStoreOp]
          : null,
        draws,
      };
      const target = color.view.target;
      active = true;
      let ended = false;
      function record(op, args) {
        requireGpu(!ended, 'render pass already ended');
        draws.push({ [op]: args });
      }
      return {
        setPipeline(p) {
          record('Pipeline', id(p));
        },
        setBindGroup(slot, g, offsets) {
          requireGpu(!offsets?.length, 'dynamic offsets unsupported');
          record('Group', [slot, id(g)]);
        },
        setVertexBuffer(slot, b, offset = 0, size = b.size) {
          requireGpu(!offset && size === b.size, 'partial vertex binding unsupported');
          record('Vertex', [slot, id(b)]);
        },
        setIndexBuffer(b, format, offset = 0, size = b.size) {
          requireGpu(!offset && size === b.size, 'partial index binding unsupported');
          record('Index', [id(b), format]);
        },
        draw(count, instances = 1, first = 0, base = 0) {
          record('Draw', [count, instances, first, base]);
        },
        drawIndexed(count, instances = 1, first = 0, base = 0, start = 0) {
          record('Indexed', [count, instances, first, base, start]);
        },
        setViewport(...args) {
          record('Viewport', args);
        },
        setScissorRect(...args) {
          record('Scissor', args);
        },
        end() {
          requireGpu(!ended, 'render pass already ended');
          active = false;
          ended = true;
          passes.push({ pass, target });
        },
      };
    },
    finish() {
      requireGpu(!active && !finished, 'encoder is locked');
      finished = true;
      return passes;
    },
  };
}
