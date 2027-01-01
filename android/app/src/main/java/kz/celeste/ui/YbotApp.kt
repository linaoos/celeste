package kz.celeste.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kz.celeste.data.Cloud
import kz.celeste.data.Crew
import kz.celeste.data.Hub
import org.json.JSONObject

enum class Route { Chat, Premium, Library, Projects, Settings }

@Composable
fun YbotApp(
    error: String,
    onClearError: () -> Unit,
    onSend: (String) -> Unit,
    onVoice: () -> Unit,
    onStop: () -> Unit,
    confirm: (Boolean) -> Unit,
    permissions: @Composable () -> Unit,
) {
    val logged by Cloud.logged.collectAsState()
    val onboarded by Crew.onboarded.collectAsState()
    var route by remember { mutableStateOf(Route.Chat) }
    var drawer by remember { mutableStateOf(false) }
    var rename by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    fun persistCrew() {
        scope.launch {
            val merged = JSONObject(Hub.prefs.value.toString())
            val snap = Crew.snapshot()
            snap.keys().forEach { merged.put(it, snap.get(it)) }
            runCatching { Cloud.save("settings", merged); Hub.prefs.value = merged }
        }
    }

    MaterialTheme(colorScheme = darkColorScheme(primary = Accent, background = Ink, surface = Panel, onSurface = Color.White)) {
        Box(Modifier.fillMaxSize().background(Ink)) {
            when {
                !logged -> LoginPane(error, onClearError)
                !onboarded -> OnboardingScreen { persistCrew() }
                else -> AnimatedContent(route, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "route") { current ->
                    when (current) {
                        Route.Chat -> ChatScreen(
                            onMenu = { drawer = true },
                            onBack = { drawer = true },
                            onRename = { draft = Crew.active().name; rename = true },
                            onSend = onSend,
                            onVoice = onVoice,
                            onStop = onStop,
                            confirm = confirm,
                        )
                        Route.Premium -> Box(Modifier.safeDrawingPadding()) {
                            PremiumScreen(
                                onBack = { route = Route.Chat },
                                onActivate = { Crew.setPremium(true); persistCrew() },
                                onFree = { Crew.setPremium(false); persistCrew() },
                            )
                        }
                        Route.Library -> Box(Modifier.safeDrawingPadding()) { LibraryScreen("Библиотека") { route = Route.Chat } }
                        Route.Projects -> Box(Modifier.safeDrawingPadding()) { LibraryScreen("Проекты") { route = Route.Chat } }
                        Route.Settings -> Box(Modifier.safeDrawingPadding()) {
                            SettingsScreen({ route = Route.Chat }, permissions) { persistCrew() }
                        }
                    }
                }
            }
            if (drawer && logged && onboarded) {
                Box(Modifier.fillMaxSize().background(Color.Black.copy(0.45f))) {
                    Pressable(Modifier.fillMaxSize(), { drawer = false }) {}
                    DrawerPane(
                        onChat = { Crew.select(it); route = Route.Chat; drawer = false },
                        onPremium = { route = Route.Premium; drawer = false },
                        onLibrary = { route = Route.Library; drawer = false },
                        onProjects = { route = Route.Projects; drawer = false },
                        onSettings = { route = Route.Settings; drawer = false },
                        onClose = { drawer = false },
                    )
                }
            }
            if (error.isNotBlank() && logged) {
                Text(error, color = Color(0xffffad92), modifier = Modifier.align(Alignment.TopCenter).padding(top = 48.dp).padding(horizontal = 16.dp))
            }
        }
    }
    if (rename) {
        AlertDialog(
            onDismissRequest = { rename = false },
            title = { Text("Имя коллеги") },
            text = { OutlinedTextField(draft, { draft = it }, singleLine = true) },
            confirmButton = {
                TextButton({
                    Crew.rename(Crew.activeId.value, draft)
                    persistCrew()
                    rename = false
                }) { Text("Сохранить") }
            },
            dismissButton = { TextButton({ rename = false }) { Text("Отмена") } },
        )
    }
}

@Composable
private fun LoginPane(error: String, onClearError: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var pending by remember { mutableStateOf(false) }
    var local by remember { mutableStateOf(error) }
    val scope = rememberCoroutineScope()
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(20.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        YbotMark()
        Text("Ybot", color = Color.White, fontSize = 36.sp, fontWeight = FontWeight.Bold)
        Text("Два коллеги в одном чате", color = Mute)
        if (local.isNotBlank() || error.isNotBlank()) Text(local.ifBlank { error }, color = Color(0xffffad92), modifier = Modifier.fillMaxWidth())
        OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
        OutlinedTextField(pass, { pass = it }, Modifier.fillMaxWidth(), label = { Text("Пароль") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
        listOf(false, true).forEach { signup ->
            Pressable(
                Modifier.fillMaxWidth().background(if (signup) Panel else Color.White, RoundedCornerShape(50)).padding(vertical = 14.dp),
                {
                    if (!pending && email.isNotBlank() && pass.isNotBlank()) scope.launch {
                        pending = true
                        local = ""
                        onClearError()
                        runCatching { Cloud.login(email, pass, signup) }.onFailure { local = it.message.orEmpty() }
                        pending = false
                    }
                },
            ) {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text(if (signup) "Регистрация" else "Войти", color = if (signup) Color.White else Color.Black, fontWeight = FontWeight.Medium)
                }
            }
        }
    }
}
