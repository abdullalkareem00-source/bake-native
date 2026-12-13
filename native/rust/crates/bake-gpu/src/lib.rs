//! The native WebGPU render path. Resources belong to one JS device and never
//! cross runtimes. Only descriptors cross as JSON. Buffer contents stay binary.
mod pipeline;
mod present;
mod render;

pub use present::Frame;
use serde::Deserialize;
use std::collections::HashMap;
use wgpu::*;

type Id = u32;
type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize)]
enum Command {
    Buffer(Id, u64, u32),
    Texture(Id, u32, u32, TextureFormat, u32),
    Sampler(Id, FilterMode, FilterMode),
    Shader(Id, String),
    GroupLayout(Id, Vec<(u32, u32, Binding)>),
    Group(Id, Id, Vec<(u32, Id)>),
    Layout(Id, Vec<Id>),
    Pipeline(Id, pipeline::Pipeline),
    Write(Id, u64),
    WriteTexture(Id),
    Submit(Vec<render::Pass>, Vec<Id>),
    Poll(Id),
    Drop(Id),
}

#[derive(Deserialize)]
enum Binding {
    Uniform,
    Filtering,
    Texture,
}

enum Resource {
    Buffer(Buffer),
    Texture(Texture, TextureView),
    Sampler(Sampler),
    Shader(ShaderModule),
    GroupLayout(BindGroupLayout),
    Group(BindGroup),
    Layout(PipelineLayout),
    Pipeline(RenderPipeline),
}

pub struct Gpu {
    device: Device,
    queue: Queue,
    resources: HashMap<Id, Resource>,
    outputs: HashMap<Id, present::Output>,
}

impl Gpu {
    pub fn new() -> Result<Self> {
        let instance = Instance::default();
        let adapter =
            pollster::block_on(instance.request_adapter(&RequestAdapterOptions::default()))
                .map_err(|e| e.to_string())?;
        let (device, queue) = pollster::block_on(
            adapter.request_device(&DeviceDescriptor {
                required_limits: Limits::downlevel_webgl2_defaults()
                    .using_resolution(adapter.limits())
                    .using_alignment(adapter.limits()),
                ..Default::default()
            }),
        )
        .map_err(|e| e.to_string())?;
        Ok(Self {
            device,
            queue,
            resources: HashMap::new(),
            outputs: HashMap::new(),
        })
    }

    fn get(&self, id: Id) -> Result<&Resource> {
        self.resources
            .get(&id)
            .ok_or_else(|| format!("Unknown GPU resource {id}"))
    }

    pub fn run(&mut self, json: &[u8], bytes: &[u8]) -> Result<Option<Frame>> {
        let commands: Vec<Command> = serde_json::from_slice(json).map_err(|e| e.to_string())?;
        // Polling an existing mapping issues no GPU work and reports its own errors.
        if let [Command::Poll(id)] = commands.as_slice() {
            return self.collect(*id);
        }
        let validation = self.device.push_error_scope(ErrorFilter::Validation);
        let memory = self.device.push_error_scope(ErrorFilter::OutOfMemory);
        let internal = self.device.push_error_scope(ErrorFilter::Internal);
        let result = self.execute(commands, bytes);
        for guard in [internal, memory, validation] {
            if let Some(error) = pollster::block_on(guard.pop()) {
                return Err(error.to_string());
            }
        }
        result
    }

    fn collect(&mut self, id: Id) -> Result<Option<Frame>> {
        self.outputs
            .get_mut(&id)
            .ok_or("No outstanding canvas frame")?
            .collect(&self.device)
    }

