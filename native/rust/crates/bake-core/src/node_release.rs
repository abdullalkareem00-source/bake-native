/// A queued release can reclaim only a detached, unreferenced, non-root node.
pub fn can_reclaim_queued(is_root: bool, attached: bool, has_refs: bool) -> bool {
    !is_root && !attached && !has_refs
}
