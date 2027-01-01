package kz.celeste.ui

import android.graphics.BitmapFactory
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kz.celeste.data.ChatItem
import kz.celeste.data.Crew
import kz.celeste.data.Hub
import kz.celeste.data.Phase
import kz.celeste.visual.Plot

@Composable
fun ChatScreen(
    onMenu: () -> Unit,
    onBack: () -> Unit,
    onRename: () -> Unit,
    onSend: (String) -> Unit,
    onVoice: () -> Unit,
    onStop: () -> Unit,
    confirm: (Boolean) -> Unit,
) {
    val active by Crew.activeId.collectAsState()
    val mates by Crew.colleagues.collectAsState()
    val chats by Crew.chats.collectAsState()
    val phase by Hub.phase.collectAsState()
    val question by Hub.question.collectAsState()
    val premium by Crew.premium.collectAsState()
    val mate = mates.first { it.id == active }
    val items = chats[active].orEmpty()
    var text by remember { mutableStateOf("") }
    var plus by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    LaunchedEffect(items.size, active) { scroll.animateScrollTo(scroll.maxValue) }
    val busy = phase != Phase.IDLE && phase != Phase.ERROR

    Column(Modifier.fillMaxSize().background(Ink)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            RoundIcon("‹", onBack)
            Spacer(Modifier.weight(1f))
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                MateAvatar(mate, 54.dp, busy)
                Text(mate.name, color = Color.White, modifier = Modifier.background(Panel, RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 3.dp))
                Text(status(phase, premium && Crew.screenAllowed(mate.id)), color = Mute, fontSize = 12.sp)
            }
            Spacer(Modifier.weight(1f))
            RoundIcon("✎", onRename)
            Spacer(Modifier.size(8.dp))
            RoundIcon("☰", onMenu)
        }
        Column(Modifier.weight(1f).verticalScroll(scroll).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (items.isEmpty()) {
                Text("Привет! Я ${mate.name}. ${mate.role}.", color = Color.White, fontSize = 22.sp, modifier = Modifier.padding(top = 24.dp))
            }
            items.forEach { item ->
                AnimatedVisibility(true, enter = fadeIn(tween(280)) + slideInVertically(tween(280)) { it / 3 }) {
                    MessageRow(item)
                }
            }
            if (busy) TypingDots()
            if (question.isNotBlank()) {
                Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(question, color = Color.White, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ChipButton("Да", true) { confirm(true) }
                        ChipButton("Нет") { confirm(false) }
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }
        if (plus) {
            Column(Modifier.padding(horizontal = 16.dp).background(Panel, RoundedCornerShape(18.dp)).padding(8.dp)) {
                listOf("Фото или видео", "Сфотографировать", "Выбрать файл", "Нарисовать изображение", "Показать график").forEach { label ->
                    Pressable(Modifier.fillMaxWidth().padding(12.dp), {
                        plus = false
                        text = when (label) {
                            "Нарисовать изображение" -> "Нарисуй "
                            "Показать график" -> "Покажи график функции "
                            else -> label
                        }
                    }) { Text(label, color = Color.White) }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(12.dp).background(Panel, RoundedCornerShape(28.dp)).padding(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RoundIcon(if (plus) "×" else "+") { plus = !plus }
            BasicTextField(
                text, { text = it }, Modifier.weight(1f).padding(horizontal = 8.dp),
                textStyle = TextStyle(color = Color.White, fontSize = 16.sp),
                cursorBrush = SolidColor(Color.White),
                maxLines = 4,
                decorationBox = { inner ->
                    Box {
                        if (text.isEmpty()) Text("Спроси ${mate.name}", color = Mute, fontSize = 16.sp)
                        inner()
                    }
                },
            )
            RoundIcon("mic") { onVoice() }
            Pressable(
                Modifier.padding(start = 4.dp).background(Color.White, CircleShape).padding(horizontal = 12.dp, vertical = 10.dp),
                {
                    if (busy && text.isBlank()) onStop()
                    else if (text.isNotBlank()) { onSend(text.trim()); text = ""; plus = false }
                },
            ) { Text(if (busy && text.isBlank()) "■" else if (text.isBlank()) "▮▮" else "↑", color = Color.Black, fontWeight = FontWeight.Medium) }
        }
    }
}

@Composable
private fun MessageRow(item: ChatItem) {
    if (item.mine || item.kind == "user") {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
            Text(item.text, color = Color.White, modifier = Modifier.widthIn(max = 300.dp).background(Raised, RoundedCornerShape(20.dp)).padding(horizontal = 14.dp, vertical = 10.dp))
        }
        return
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (item.kind == "card" || item.title.isNotBlank() && item.kind != "visual") {
            Text(item.title, color = Color.White, fontWeight = FontWeight.Bold)
        }
        if (item.kind == "visual") VisualCard(item) else if (item.kind == "image") ImageCard(item)
        else Text(item.text, color = Color.White, fontSize = 17.sp)
    }
}

@Composable
private fun ImageCard(item: ChatItem) {
    val bmp = remember(item.payload) { runCatching { BitmapFactory.decodeFile(item.payload)?.asImageBitmap() }.getOrNull() }
    Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(18.dp)).padding(10.dp)) {
        if (bmp != null) Image(bmp, item.text, Modifier.fillMaxWidth().height(220.dp))
        else Text("Изображение недоступно", color = Mute)
        Text(item.text, color = Mute, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun VisualCard(item: ChatItem) {
    val kind = item.payload
    val pulse = rememberInfiniteTransition(label = "vis")
    val t by pulse.animateFloat(0f, 1f, infiniteRepeatable(tween(1600), RepeatMode.Restart), label = "t")
    Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(18.dp)).padding(12.dp)) {
        Text(item.title, color = Color.White, fontWeight = FontWeight.SemiBold)
        Canvas(Modifier.fillMaxWidth().height(160.dp).padding(top = 8.dp)) {
            val w = size.width
            val h = size.height
            when (kind) {
                "function" -> {
                    val pts = runCatching { Plot.sample(item.text) }.getOrDefault(emptyList())
                    val ys = pts.map { it.second }.filter { it.isFinite() }
                    val min = ys.minOrNull() ?: -1f
                    val max = ys.maxOrNull() ?: 1f
                    val span = (max - min).takeIf { it > 0.001f } ?: 1f
                    pts.zipWithNext().forEach { (a, b) ->
                        if (a.second.isFinite() && b.second.isFinite()) {
                            val x1 = (a.first + 6f) / 12f * w
                            val x2 = (b.first + 6f) / 12f * w
                            val y1 = h - (a.second - min) / span * h
                            val y2 = h - (b.second - min) / span * h
                            drawLine(Accent, Offset(x1, y1), Offset(x2, y2), strokeWidth = 4f)
                        }
                    }
                }
                "line" -> {
                    val s = Plot.series(item.text)
                    val max = (s.maxOrNull() ?: 1f).coerceAtLeast(0.001f)
                    s.zipWithNext().forEachIndexed { i, (a, b) ->
                        drawLine(Accent, Offset(i * w / (s.size - 1).coerceAtLeast(1), h - a / max * h), Offset((i + 1) * w / (s.size - 1).coerceAtLeast(1), h - b / max * h), 4f)
                    }
                }
                "animation" -> {
                    drawCircle(Accent.copy(alpha = 0.25f + 0.5f * t), radius = 24f + 40f * t, center = center, style = Stroke(6f))
                    drawCircle(Color.White, radius = 10f, center = center)
                }
                else -> {
                    val bars = Plot.bars(item.text)
                    val max = (bars.maxOfOrNull { it.second } ?: 1f).coerceAtLeast(0.001f)
                    val slot = w / bars.size.coerceAtLeast(1)
                    bars.forEachIndexed { i, bar ->
                        val bh = h * (bar.second / max) * (0.35f + 0.65f * t.coerceAtMost(1f))
                        drawRect(Accent, Offset(i * slot + 8f, h - bh), androidx.compose.ui.geometry.Size(slot - 16f, bh))
                    }
                }
            }
        }
        Text(item.text, color = Mute, fontSize = 12.sp)
    }
}

@Composable
private fun TypingDots() {
    val pulse = rememberInfiniteTransition(label = "dots")
    val t by pulse.animateFloat(0.3f, 1f, infiniteRepeatable(tween(500), RepeatMode.Reverse), label = "dot")
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(vertical = 6.dp)) {
        repeat(3) { Box(Modifier.size(8.dp).background(Color.White.copy(alpha = t), CircleShape)) }
    }
}

private fun status(phase: Phase, screen: Boolean) = when (phase) {
    Phase.IDLE -> if (screen) "в сети · экран" else "в сети"
    Phase.THINKING, Phase.LISTENING -> "думает"
    Phase.ACTING -> "выполняет"
    Phase.SPEAKING -> "говорит"
    Phase.CONFIRM -> "ждёт подтверждения"
    Phase.ERROR -> "ошибка"
}
