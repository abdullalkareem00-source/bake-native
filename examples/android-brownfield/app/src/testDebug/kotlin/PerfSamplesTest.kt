package com.bakenative.debug

import org.junit.Assert.*
import org.junit.Test

class PerfSamplesTest {
    @Test fun countsElapsedFramesAndResetsMisses() {
        val samples = PerfSamples()
        samples.record(0, 100f)
        assertTrue(samples.frames.isEmpty())
        for (i in 1..48) assertFalse(samples.record(i * 10_000_000L, 100f))
        assertTrue(samples.record(500_000_000L, 100f))
        assertEquals(10.0, samples.frames.last().median, 0.001)
        assertEquals(10.0, samples.frames.last().p95, 0.001)
        assertEquals(98, samples.frames.last().fps)
        assertEquals(1, samples.frames.last().missed)
        assertEquals(20.0, samples.frames.last().peak, 0.001)
        for (i in 51..100) samples.record(i * 10_000_000L, 100f)
        assertEquals(100, samples.frames.last().fps)
        assertEquals(0, samples.frames.last().missed)
    }

    @Test fun boundsProcessMemoryHistory() {
        val history = PerfHistory()
        history.append(3.0, 0.0)
        history.append(12.5, 1.0)
        history.observe(1, "orders", 1.5)
        history.append(9.0, 2.0)
        assertEquals(-3.5, history.delta)
        repeat(35) { history.append(it.toDouble(), 3.0 + it) }
        assertEquals(21.5, history.delta)
        history.observe(null, "", 38.0)
        assertEquals(31.0, history.delta)
        assertEquals((5..34).map { it.toDouble() }, history.memory)
    }

    @Test fun recordsOnlyRootChangesAndKeepsMarkersOnElapsedTime() {
        val history = PerfHistory()
        history.append(50.0, 0.0)
        history.observe(42, "orders", 2.0)
        history.append(70.0, 2.5)
        history.observe(42, "orders", 8.0)
        assertEquals(20.0, history.delta)
        history.observe(null, "", 17.0)
        assertEquals(listOf("Open · orders", "Close · orders"), history.marks.map { it.label })
        assertEquals(0.5, axisPosition(history.marks.first().time, 17.0), 0.001)
        history.observe(77, "orders", 32.1)
        assertEquals(listOf(false, true), history.marks.map { it.opened })
        assertEquals(70.0, history.entry)
    }

    @Test fun requiresDistinctPeaksAndDebouncesShaking() {
        val shake = ShakeDetector()
        assertFalse(shake.sample(0, 100f))
        assertFalse(shake.sample(50, 625f))
        assertFalse(shake.sample(170, 625f))
        assertFalse(shake.sample(190, 100f))
        assertFalse(shake.sample(900, 625f))
        assertFalse(shake.sample(930, 100f))
        assertTrue(shake.sample(1040, 625f))
        assertFalse(shake.sample(1080, 100f))
        assertFalse(shake.sample(1170, 625f))
        assertFalse(shake.sample(1200, 100f))
        assertFalse(shake.sample(1320, 625f))
    }
}
