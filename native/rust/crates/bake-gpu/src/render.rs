use super::*;

#[derive(Deserialize)]
pub(super) struct Pass {
    color: (Id, Option<[f64; 4]>, StoreOp),
    depth: Option<(Id, Option<f32>, StoreOp)>,
    draws: Vec<Draw>,
}

#[derive(Deserialize)]
enum Draw {
    Pipeline(Id),
    Group(u32, Id),
    Vertex(u32, Id),
    Index(Id, IndexFormat),
    Draw(u32, u32, u32, u32),
    Indexed(u32, u32, u32, i32, u32),
    Viewport(f32, f32, f32, f32, f32, f32),
    Scissor(u32, u32, u32, u32),
}

fn range(start: u32, len: u32) -> Result<std::ops::Range<u32>> {
    Ok(start..start.checked_add(len).ok_or("Draw range overflow")?)
}

impl Gpu {
    fn view(&self, id: Id) -> Result<&TextureView> {
        match self.get(id)? {
            Resource::Texture(_, v) => Ok(v),
            _ => Err("Expected a texture view".into()),
        }
    }

    pub(super) fn submit(&mut self, passes: Vec<Pass>, targets: Vec<Id>) -> Result<()> {
        let mut encoder = self.device.create_command_encoder(&Default::default());
        for desc in passes {
            let (id, clear, store) = desc.color;
            let color = RenderPassColorAttachment {
                view: self.view(id)?,
                depth_slice: None,
                resolve_target: None,
                ops: Operations {
                    load: clear.map_or(LoadOp::Load, |[r, g, b, a]| {
                        LoadOp::Clear(Color { r, g, b, a })
                    }),
                    store,
                },
            };
            let depth = if let Some((id, clear, store)) = desc.depth {
                Some(RenderPassDepthStencilAttachment {
                    view: self.view(id)?,
                    depth_ops: Some(Operations {
                        load: clear.map_or(LoadOp::Load, LoadOp::Clear),
                        store,
                    }),
                    stencil_ops: None,
                })
            } else {
                None
            };
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                color_attachments: &[Some(color)],
                depth_stencil_attachment: depth,
                ..Default::default()
            });
            for draw in desc.draws {
                match draw {
                    Draw::Pipeline(key) => {
                        let Resource::Pipeline(p) = self.get(key)? else {
                            return Err("Expected a render pipeline".into());
                        };
                        pass.set_pipeline(p);
                    }
                    Draw::Group(slot, key) => {
                        let Resource::Group(g) = self.get(key)? else {
                            return Err("Expected a bind group".into());
                        };
                        pass.set_bind_group(slot, g, &[]);
                    }
                    Draw::Vertex(slot, key) => {
                        let Resource::Buffer(b) = self.get(key)? else {
                            return Err("Expected a vertex buffer".into());
                        };
                        pass.set_vertex_buffer(slot, b.slice(..));
                    }
                    Draw::Index(key, format) => {
                        let Resource::Buffer(b) = self.get(key)? else {
                            return Err("Expected an index buffer".into());
                        };
                        pass.set_index_buffer(b.slice(..), format);
                    }
                    Draw::Draw(n, k, start, first) => pass.draw(range(start, n)?, range(first, k)?),
                    Draw::Indexed(n, k, start, base, first) => {
                        pass.draw_indexed(range(start, n)?, base, range(first, k)?)
                    }
                    Draw::Viewport(x, y, w, h, min, max) => pass.set_viewport(x, y, w, h, min, max),
                    Draw::Scissor(x, y, w, h) => pass.set_scissor_rect(x, y, w, h),
                }
            }
        }
        // Queue the copies after the draws in the same submission.
        for id in targets {
            let Some(Resource::Texture(texture, _)) = self.resources.get(&id) else {
                return Err("Expected a canvas texture".into());
            };
            self.outputs
                .entry(id)
                .or_default()
                .present(&self.device, &mut encoder, texture)?;
        }
        self.queue.submit([encoder.finish()]);
        Ok(())
    }
}