    fn execute(&mut self, commands: Vec<Command>, bytes: &[u8]) -> Result<Option<Frame>> {
        let mut frame = None;
        for command in commands {
            let (id, resource) = match command {
                Command::Buffer(id, size, usage) => {
                    if size == 0 || size > self.device.limits().max_buffer_size {
                        return Err("GPU buffer too large".into());
                    }
                    (
                        id,
                        Resource::Buffer(self.device.create_buffer(&BufferDescriptor {
                            label: None,
                            size,
                            usage: BufferUsages::from_bits(usage).ok_or("Invalid buffer usage")?,
                            mapped_at_creation: false,
                        })),
                    )
                }
                Command::Texture(id, width, height, format, usage) => {
                    let limit = self.device.limits().max_texture_dimension_2d;
                    if width == 0 || height == 0 || width > limit || height > limit {
                        return Err("Invalid GPU texture size".into());
                    }
                    let texture = self.device.create_texture(&TextureDescriptor {
                        label: None,
                        size: Extent3d {
                            width,
                            height,
                            depth_or_array_layers: 1,
                        },
                        mip_level_count: 1,
                        sample_count: 1,
                        dimension: TextureDimension::D2,
                        format,
                        usage: TextureUsages::from_bits(usage).ok_or("Invalid texture usage")?,
                        view_formats: &[],
                    });
                    let view = texture.create_view(&Default::default());
                    (id, Resource::Texture(texture, view))
                }
                Command::Sampler(id, mag_filter, min_filter) => (
                    id,
                    Resource::Sampler(self.device.create_sampler(&SamplerDescriptor {
                        mag_filter,
                        min_filter,
                        ..Default::default()
                    })),
                ),
                Command::Shader(id, code) => (
                    id,
                    Resource::Shader(self.device.create_shader_module(ShaderModuleDescriptor {
                        label: None,
                        source: ShaderSource::Wgsl(code.into()),
                    })),
                ),
                Command::GroupLayout(id, bindings) => {
                    let entries = bindings
                        .into_iter()
                        .map(|(binding, stages, kind)| {
                            Ok(BindGroupLayoutEntry {
                                binding,
                                visibility: ShaderStages::from_bits(stages)
                                    .ok_or("Invalid shader stages")?,
                                ty: match kind {
                                    Binding::Uniform => BindingType::Buffer {
                                        ty: BufferBindingType::Uniform,
                                        has_dynamic_offset: false,
                                        min_binding_size: None,
                                    },
                                    Binding::Filtering => {
                                        BindingType::Sampler(SamplerBindingType::Filtering)
                                    }
                                    Binding::Texture => BindingType::Texture {
                                        sample_type: TextureSampleType::Float { filterable: true },
                                        view_dimension: TextureViewDimension::D2,
                                        multisampled: false,
                                    },
                                },
                                count: None,
                            })
                        })
                        .collect::<Result<Vec<_>>>()?;
                    (
                        id,
                        Resource::GroupLayout(self.device.create_bind_group_layout(
                            &BindGroupLayoutDescriptor {
                                label: None,
                                entries: &entries,
                            },
                        )),
                    )
                }
                Command::Group(id, layout, bindings) => {
                    let Resource::GroupLayout(layout) = self.get(layout)? else {
                        return Err("Expected a bind group layout".into());
                    };
                    let entries = bindings
                        .into_iter()
                        .map(|(binding, key)| {
                            Ok(BindGroupEntry {
                                binding,
                                resource: match self.get(key)? {
                                    Resource::Buffer(b) => b.as_entire_binding(),
                                    Resource::Sampler(s) => BindingResource::Sampler(s),
                                    Resource::Texture(_, v) => BindingResource::TextureView(v),
                                    _ => return Err("Invalid binding resource".into()),
                                },
                            })
                        })
                        .collect::<Result<Vec<_>>>()?;
                    (
                        id,
                        Resource::Group(self.device.create_bind_group(&BindGroupDescriptor {
                            label: None,
                            layout,
                            entries: &entries,
                        })),
                    )
                }
                Command::Layout(id, groups) => {
                    let layouts = groups
                        .into_iter()
                        .map(|key| match self.get(key)? {
                            Resource::GroupLayout(g) => Ok(Some(g)),
                            _ => Err("Expected a bind group layout".into()),
                        })
                        .collect::<Result<Vec<_>>>()?;
                    (
                        id,
                        Resource::Layout(self.device.create_pipeline_layout(
                            &PipelineLayoutDescriptor {
                                label: None,
                                bind_group_layouts: &layouts,
                                immediate_size: 0,
                            },
                        )),
                    )
                }
                Command::Pipeline(id, p) => (id, Resource::Pipeline(self.pipeline(p)?)),
                Command::Write(id, offset) => {
                    let Resource::Buffer(b) = self.get(id)? else {
                        return Err("Expected a buffer".into());
                    };
                    if offset > b.size() || bytes.len() as u64 > b.size() - offset {
                        return Err("GPU write out of range".into());
                    }
                    self.queue.write_buffer(b, offset, bytes);
                    continue;
                }
                Command::WriteTexture(id) => {
                    let Resource::Texture(texture, _) = self.get(id)? else {
                        return Err("Expected a texture".into());
                    };
                    let row = texture.width() * 4;
                    if texture.format() != TextureFormat::Rgba8Unorm
                        || !texture.usage().contains(TextureUsages::COPY_DST)
                        || bytes.len() as u64 != u64::from(row) * u64::from(texture.height())
                    {
                        return Err("Invalid RGBA texture upload".into());
                    }
                    self.queue.write_texture(
                        texture.as_image_copy(),
                        bytes,
                        TexelCopyBufferLayout {
                            offset: 0,
                            bytes_per_row: Some(row),
                            rows_per_image: None,
                        },
                        texture.size(),
                    );
                    continue;
                }
                Command::Submit(passes, targets) => {
                    self.submit(passes, targets)?;
                    continue;
                }
                Command::Poll(id) => {
                    frame = self.collect(id)?;
                    continue;
                }
                Command::Drop(id) => {
                    self.outputs.remove(&id);
                    self.resources.remove(&id);
                    continue;
                }
            };
            self.resources.insert(id, resource);
        }
        Ok(frame)
    }
}
