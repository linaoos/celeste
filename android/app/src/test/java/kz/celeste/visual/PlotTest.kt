package kz.celeste.visual

import kz.celeste.notify.NoticeLimit
import org.junit.Assert.*
import org.junit.Test

class PlotTest {
    @Test fun plotsSine() {
        assertTrue(Plot.valid("sin(x)"))
        assertEquals(0.0, Plot.eval("sin(x)", 0.0), 1e-9)
        assertEquals(48, Plot.sample("x^2").size)
    }
    @Test fun rejectsCode() {
        assertFalse(Plot.valid("Runtime.getRuntime()"))
        assertFalse(Plot.valid("x; println(1)"))
        assertFalse(Plot.valid(""))
    }
    @Test fun barsAndSeries() {
        assertEquals(listOf("A" to 2f, "B" to 5f), Plot.bars("A:2, B:5"))
        assertEquals(listOf(1f, 2f, 3f), Plot.series("1, 2, 3"))
    }
    @Test fun noticeBudget() {
        val now = 1_000_000L
        assertTrue(NoticeLimit.allow(now, emptyList()))
        assertFalse(NoticeLimit.allow(now, listOf(now - 1_000)))
        assertTrue(NoticeLimit.allow(now, listOf(now - 180_000)))
        assertFalse(NoticeLimit.allow(now, List(4) { now - 180_000L * (it + 1) }))
    }
}
