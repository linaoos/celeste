package kz.celeste.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kz.celeste.accessibility.Screen
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.service.CelesteService
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private val permLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { YbotApp() }
    }

    private fun sendService(action: String, input: String = "") {
        val i = Intent(this, CelesteService::class.java).setAction(action)
        if (input.isNotEmpty()) i.putExtra("input", input)
        startForegroundService(i)
    }

    private fun hasPerm(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    @Composable
    private fun YbotApp() {
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        var tick by remember { mutableIntStateOf(0) }
        DisposableEffect(lifecycle) {
            val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) tick++ }
            lifecycle.addObserver(obs)
            onDispose { lifecycle.removeObserver(obs) }
        }

        val logged by Cloud.logged.collectAsState()
        val prefs by Hub.prefs.collectAsState()
        val phase by Hub.phase.collectAsState()
        val question by Hub.question.collectAsState()
        val msgs by Hub.messages.collectAsState()
        val running by Hub.running.collectAsState()
        val screenSvc by Screen.current.collectAsState()

        var started by remember { mutableStateOf(false) }
        var tab by remember { mutableIntStateOf(0) } // 0=Home, 1=Chat, 2=Settings, 3=PhoneControl

        val mic = remember(tick) { hasPerm(Manifest.permission.RECORD_AUDIO) }
        val overlay = remember(tick) { Settings.canDrawOverlays(this) }
        val access = screenSvc != null
        val notif = remember(tick) { Build.VERSION.SDK_INT < 33 || hasPerm(Manifest.permission.POST_NOTIFICATIONS) }
        val battery = remember(tick) { getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName) }
        val ready = mic && overlay && access

        val permList = listOf(
            PermItem(tr("Микрофон", "Microphone"), mic, true) { permLauncher.launch(Manifest.permission.RECORD_AUDIO) },
            PermItem(tr("Поверх окон", "Display over apps"), overlay, true) {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            },
            PermItem(tr("Спецвозможности (Accessibility)", "Accessibility Service"), access, true) {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            },
            PermItem(tr("Уведомления", "Notifications"), notif, false) {
                if (Build.VERSION.SDK_INT >= 33) permLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            },
            PermItem(tr("Без ограничений батареи", "Battery unrestricted"), battery, false) {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
        )

        if (!started) {
            WelcomeScreen(onStart = { started = true })
            return
        }

        if (!logged) {
            LoginScreen()
            return
        }

        val chatItems = remember(msgs) {
            msgs.map { s -> if (s.startsWith("> ")) true to s.removePrefix("> ") else false to s }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(YbotTokens.Bg)
                .safeDrawingPadding()
                .padding(horizontal = YbotTokens.ScreenPad, vertical = 10.dp)
        ) {
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (tab) {
                    0 -> HomeScreen(
                        userName = "Linpi",
                        agentReady = ready,
                        onProfile = { tab = 2 },
                        onVoice = {
                            tab = 1
                            if (mic) sendService("VOICE") else permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                        onChat = { tab = 1 },
                        onPhoneControl = { tab = 3 },
                        onHistory = { tab = 2 }
                    )
                    1 -> ChatScreen(
                        messages = chatItems,
                        phase = phase,
                        question = question,
                        onBack = { tab = 0 },
                        onHistory = { tab = 2 },
                        onSend = { text ->
                            Hub.message("> $text")
                            sendService("TEXT", text)
                        },
                        onVoice = {
                            if (mic) sendService("VOICE") else permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                        onStop = { CelesteService.instance?.abort() },
                        onConfirm = { yes -> CelesteService.instance?.confirm(yes) }
                    )
                    3 -> PhoneControlScreen(
                        active = running && ready,
                        ready = ready,
                        permissions = permList,
                        onBack = { tab = 0 },
                        onSettings = { tab = 2 },
                        onToggle = {
                            if (running) sendService("OFF")
                            else if (ready) sendService("REFRESH")
                        },
                        onQuickCommand = { cmd ->
                            tab = 1
                            Hub.message("> $cmd")
                            sendService("TEXT", cmd)
                        }
                    )
                    else -> SettingsScreen(
                        language = prefs.optString("language", "ru"),
                        permissions = permList,
                        history = Memory.recent().map { it to "" },
                        onToggleLanguage = {
                            val next = if (prefs.optString("language", "ru") == "en") "ru" else "en"
                            Hub.prefs.value = JSONObject(prefs.toString()).put("language", next)
                        },
                        onSignOut = {
                            if (running) sendService("OFF")
                            Cloud.logged.value = false
                            started = false
                        }
                    )
                }
            }

            if (tab == 0 || tab == 2) {
                Spacer(Modifier.height(10.dp))
                YbotBottomNavigation(
                    selectedIndex = if (tab == 2) 2 else 0,
                    labels = listOf(tr("Главная", "Home"), tr("Чат", "Chat"), tr("Настройки", "Settings")),
                    onSelect = { idx -> tab = idx }
                )
            }
        }
    }

    @Composable
    private fun LoginScreen() {
        val scope = rememberCoroutineScope()
        var email by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        var error by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(YbotTokens.Bg)
                .safeDrawingPadding()
                .padding(horizontal = 24.dp, vertical = 20.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            YbotLogo(48.dp)
            Spacer(Modifier.height(16.dp))
            Text("Ybot", color = YbotTokens.TextPrimary, fontSize = 30.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(8.dp))
            Text(tr("Войди в аккаунт", "Sign in to continue"), color = YbotTokens.TextSecondary, fontSize = 15.sp)
            Spacer(Modifier.height(28.dp))

            LoginField(email, { email = it }, "Email", false)
            Spacer(Modifier.height(12.dp))
            LoginField(password, { password = it }, tr("Пароль", "Password"), true)

            if (error.isNotBlank()) {
                Spacer(Modifier.height(12.dp))
                Text(error, color = YbotTokens.TextSecondary, fontSize = 13.sp)
            }

            Spacer(Modifier.height(24.dp))
            YbotButton(
                text = if (busy) tr("Вход...", "Signing in...") else tr("Войти", "Sign In"),
                enabled = !busy && email.isNotBlank() && password.isNotBlank(),
                onClick = {
                    busy = true; error = ""
                    scope.launch {
                        runCatching { Cloud.login(email, password, false) }
                            .onFailure { error = it.message ?: tr("Ошибка входа", "Login failed") }
                        busy = false
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                primary = true
            )
        }
    }

    @Composable
    private fun LoginField(value: String, onChange: (String) -> Unit, placeholder: String, secret: Boolean) {
        val shape = RoundedCornerShape(18.dp)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .clip(shape)
                .background(YbotTokens.Card)
                .border(1.dp, YbotTokens.Border, shape)
                .padding(horizontal = 18.dp),
            contentAlignment = Alignment.CenterStart
        ) {
            BasicTextField(
                value = value,
                onValueChange = onChange,
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                textStyle = TextStyle(color = YbotTokens.TextPrimary, fontSize = 16.sp),
                cursorBrush = SolidColor(YbotTokens.TextPrimary),
                visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None,
                decorationBox = { inner ->
                    if (value.isEmpty()) Text(placeholder, color = YbotTokens.TextSecondary, fontSize = 16.sp)
                    inner()
                }
            )
        }
    }
}
