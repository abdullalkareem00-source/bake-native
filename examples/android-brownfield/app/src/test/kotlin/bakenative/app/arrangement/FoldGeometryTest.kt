package bakenative.app.arrangement

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FoldGeometryTest {
    private val area = Box(100, 80, 940, 680)
    private val options = ArrangementOptions(true, "both", "leading", "avoidSeparating", 24, 600, false)
    private val crease = FoldBox(Box(410, 0, 410, 800), true, true, false)

    @Test fun offCenterCreaseIsClippedAndPaddedInWindowCoordinates() {
        val local = requireNotNull(crease.inside(area))
        assertEquals(Box(410, 80, 410, 680), local.box)
        val panes = arrange(area, listOf(local), options)
        assertEquals(PaneBounds(Box(100, 80, 398, 680), Box(422, 80, 940, 680), true), panes)
        assertEquals(panes.secondary, arrange(area, listOf(local), options.copy(rtl = true)).primary)
        assertNull(crease.inside(area.copy(left = 410)))
        assertNull(crease.inside(area.copy(top = 810, bottom = 1024)))
    }

    @Test fun tabletopHonorsPhysicalHingeWidthAndBottomPrimary() {
        val fold = FoldBox(Box(0, 360, 1000, 400), false, true, false)
        val panes = arrange(area, listOf(fold), options.copy(edge = "bottom"))
        assertEquals(PaneBounds(Box(100, 400, 940, 680), Box(100, 80, 940, 360), true), panes)
        assertEquals(PaneBounds(area, area, false), arrange(area, listOf(fold), options.copy(axes = "horizontal")))
    }

    @Test fun policiesDistinguishFlatAndSeparatingFoldsFromWideWindows() {
        val flat = listOf(crease.copy(separating = false, flat = true))
        val overlay = PaneBounds(area, area, false)
        assertEquals(overlay, arrange(area, flat, options))
        assertEquals(overlay, arrange(area, listOf(crease), options.copy(policy = "neverAvoid")))
        assertEquals(true, arrange(area, flat, options.copy(policy = "alwaysAvoid")).hingeSplit)
        val split = arrange(area, flat, options.copy(overlay = false))
        assertEquals(PaneBounds(Box(100, 80, 520, 680), Box(520, 80, 940, 680), false), split)
    }
}
