package kz.celeste.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kz.celeste.data.Crew

private data class Ask(val colleague: String, val title: String, val options: List<String>, val custom: Boolean)

@Composable
fun OnboardingScreen(onDone: () -> Unit) {
    val mates by Crew.colleagues.collectAsState()
    val steps = listOf(
        Ask("a", "Как ты хочешь меня называть? Это всегда можно поменять позже.", listOf("Ари", "Киви", "Grok Bot", "Другое"), true),
        Ask("a", "С чего начнём, для чего я тебе нужен в первую очередь?", listOf("Почта и переписка", "Календарь и встречи", "Поиск и исследования", "Покупки и бронирования", "Код и проекты", "Другое"), true),
        Ask("b", "Как назовём второго коллегу?", listOf("Сре", "Мира", "Ника", "Другое"), true),
        Ask("b", "Какая роль у второго коллеги?", listOf("Почта и переписка", "Календарь и встречи", "Поиск и исследования", "Код и проекты", "Другое"), true),
        Ask("a", "Кто из коллег получит управление экраном в Premium?", listOf(mates[0].name, mates[1].name), false),
    )
    var step by remember { mutableIntStateOf(0) }
    var custom by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf("") }
    val ask = steps[step]
    val mate = Crew.byId(ask.colleague)

    fun advance(answer: String) {
        when (step) {
            0 -> if (answer != "Другое") Crew.rename("a", answer)
            1 -> if (answer != "Другое") Crew.setRole("a", answer)
            2 -> if (answer != "Другое") Crew.rename("b", answer)
            3 -> if (answer != "Другое") Crew.setRole("b", answer)
            4 -> Crew.setPhone(if (answer == Crew.byId("b").name || answer == mates[1].name) "b" else "a")
        }
        picked = answer
        custom = ""
        if (step == steps.lastIndex) {
            Crew.finishOnboarding()
            onDone()
        } else step++
    }

    Column(Modifier.fillMaxSize().background(Ink).safeDrawingPadding().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            RoundIcon("‹") { if (step > 0) step-- }
            Spacer(Modifier.weight(1f))
            Pressable(onClick = {
                Crew.finishOnboarding()
                onDone()
            }) { Text("Пропустить", color = Mute, modifier = Modifier.padding(8.dp)) }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
            Spacer(Modifier.height(12.dp))
            MateAvatar(Crew.byId(ask.colleague), 72.dp, false)
            Text(mate.name, color = Color.White, modifier = Modifier.padding(top = 8.dp).background(Panel, RoundedCornerShape(50)).padding(horizontal = 12.dp, vertical = 4.dp))
            Spacer(Modifier.height(28.dp))
            Text(
                "Привет! Я ${mate.name}. Давай разберёмся, чем я могу быть полезен.",
                color = Color.White, fontSize = 22.sp, modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(18.dp))
            AnimatedContent(step, transitionSpec = { (slideInVertically { it / 4 } + fadeIn()) togetherWith fadeOut() }, label = "ask") { index ->
                val current = steps[index]
                Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(22.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(current.title, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                    current.options.forEachIndexed { i, option ->
                        val letter = ('A' + i).toString()
                        val on = picked == option
                        Pressable(
                            Modifier.fillMaxWidth().background(if (on) Accent else Raised, RoundedCornerShape(14.dp)).padding(12.dp),
                            { if (option == "Другое") picked = "Другое" else advance(option) },
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Box(Modifier.background(if (on) Color.White else Color(0xff3a3a3c), RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 4.dp)) {
                                    Text(letter, color = if (on) Accent else Mute, fontWeight = FontWeight.Bold)
                                }
                                Text(option, color = if (option == "Другое") Mute else Color.White, fontSize = 16.sp)
                            }
                        }
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(28.dp)).padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            BasicTextField(
                custom, { custom = it }, Modifier.weight(1f).padding(vertical = 10.dp),
                textStyle = TextStyle(color = Color.White, fontSize = 16.sp),
                cursorBrush = SolidColor(Color.White),
                decorationBox = { inner ->
                    Box {
                        if (custom.isEmpty()) Text("Введите ответ или напишите…", color = Mute)
                        inner()
                    }
                },
            )
            Pressable(onClick = {
                val text = custom.trim()
                if (text.isNotEmpty()) {
                    if (step == 0 || step == 2) Crew.rename(ask.colleague, text)
                    if (step == 1 || step == 3) Crew.setRole(ask.colleague, text)
                    advance(text)
                }
            }) { Text("↑", color = Color.White, fontSize = 22.sp, modifier = Modifier.padding(8.dp)) }
        }
    }
}
