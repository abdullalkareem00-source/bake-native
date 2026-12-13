package com.bakenative

import android.content.Context
import android.graphics.Canvas
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Native Android RecyclerView-backed List for BakeNative:
 * - Adopts baked cold-start slots `0..poolSize-1` with `viewsCreatedOnAdopt = 0`.
 * - Dispatches isolated per-slot `onBind(slotIndex, position)` and `onUnbind(slotIndex)`.
 * - Clips its own viewport in `draw(canvas)` so scrolled-off rows never overdraw sibling headers.
 */
class BakeRecyclerList(context: Context) : RecyclerView(context), BakeFramedView {
    private val boxBackground = BakeBoxDrawable()

    /** Each side's border width, px, when they differ (after `applyVisual`). */
    internal fun applyBorderWidths(top: Float, right: Float, bottom: Float, left: Float) =
        boxBackground.applyBorderWidths(top, right, bottom, left)
    private val density: Float = context.resources.displayMetrics.density

    private var frameL = 0
    private var frameT = 0
    private var frameR = 0
    private var frameB = 0

    private var configuredItemCount: Int = 0
    private var itemHeightPx: Int = (64f * density).roundToInt()
    private var horizontal: Boolean = false

    private val slots = ArrayList<View>()
    private val slotOwners = HashMap<Int, SlotViewHolder>()
    private var nextFreeSlot = 0
    private var relayoutPosted = false
    private var adapterPrimed = false

    private var onBindSlot: ((slotIndex: Int, position: Int) -> Unit)? = null
    private var onUnbindSlot: ((slotIndex: Int) -> Unit)? = null

    /** The core places a slot in page coordinates (client rects, accessibility frames) at the row
     *  this recycler bound it to, less the list's scroll (dp): the host reports both. */
    internal var onSlotRow: ((slotIndex: Int, row: Int) -> Unit)? = null
    internal var onScrollOffset: ((xDp: Float, yDp: Float) -> Unit)? = null

    private val slotAdapter = SlotAdapter()
    private val linearLayoutManager = LinearLayoutManager(context, VERTICAL, false)

    init {
        layoutManager = linearLayoutManager
        setHasFixedSize(true)
        itemAnimator = null
        // Keep cache size 0 so scrolled-off rows immediately return to RecycledViewPool
        // instead of holding fixed JS virtual-list slots hostage offscreen.
        setItemViewCacheSize(0)
        recycledViewPool.setMaxRecycledViews(0, 32)
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false
        overScrollMode = OVER_SCROLL_NEVER
        adapter = slotAdapter
        addOnScrollListener(object : OnScrollListener() {
            override fun onScrollStateChanged(recyclerView: RecyclerView, newState: Int) {
                if (newState == SCROLL_STATE_DRAGGING) {
                    dismissKeyboardForUserInteraction(recyclerView)
                }
            }

            override fun onScrolled(recyclerView: RecyclerView, dx: Int, dy: Int) {
                reportScrollOffset()
            }
        })
    }

    fun setListConfig(itemCount: Int, itemHeightDp: Float, isHorizontal: Boolean = false) {
        val nextH = max(1, (itemHeightDp * density).roundToInt())
        val orientationChanged = horizontal != isHorizontal
        val changed = configuredItemCount != itemCount || itemHeightPx != nextH || orientationChanged
        configuredItemCount = itemCount
        itemHeightPx = nextH
        if (orientationChanged) {
            horizontal = isHorizontal
            linearLayoutManager.orientation = if (isHorizontal) HORIZONTAL else VERTICAL
        }
        if (changed && slots.isNotEmpty()) {
            slotAdapter.notifyDataSetChanged()
            adapterPrimed = true
            layoutSelfNow()
        }
    }

    fun setBindHandlers(
        onBind: ((slotIndex: Int, position: Int) -> Unit)?,
        onUnbind: ((slotIndex: Int) -> Unit)?,
    ) {
        onBindSlot = onBind
        onUnbindSlot = onUnbind
    }

