use super::*;

#[derive(Deserialize)]
pub(super) struct Pipeline {
    layout: Id,
    vertex: Id,
    fragment: Id,
    buffers: Vec<(u64, VertexStepMode, Vec<VertexAttribute>)>,
    topology: PrimitiveTopology,
    front: FrontFace,
    cull: Option<Face>,
    depth: Option<(TextureFormat, bool, CompareFunction)>,
    format: TextureFormat,
    mask: u32,
}

impl Gpu {
    pub(super) fn pipeline(&self, p: Pipeline) -> Result<RenderPipeline> {
        let Resource::Shader(vertex) = self.get(p.vertex)? else {
            return Err("Expected a vertex shader".into());
        };
        let Resource::Shader(fragment) = self.get(p.fragment)? else {
            return Err("Expected a fragment shader".into());
        };
        let Resource::Layout(layout) = self.get(p.layout)? else {
            return Err("Expected a pipeline layout".into());
        };
        let buffers = p
            .buffers
            .iter()
            .map(|(stride, step, attributes)| VertexBufferLayout {
                array_stride: *stride,
                step_mode: *step,
                attributes,
            })
            .collect::<Vec<_>>();
        Ok(self
            .device
            .create_render_pipeline(&RenderPipelineDescriptor {
                label: None,
                layout: Some(layout),
                vertex: VertexState {
                    module: vertex,
                    entry_point: Some("main"),
                    compilation_options: Default::default(),
                    buffers: &buffers,
                },
                fragment: Some(FragmentState {
                    module: fragment,
                    entry_point: Some("main"),
                    compilation_options: Default::default(),
                    targets: &[Some(ColorTargetState {
                        format: p.format,
                        blend: None,
                        write_mask: ColorWrites::from_bits(p.mask).ok_or("Invalid color mask")?,
                    })],
                }),
                primitive: PrimitiveState {
                    topology: p.topology,
                    front_face: p.front,
                    cull_mode: p.cull,
                    ..Default::default()
                },
                depth_stencil: p.depth.map(|(format, write, compare)| DepthStencilState {
                    format,
                    depth_write_enabled: Some(write),
                    depth_compare: Some(compare),
                    stencil: Default::default(),
                    bias: Default::default(),
                }),
                multisample: Default::default(),
                multiview_mask: None,
                cache: None,
            }))
    }
}
