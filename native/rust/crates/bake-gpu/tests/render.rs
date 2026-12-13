use bake_gpu::{Frame, Gpu};
use std::time::{Duration, Instant};

fn test_gpu() -> Option<Gpu> {
    match Gpu::new() {
        Ok(gpu) => Some(gpu),
        Err(error) => {
            eprintln!("No GPU adapter for the render test: {error}");
            None
        }
    }
}

fn read_frame(gpu: &mut Gpu, id: u32) -> Frame {
    let deadline = Instant::now() + Duration::from_secs(5);
    let poll = format!(r#"[{{"Poll":{id}}}]"#);
    loop {
        if let Some(frame) = gpu.run(poll.as_bytes(), &[]).unwrap() {
            return frame;
        }
        assert!(Instant::now() < deadline, "canvas {id} never presented");
        std::thread::sleep(Duration::from_millis(1));
    }
}

#[test]
fn unaligned_canvases_present_independently_after_the_last_submit() {
    let Some(mut gpu) = test_gpu() else { return };
    gpu.run(
        br#"[
            {"Texture":[1,65,3,"rgba8unorm",17]},
            {"Texture":[2,65,3,"rgba8unorm",17]},
            {"Submit":[[
              {"color":[1,[1,0,0,1],"store"],"draws":[]},
              {"color":[2,[0,0,1,1],"store"],"draws":[]}
            ],[1,2]]}
        ]"#,
        &[],
    )
    .unwrap();
    for (id, pixel) in [(2, [0, 0, 255, 255]), (1, [255, 0, 0, 255])] {
        let frame = read_frame(&mut gpu, id);
        assert_eq!((frame.width, frame.height), (65, 3));
        assert_eq!(frame.rgba, pixel.repeat(65 * 3));
    }
    assert!(
        gpu.run(br#"[{"Drop":1},{"Submit":[[],[1]]}]"#, &[])
            .is_err()
    );
}

#[test]
fn sampled_rgba_upload_preserves_channels_and_row_order() {
    let Some(mut gpu) = test_gpu() else { return };
    let pixels = [
        255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 0,
    ];
    gpu.run(br#"[{"Texture":[1,2,2,"rgba8unorm",23]}]"#, &[])
        .unwrap();
    assert!(gpu.run(br#"[{"WriteTexture":1}]"#, &pixels[..15]).is_err());
    gpu.run(
        br#"[
            {"WriteTexture":1},
            {"Texture":[2,2,2,"rgba8unorm",17]},
            {"Sampler":[3,"linear","linear"]},
            {"GroupLayout":[4,[[0,2,"Texture"],[1,2,"Filtering"]]]},
            {"Group":[5,4,[[0,1],[1,3]]]},
            {"Layout":[6,[4]]},
            {"Shader":[7,"@vertex fn main(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { let p = array(vec2f(-1,-1), vec2f(3,-1), vec2f(-1,3)); return vec4f(p[i],0,1); }"]},
            {"Shader":[8,"@group(0) @binding(0) var t:texture_2d<f32>; @group(0) @binding(1) var s:sampler; @fragment fn main(@builtin(position) p:vec4f) -> @location(0) vec4f { return textureSample(t,s,p.xy/2.0); }"]},
            {"Pipeline":[9,{"layout":6,"vertex":7,"fragment":8,"buffers":[],
                "topology":"triangle-list","front":"ccw","format":"rgba8unorm","mask":15}]},
            {"Submit":[[{"color":[2,[0,0,0,0],"store"],"draws":[
                {"Pipeline":9},{"Group":[0,5]},{"Draw":[3,1,0,0]}
            ]}],[2]]}
        ]"#,
        &pixels,
    ).unwrap();
    assert_eq!(read_frame(&mut gpu, 2).rgba, pixels);
}
