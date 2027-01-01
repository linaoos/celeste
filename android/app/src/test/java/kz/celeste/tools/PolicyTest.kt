package kz.celeste.tools

import org.junit.Assert.*
import org.junit.Test

class PolicyTest {
    @Test fun denyUnknown() {
        listOf("com.android.settings", "kz.kaspi.mobile", "kz.celeste").forEach {
            assertFalse(Policy.allowed(it, emptySet()))
        }
        assertTrue(Policy.allowed("com.example.notes", emptySet()))
    }
    @Test fun override() {
        assertTrue(Policy.allowed(Policy.VIDEO, emptySet()))
        assertFalse(Policy.allowed(Policy.VIDEO, setOf(Policy.VIDEO)))
    }
    @Test fun skipIsExact() {
        assertTrue(Policy.skip(Policy.VIDEO, "Пропустить рекламу"))
        assertFalse(Policy.skip(Policy.CHAT, "Пропустить рекламу"))
        assertFalse(Policy.skip(Policy.VIDEO, "Пропустить и оплатить"))
    }
    @Test fun interruption() {
        assertTrue(Policy.stop("Стоп!"))
        assertTrue(Policy.stop("Celeste, стоп."))
        assertTrue(Policy.stop("Stop"))
        assertFalse(Policy.stop("расскажи про знак стоп"))
    }
    @Test fun maxSteps() {
        val guard = Guard()
        repeat(25) { guard.step() }
        assertThrows(IllegalStateException::class.java) { guard.step() }
    }
    @Test fun consecutiveFailures() {
        val guard = Guard()
        guard.verify(false)
        guard.verify(true)
        guard.verify(false)
        guard.verify(false)
        assertThrows(IllegalStateException::class.java) { guard.verify(false) }
    }
}
