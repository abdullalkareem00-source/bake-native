use super::*;
use std::sync::mpsc::{self, Receiver};

pub struct Frame {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

struct Pending {
    buffer: Buffer,
    ready: Receiver<std::result::Result<(), BufferAsyncError>>,
    size: (u32, u32),
    stride: u32,
}

// Keep at most one readback outstanding. The JS thread never waits for a busy
// GPU during animation.
#[derive(Default)]
pub(super) struct Output {
    pending: Option<Pending>,
    spare: Option<Buffer>,
}

impl Output {
    pub(super) fn collect(&mut self, device: &Device) -> Result<Option<Frame>> {
        let Some(pending) = &self.pending else {
            return Ok(None);
        };
        device.poll(PollType::Poll).map_err(|e| e.to_string())?;
        match pending.ready.try_recv() {
            Ok(status) => status.map_err(|e| e.to_string())?,
            Err(mpsc::TryRecvError::Empty) => return Ok(None),
            Err(_) => return Err("GPU readback cancelled".into()),
        }
        let Pending {
            buffer,
            size: (width, height),
            stride,
            ..
        } = self.pending.take().unwrap();
        let mut rgba = Vec::with_capacity((width * height * 4) as usize);
        {
            let view = buffer.slice(..).get_mapped_range();
            for row in view.chunks_exact(stride as usize) {
                rgba.extend_from_slice(&row[..width as usize * 4]);
            }
        }
        buffer.unmap();
        self.spare = Some(buffer);
        Ok(Some(Frame {
            width,
            height,
            rgba,
        }))
    }

    pub(super) fn present(
        &mut self,
        device: &Device,
        encoder: &mut CommandEncoder,
        texture: &Texture,
    ) -> Result<()> {
        if texture.format() != TextureFormat::Rgba8Unorm
            || !texture.usage().contains(TextureUsages::COPY_SRC)
        {
            return Err("Canvas requires an rgba8unorm copy source".into());
        }
        let size = (texture.width(), texture.height());
        if self.pending.is_some() {
            return Err("Canvas readback already pending".into());
        }
        let stride = (size.0 * 4).next_multiple_of(COPY_BYTES_PER_ROW_ALIGNMENT);
        let length = u64::from(stride) * u64::from(size.1);
        if length > device.limits().max_buffer_size {
            return Err("Canvas exceeds GPU readback limit".into());
        }
        let buffer = self
            .spare
            .take()
            .filter(|b| b.size() == length)
            .unwrap_or_else(|| {
                device.create_buffer(&BufferDescriptor {
                    label: None,
                    size: length,
                    usage: BufferUsages::COPY_DST | BufferUsages::MAP_READ,
                    mapped_at_creation: false,
                })
            });
        encoder.copy_texture_to_buffer(
            texture.as_image_copy(),
            TexelCopyBufferInfo {
                buffer: &buffer,
                layout: TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(stride),
                    rows_per_image: None,
                },
            },
            texture.size(),
        );
        let (tx, ready) = mpsc::channel();
        encoder.map_buffer_on_submit(&buffer, MapMode::Read, .., move |status| {
            let _ = tx.send(status);
        });
        self.pending = Some(Pending {
            buffer,
            ready,
            size,
            stride,
        });
        Ok(())
    }
}
