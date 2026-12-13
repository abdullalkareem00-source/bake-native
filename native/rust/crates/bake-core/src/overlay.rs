//! Popovers, modal dialogs, top-layer stack, anchor positioning, and close-watcher stack.

use crate::node::Node;
use crate::style::Frame;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PopoverMode {
    None,
    Auto,
    Manual,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TopLayerEntry {
    pub node: *mut Node,
    pub is_modal: bool,
    pub light_dismiss: bool,
    pub prev_focus: *mut Node,
}

/// Modal geometry always comes from one window. Use either both overrides or neither.
#[derive(Debug, Clone, Copy)]
pub(crate) struct ModalViewport {
    pub size: (f32, f32),
    pub insets: [f32; 4],
}

#[derive(Debug, Clone, Default)]
pub struct OverlayStack {
    pub entries: Vec<TopLayerEntry>,
    pub close_watchers: Vec<u32>,
    modal_viewport: Option<ModalViewport>,
}

impl OverlayStack {
    pub(crate) fn modal_viewport(&self) -> Option<ModalViewport> {
        self.modal_viewport
    }

    pub(crate) fn set_modal_viewport(&mut self, next: Option<ModalViewport>) -> bool {
        let changed = match (self.modal_viewport, next) {
            (Some(old), Some(new)) => {
                (old.size.0 - new.size.0).abs() > 0.5
                    || (old.size.1 - new.size.1).abs() > 0.5
                    || (0..4).any(|i| (old.insets[i] - new.insets[i]).abs() > 0.01)
            }
            (None, None) => false,
            _ => true,
        };
        if changed {
            self.modal_viewport = next;
        }
        changed
    }

    pub fn show_popover(&mut self, node: *mut Node, light_dismiss: bool, prev_focus: *mut Node) {
        if node.is_null() {
            return;
        }
        if light_dismiss {
            // HTML popover="auto": close any non-ancestor auto popovers
            self.entries.retain(|e| e.is_modal || !e.light_dismiss || e.node == node);
        }
        if !self.entries.iter().any(|e| e.node == node) {
            self.entries.push(TopLayerEntry {
                node,
                is_modal: false,
                light_dismiss,
                prev_focus,
            });
        }
    }

    pub fn show_modal(&mut self, node: *mut Node, prev_focus: *mut Node) {
        if node.is_null() {
            return;
        }
        if !self.entries.iter().any(|e| e.node == node) {
            self.entries.push(TopLayerEntry {
                node,
                is_modal: true,
                light_dismiss: false,
                prev_focus,
            });
        }
    }

    /// Removes `node` from the top layer and returns its saved previous focus target if any.
    pub fn hide(&mut self, node: *mut Node) -> Option<*mut Node> {
        if let Some(pos) = self.entries.iter().position(|e| e.node == node) {
            let entry = self.entries.remove(pos);
            Some(entry.prev_focus)
        } else {
            None
        }
    }

    pub fn has_modal(&self) -> bool {
        self.entries.iter().any(|e| e.is_modal)
    }

    pub fn top_modal(&self) -> Option<*mut Node> {
        self.entries.iter().rev().find(|e| e.is_modal).map(|e| e.node)
    }

    pub fn is_open(&self, node: *const Node) -> bool {
        self.entries.iter().any(|e| e.node as *const Node == node)
    }

    pub fn top_layer_rank(&self, node: *const Node) -> Option<usize> {
        self.entries.iter().position(|e| e.node as *const Node == node)
    }

    pub fn is_modal(&self, node: *const Node) -> bool {
        self.entries
            .iter()
            .any(|e| e.is_modal && e.node as *const Node == node)
    }

    /// Handle Escape / Android Back press: pops top close-watcher or top dismissible overlay.
    pub fn request_close(&mut self) -> CloseAction {
        if let Some(watcher_id) = self.close_watchers.pop() {
            return CloseAction::CloseWatcher(watcher_id);
        }
        if let Some(top) = self.entries.last().copied() {
            if top.light_dismiss || top.is_modal {
                self.entries.pop();
                return CloseAction::DismissNode {
                    node: top.node,
                    restore_focus: top.prev_focus,
                };
            }
        }
        CloseAction::None
    }

    pub fn register_close_watcher(&mut self, id: u32) {
        if !self.close_watchers.contains(&id) {
            self.close_watchers.push(id);
        }
    }

    pub fn unregister_close_watcher(&mut self, id: u32) {
        self.close_watchers.retain(|&x| x != id);
    }

    pub fn remove_node(&mut self, node: *mut Node) {
        self.entries.retain(|e| e.node != node);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloseAction {
    None,
    CloseWatcher(u32),
    DismissNode {
        node: *mut Node,
        restore_focus: *mut Node,
    },
}

/// Post-layout CSS anchor positioning placement with viewport flip-block / flip-inline.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AnchorPlacement {
    pub x: f32,
    pub y: f32,
    pub flipped_block: bool,
    pub flipped_inline: bool,
}

pub fn position_anchored(
    anchor: Frame,
    popover_w: f32,
    popover_h: f32,
    viewport_w: f32,
    viewport_h: f32,
    gap: f32,
    prefer_above: bool,
) -> AnchorPlacement {
    let mut y = if prefer_above {
        anchor.y - popover_h - gap
    } else {
        anchor.y + anchor.h + gap
    };
    let mut flipped_block = false;
    if !prefer_above && y + popover_h > viewport_h && anchor.y - popover_h - gap >= 0.0 {
        y = anchor.y - popover_h - gap;
        flipped_block = true;
    } else if prefer_above && y < 0.0 && anchor.y + anchor.h + gap + popover_h <= viewport_h {
        y = anchor.y + anchor.h + gap;
        flipped_block = true;
    }
    y = y.clamp(0.0, (viewport_h - popover_h).max(0.0));

    let mut x = anchor.x;
    let mut flipped_inline = false;
    if x + popover_w > viewport_w {
        let aligned_end = anchor.x + anchor.w - popover_w;
        if aligned_end >= 0.0 {
            x = aligned_end;
            flipped_inline = true;
        }
    }
    x = x.clamp(0.0, (viewport_w - popover_w).max(0.0));

    AnchorPlacement {
        x,
        y,
        flipped_block,
        flipped_inline,
    }
}