    fun registerSlot(index: Int, slotView: View) {
        if (slots.contains(slotView)) return
        if (index in 0..slots.size) {
            slots.add(index, slotView)
        } else {
            slots.add(slotView)
        }
        if (configuredItemCount > 0 && !adapterPrimed && frameR > frameL && frameB > frameT) {
            scheduleRelayout()
        }
    }

    fun unregisterSlot(slotView: View) {
        (slotView.parent as? ViewGroup)?.removeView(slotView)
        slots.remove(slotView)
    }

    val registeredSlotCount: Int
        get() = slots.size

    override fun applyFrame(l: Int, t: Int, r: Int, b: Int) {
        val changed = frameL != l || frameT != t || frameR != r || frameB != b ||
            width != (r - l) || height != (b - t)
        frameL = l; frameT = t; frameR = r; frameB = b
        if (changed || !adapterPrimed) {
            layoutSelfNow()
        }
    }

    override fun applyVisual(
        bgArgb: Int,
        rTL: Float,
        rTR: Float,
        rBR: Float,
        rBL: Float,
        borderWidthPx: Float,
        borderArgb: Int,
        opacity: Float,
        overflowClip: Boolean,
        elevationPx: Float,
        zIndex: Int,
        borderStyle: Int,
    ) {
        applyBoxBackground(boxBackground, bgArgb, rTL, rTR, rBR, rBL, borderWidthPx, borderArgb, borderStyle)
        if (alpha != opacity) alpha = opacity
        val tz = zIndex.toFloat()
        if (translationZ != tz) translationZ = tz
    }

    override fun draw(canvas: Canvas) {
        // Parent BakeView sets clipChildren = false, so RecyclerView clips its own viewport
        // to prevent scrolled-off ViewHolders from drawing over sibling headers.
        val save = canvas.save()
        canvas.clipRect(0, 0, width, height)
        super.draw(canvas)
        canvas.restoreToCount(save)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (configuredItemCount > 0 && slots.isNotEmpty() && !adapterPrimed) {
            slotAdapter.notifyDataSetChanged()
            adapterPrimed = true
            layoutSelfNow()
        }
    }

    override fun requestLayout() {
        super.requestLayout()
        scheduleRelayout()
    }

    private fun scheduleRelayout() {
        if (!relayoutPosted && frameR > frameL && frameB > frameT) {
            relayoutPosted = true
            post {
                relayoutPosted = false
                if (configuredItemCount > 0 && slots.isNotEmpty() && !adapterPrimed) {
                    slotAdapter.notifyDataSetChanged()
                    adapterPrimed = true
                }
                layoutSelfNow()
            }
        }
    }

    private fun layoutSelfNow() {
        val w = frameR - frameL
        val h = frameB - frameT
        if (w <= 0 || h <= 0) {
            // No rows to lay out, but the box is still at its frame (0 tall, as Chromium's).
            layout(frameL, frameT, frameR, frameB)
            return
        }
        if (configuredItemCount > 0 && slots.isNotEmpty() && !adapterPrimed) {
            slotAdapter.notifyDataSetChanged()
            adapterPrimed = true
        }
        measure(
            MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
        )
        layout(frameL, frameT, frameR, frameB)
    }

    /** The scroll along the list, px: the first laid-out row's offset less how far it has moved
     *  past the start (every row is `itemHeightPx` long). */
    private fun reportScrollOffset() {
        val cb = onScrollOffset ?: return
        val first = getChildAt(0) ?: return
        val row = getChildAdapterPosition(first)
        if (row == NO_POSITION) return
        val along = row * itemHeightPx - if (horizontal) first.left - paddingLeft else first.top - paddingTop
        if (horizontal) cb(along / density, 0f) else cb(0f, along / density)
    }

