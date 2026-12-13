//! GPUI native virtualized list controller (`Tag::List`).
//! Mirrors Android `BakeRecyclerList` and iOS `BakeCollectionList`: adopts baked cold-start
//! slots `0..pool_size-1` with `viewsCreatedOnAdopt = 0` and dispatches isolated per-slot
//! `onBind(slotIndex, rowPos)` / `onUnbind(slotIndex)` during scroll.

use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SlotEvent {
    Bind { slot_index: usize, row_pos: usize },
    Unbind { slot_index: usize },
}

#[derive(Debug, Clone)]
pub struct GpuiVirtualListState {
    pub scroll_offset: f32,
    pub item_count: usize,
    pub item_height: f32,
    pub horizontal: bool,
    pub overscan: usize,
    /// Maps slot_index -> currently bound row index (`None` if unbound/recycled).
    pub slot_to_row: Vec<Option<usize>>,
    /// Maps row index -> slot_index currently displaying it.
    pub row_to_slot: HashMap<usize, usize>,
}

impl Default for GpuiVirtualListState {
    fn default() -> Self {
        Self::new(0, 64.0, false, 0)
    }
}

impl GpuiVirtualListState {
    pub fn new(item_count: usize, item_height: f32, horizontal: bool, pool_size: usize) -> Self {
        let mut slot_to_row = Vec::with_capacity(pool_size);
        let mut row_to_slot = HashMap::with_capacity(pool_size);
        // Baked cold-start invariant: slot `i` starts pre-populated with row `i`.
        for i in 0..pool_size {
            if i < item_count {
                slot_to_row.push(Some(i));
                row_to_slot.insert(i, i);
            } else {
                slot_to_row.push(None);
            }
        }
        Self {
            scroll_offset: 0.0,
            item_count,
            item_height: item_height.max(1.0),
            horizontal,
            overscan: 2,
            slot_to_row,
            row_to_slot,
        }
    }

    pub fn sync_config(&mut self, item_count: usize, item_height: f32, horizontal: bool, pool_size: usize) {
        self.item_count = item_count;
        self.item_height = item_height.max(1.0);
        self.horizontal = horizontal;
        if self.slot_to_row.len() != pool_size {
            *self = Self::new(item_count, item_height, horizontal, pool_size);
        }
    }

    pub fn max_scroll(&self, viewport_len: f32) -> f32 {
        let total = (self.item_count as f32) * self.item_height;
        (total - viewport_len).max(0.0)
    }

    /// Update scroll offset (clamped to `[0, max_scroll]`) and recycle any out-of-window slots
    /// to cover newly visible rows. Returns exact `(Bind | Unbind)` events to dispatch to JS.
    pub fn scroll_to(&mut self, next_offset: f32, viewport_len: f32) -> Vec<SlotEvent> {
        let clamped = next_offset.clamp(0.0, self.max_scroll(viewport_len));
        self.scroll_offset = clamped;
        self.rebind_window(viewport_len)
    }

    pub fn scroll_by(&mut self, delta: f32, viewport_len: f32) -> Vec<SlotEvent> {
        self.scroll_to(self.scroll_offset + delta, viewport_len)
    }

    pub fn visible_range(&self, viewport_len: f32) -> (usize, usize) {
        if self.item_count == 0 || viewport_len <= 0.0 {
            return (0, 0);
        }
        let first_raw = (self.scroll_offset / self.item_height).floor().max(0.0) as usize;
        let last_raw = ((self.scroll_offset + viewport_len) / self.item_height)
            .ceil()
            .max(0.0) as usize;
        let start = first_raw.saturating_sub(self.overscan);
        let end = (last_raw + self.overscan).min(self.item_count);
        (start, end)
    }

    pub fn rebind_window(&mut self, viewport_len: f32) -> Vec<SlotEvent> {
        let mut events = Vec::new();
        if self.slot_to_row.is_empty() || self.item_count == 0 {
            return events;
        }
        let (start, end) = self.visible_range(viewport_len);

        // 1. Collect free/recyclable slots whose bound row is outside [start, end)
        let mut free_slots = Vec::new();
        for (slot_idx, row_opt) in self.slot_to_row.iter_mut().enumerate() {
            match *row_opt {
                None => free_slots.push(slot_idx),
                Some(r) if r < start || r >= end => {
                    self.row_to_slot.remove(&r);
                    *row_opt = None;
                    free_slots.push(slot_idx);
                    events.push(SlotEvent::Unbind { slot_index: slot_idx });
                }
                _ => {}
            }
        }

        // 2. Assign free slots to any visible row not yet bound
        for row in start..end {
            if self.row_to_slot.contains_key(&row) {
                continue;
            }
            let Some(slot_idx) = free_slots.pop() else {
                break;
            };
            self.slot_to_row[slot_idx] = Some(row);
            self.row_to_slot.insert(row, slot_idx);
            events.push(SlotEvent::Bind {
                slot_index: slot_idx,
                row_pos: row,
            });
        }

        events
    }

    /// Visual offset (relative to the list viewport origin) for a bound slot.
    pub fn slot_visual_offset(&self, slot_index: usize) -> Option<(f32, f32)> {
        let row = *self.slot_to_row.get(slot_index)?.as_ref()?;
        let pos = (row as f32) * self.item_height - self.scroll_offset;
        if self.horizontal {
            Some((pos, 0.0))
        } else {
            Some((0.0, pos))
        }
    }
}
