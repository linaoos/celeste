package kz.celeste.ui

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kz.celeste.data.Colleague

val Ink = Color(0xff000000)
val Panel = Color(0xff1c1c1e)
val Raised = Color(0xff2c2c2e)
val Mute = Color(0xff8e8e93)
val Accent = Color(0xff2f6fed)
val Line = Color(0xff3a3a3c)

@Composable
fun Pressable(modifier: Modifier = Modifier, onClick: () -> Unit, content: @Composable () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    Box(modifier.scale(if (pressed) 0.96f else 1f).clickable(source, null, onClick = onClick)) { content() }
}

@Composable
fun RoundIcon(label: String, onClick: () -> Unit) {
    Pressable(Modifier.size(42.dp).background(Color(0xff1a1a1a), CircleShape), onClick) {
        Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
            Text(label, color = Color.White, fontSize = 18.sp)
        }
    }
}

@Composable
fun MateAvatar(mate: Colleague, size: Dp, active: Boolean) {
    val pulse = rememberInfiniteTransition(label = "avatar")
    val glow by pulse.animateFloat(
        0.35f, 0.95f,
        infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "glow",
    )
    val color = Color(mate.accent)
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        if (active) {
            Canvas(Modifier.size(size)) {
                drawCircle(color.copy(alpha = glow * 0.45f), radius = this.size.minDimension / 2f)
            }
        }
        Box(
            Modifier.size(size * 0.78f).background(color, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text(mate.name.take(1).uppercase(), color = Color.White, fontWeight = FontWeight.Bold, fontSize = (size.value * 0.32f).sp)
        }
    }
}

@Composable
fun YbotMark(size: Dp = 92.dp) {
    Canvas(Modifier.size(size)) {
        val r = this.size.minDimension / 2f
        drawCircle(Color(0xff3a3a3a), r, style = Stroke(width = r * 0.16f))
        drawLine(
            Color(0xff3a3a3a),
            start = androidx.compose.ui.geometry.Offset(r * 0.35f, r * 1.55f),
            end = androidx.compose.ui.geometry.Offset(r * 1.7f, r * 0.35f),
            strokeWidth = r * 0.16f,
            cap = StrokeCap.Round,
        )
    }
}

@Composable
fun ChipButton(label: String, filled: Boolean = false, onClick: () -> Unit) {
    Pressable(
        Modifier.background(if (filled) Accent else Panel, RoundedCornerShape(50))
            .then(if (filled) Modifier else Modifier.border(1.dp, Line, RoundedCornerShape(50)))
            .padding(horizontal = 16.dp, vertical = 12.dp),
        onClick,
    ) { Text(label, color = Color.White, fontSize = 15.sp) }
}
