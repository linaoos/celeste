package kz.celeste.visual

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/** Small expression language for charts the colleague draws in chat. No reflection, no calls outside this set. */
object Plot {
    private val allowed = Regex("^[0-9xX+\\-*/^()., a-zA-Z]+$")
    private val names = setOf("sin", "cos", "tan", "sqrt", "abs", "pi")

    fun valid(expr: String): Boolean {
        val e = expr.trim()
        if (e.length !in 1..80 || !allowed.matches(e)) return false
        val words = Regex("[A-Za-z]+").findAll(e).map { it.value.lowercase() }.toList()
        return words.all { it == "x" || it in names } && runCatching { eval(e, 1.0) }.isSuccess
    }

    fun sample(expr: String, from: Double = -6.0, to: Double = 6.0, n: Int = 48): List<Pair<Float, Float>> {
        require(valid(expr))
        return (0 until n).map { i ->
            val x = from + (to - from) * i / (n - 1)
            val y = eval(expr, x)
            x.toFloat() to (if (y.isFinite()) y.toFloat() else Float.NaN)
        }
    }

    fun bars(spec: String): List<Pair<String, Float>> =
        spec.split(',', ';', '\n').mapNotNull { part ->
            val bits = part.split(':', limit = 2)
            if (bits.size != 2) null
            else bits[1].trim().toFloatOrNull()?.let { bits[0].trim().take(16) to it }
        }.take(12)

    fun series(spec: String): List<Float> =
        spec.split(',', ' ', ';').mapNotNull { it.trim().toFloatOrNull() }.take(48)

    fun eval(expr: String, x: Double): Double = Parser(expr.lowercase().replace(" ", ""), x).parse()

    private class Parser(private val s: String, private val x: Double) {
        private var i = 0
        fun parse(): Double {
            val v = expr()
            if (i != s.length) error("tail")
            return v
        }
        private fun expr(): Double {
            var v = term()
            while (i < s.length && (s[i] == '+' || s[i] == '-')) {
                val op = s[i++]
                val r = term()
                v = if (op == '+') v + r else v - r
            }
            return v
        }
        private fun term(): Double {
            var v = power()
            while (i < s.length && (s[i] == '*' || s[i] == '/')) {
                val op = s[i++]
                val r = power()
                v = if (op == '*') v * r else v / r
            }
            return v
        }
        private fun power(): Double {
            val v = unary()
            if (i < s.length && s[i] == '^') {
                i++
                return v.pow(power())
            }
            return v
        }
        private fun unary(): Double {
            if (i < s.length && s[i] == '+') { i++; return unary() }
            if (i < s.length && s[i] == '-') { i++; return -unary() }
            return primary()
        }
        private fun primary(): Double {
            if (i >= s.length) error("eof")
            if (s[i] == '(') {
                i++
                val v = expr()
                if (i >= s.length || s[i] != ')') error("paren")
                i++
                return v
            }
            if (s[i].isDigit() || s[i] == '.') {
                val start = i
                while (i < s.length && (s[i].isDigit() || s[i] == '.')) i++
                return s.substring(start, i).toDouble()
            }
            if (s[i].isLetter()) {
                val start = i
                while (i < s.length && s[i].isLetter()) i++
                val name = s.substring(start, i)
                if (name == "x") return x
                if (name == "pi") return PI
                if (i >= s.length || s[i] != '(') error("call")
                i++
                val arg = expr()
                if (i >= s.length || s[i] != ')') error("paren")
                i++
                return when (name) {
                    "sin" -> sin(arg)
                    "cos" -> cos(arg)
                    "tan" -> tan(arg)
                    "sqrt" -> sqrt(arg)
                    "abs" -> abs(arg)
                    else -> error(name)
                }
            }
            error("token")
        }
    }
}
