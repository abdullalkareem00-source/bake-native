//! Groups of rarely set properties of a [`crate::ComputedStyle`].
//!
//! Most elements leave whole families of properties (grid placement, anchors, shadows, ...) at
//! their initial values, so the style keeps each family behind one pointer that is null while
//! every field in it is initial (as Blink keeps its rare data): a style is then a fraction of
//! its flat size, and styles that set a family share it until one of them writes.
//!
//! Reading goes through `Deref` (`style.c1.word_break`): a null group reads as the family's
//! initial values. Writing goes through [`rare_set!`], which leaves the group alone when the
//! value is the one it already has, so a group is only allocated by a value that differs.
//! Equality is by value: a group that was written back to its initial values equals a null
//! one; [`Rare::normalize`] drops it again.

use std::ops::Deref;
use std::sync::Arc;

/// A family of properties with its initial values (one shared instance).
pub trait RareGroup: Clone + PartialEq + 'static {
    fn initial() -> &'static Self;
}

/// A [`RareGroup`] kept out of line: null while every field has its initial value.
pub struct Rare<T: RareGroup>(Option<Arc<T>>);

impl<T: RareGroup> Rare<T> {
    pub const fn new() -> Self {
        Rare(None)
    }

    /// No field was ever set to a non-initial value (or [`Self::normalize`] found none).
    pub fn is_initial_ptr(&self) -> bool {
        self.0.is_none()
    }

    /// The group to write to: allocated from the initial values when null, copied when shared.
    /// Use [`rare_set!`] for a single field (it does not allocate for an unchanged value).
    pub fn write(&mut self) -> &mut T {
        Arc::make_mut(self.0.get_or_insert_with(|| Arc::new(T::initial().clone())))
    }

    /// Back to null when every field is initial again.
    pub fn normalize(&mut self) {
        if self.0.as_deref().is_some_and(|g| g == T::initial()) {
            self.0 = None;
        }
    }
}

impl<T: RareGroup> Deref for Rare<T> {
    type Target = T;
    fn deref(&self) -> &T {
        match &self.0 {
            Some(g) => g,
            None => T::initial(),
        }
    }
}

impl<T: RareGroup> Default for Rare<T> {
    fn default() -> Self {
        Rare(None)
    }
}

impl<T: RareGroup> Clone for Rare<T> {
    fn clone(&self) -> Self {
        Rare(self.0.clone())
    }
}

impl<T: RareGroup> PartialEq for Rare<T> {
    fn eq(&self, o: &Self) -> bool {
        match (&self.0, &o.0) {
            (None, None) => true,
            (Some(a), Some(b)) => Arc::ptr_eq(a, b) || a == b,
            _ => **self == **o,
        }
    }
}

impl<T: RareGroup + std::fmt::Debug> std::fmt::Debug for Rare<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        (**self).fmt(f)
    }
}

/// `rare_set!(style.group, field, value)`: sets one field (or `field.part`) of a [`Rare`] group,
/// allocating (or unsharing) the group only when the value differs from the one it has.
#[macro_export]
macro_rules! rare_set {
    ($group:expr, $($field:ident).+, $value:expr) => {{
        let value = $value;
        if $group.$($field).+ != value {
            $group.write().$($field).+ = value;
        }
    }};
}