    private class SlotViewHolder(
        val container: FrameLayout,
        var slotIndex: Int,
        var boundRow: Int,
        var isBound: Boolean,
    ) : ViewHolder(container)

    private fun attachSlotToHolder(slotIdx: Int, holder: SlotViewHolder) {
        val prevOwner = slotOwners[slotIdx]
        if (prevOwner != null && prevOwner !== holder) {
            if (prevOwner.isBound) {
                prevOwner.isBound = false
                onUnbindSlot?.invoke(slotIdx)
            }
            prevOwner.slotIndex = -1
        }
        val slotView = slots[slotIdx]
        (slotView.parent as? ViewGroup)?.removeView(slotView)
        val childLp = if (horizontal) {
            FrameLayout.LayoutParams(itemHeightPx, FrameLayout.LayoutParams.MATCH_PARENT)
        } else {
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, itemHeightPx)
        }
        holder.container.addView(slotView, childLp)
        holder.slotIndex = slotIdx
        slotOwners[slotIdx] = holder
    }

    private fun acquireSlotFor(holder: SlotViewHolder, position: Int): Int {
        if (holder.slotIndex in 0 until slots.size) return holder.slotIndex
        if (nextFreeSlot < slots.size) {
            val idx = nextFreeSlot++
            attachSlotToHolder(idx, holder)
            return idx
        }
        // Reclaim an unbound/detached ViewHolder's slot first (or farthest bound slot if all attached).
        var bestIdx = -1
        var bestOffscreen = false
        var bestDist = -1
        for ((idx, owner) in slotOwners) {
            if (idx !in 0 until slots.size || owner === holder) continue
            val offscreen = !owner.isBound || owner.container.parent == null || !owner.container.isAttachedToWindow
            val dist = kotlin.math.abs(owner.boundRow - position)
            if (bestIdx < 0 || (offscreen && !bestOffscreen) || (offscreen == bestOffscreen && dist > bestDist)) {
                bestIdx = idx
                bestOffscreen = offscreen
                bestDist = dist
            }
        }
        if (bestIdx >= 0) {
            attachSlotToHolder(bestIdx, holder)
        }
        return bestIdx
    }

    private inner class SlotAdapter : Adapter<SlotViewHolder>() {
        override fun getItemCount(): Int = if (slots.isEmpty()) 0 else configuredItemCount

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): SlotViewHolder {
            val lp = if (horizontal) {
                LayoutParams(itemHeightPx, LayoutParams.MATCH_PARENT)
            } else {
                LayoutParams(LayoutParams.MATCH_PARENT, itemHeightPx)
            }
            val container = FrameLayout(parent.context).apply { layoutParams = lp }
            val holder = SlotViewHolder(container, slotIndex = -1, boundRow = -1, isBound = false)
            if (nextFreeSlot < slots.size) {
                val slotIdx = nextFreeSlot++
                attachSlotToHolder(slotIdx, holder)
                holder.boundRow = slotIdx
            }
            return holder
        }

        override fun onBindViewHolder(holder: SlotViewHolder, position: Int) {
            val lp = holder.container.layoutParams
            if (lp != null) {
                if (horizontal && lp.width != itemHeightPx) {
                    lp.width = itemHeightPx
                    holder.container.layoutParams = lp
                } else if (!horizontal && lp.height != itemHeightPx) {
                    lp.height = itemHeightPx
                    holder.container.layoutParams = lp
                }
            }
            val slotIdx = acquireSlotFor(holder, position)
            if (slotIdx < 0) return
            holder.boundRow = position
            holder.isBound = true
            onSlotRow?.invoke(slotIdx, position)
            onBindSlot?.invoke(slotIdx, position)
        }

        override fun onViewRecycled(holder: SlotViewHolder) {
            super.onViewRecycled(holder)
            holder.isBound = false
            if (holder.slotIndex >= 0) {
                onUnbindSlot?.invoke(holder.slotIndex)
            }
        }
    }
}
