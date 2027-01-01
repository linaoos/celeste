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
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kz.celeste.accessibility.Screen
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.service.CelesteService
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val permLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        Hub.init(applicationContext)
        setContent { YbotApp() }
    }

    private fun startServiceAction(action: String, text: String = "") {
        val i = Intent(this, CelesteService::class.java).setAction(action)
        if (text.isNotEmpty()) i.putExtra("text", text)
        startForegroundService(i)
    }

    private fun hasPerm(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    @Composable
    private fun YbotApp() {
        val scope = rememberCoroutineScope()
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        var tick by remember { mutableIntStateOf(0) }
        DisposableEffect(lifecycle) {
            val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) tick++ }
            lifecycle.addObserver(obs)
            onDispose { lifecycle.removeObserver(obs) }
        }

        val prefs by Hub.prefs.collectAsState()
        val phase by Hub.phase.collectAsState()
        val question by Hub.question.collectAsState()
        val msgs by Hub.messages.collectAsState()
        val screenSvc by Screen.current.collectAsState()

        var started by remember { mutableStateOf(false) }
        var tab by remember { mutableIntStateOf(0) } // 0=Home, 1=Chat, 2=Settings, 3=PhoneControl
        var running by remember { mutableStateOf(false) }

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
                            if (mic) startServiceAction("voice") else permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                        onChat = { tab = 1 },
                        onPhoneControl = { tab = 3 },
                        onHistory = { tab = 2 }
                    )
                    1 -> ChatScreen(
                        messages = msgs,
                        phase = phase,
                        question = question,
                        onBack = { tab = 0 },
                        onHistory = { tab = 2 },
                        onSend = { text ->
                            Hub.message(text, user = true)
                            startServiceAction("text", text)
                        },
                        onVoice = {
                            if (mic) startServiceAction("voice") else permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                        onStop = { startServiceAction("stop") },
                        onConfirm = { yes -> startServiceAction(if (yes) "confirm_yes" else "confirm_no") }
                    )
                    3 -> PhoneControlScreen(
                        active = running && ready,
                        ready = ready,
                        permissions = permList,
                        onBack = { tab = 0 },
                        onSettings = { tab = 2 },
                        onToggle = {
                            if (running) {
                                startServiceAction("stop")
                                running = false
                            } else if (ready) {
                                startServiceAction("start")
                                running = true
                            }
                        },
                        onQuickCommand = { cmd ->
                            tab = 1
                            Hub.message(cmd, user = true)
                            startServiceAction("text", cmd)
                        }
                    )
                    else -> SettingsScreen(
                        language = prefs.optString("language", "ru"),
                        permissions = permList,
                        history = Memory.recent().map { it to "" },
                        onToggleLanguage = {
                            val next = if (prefs.optString("language", "ru") == "en") "ru" else "en"
                            Hub.prefs.value = prefs.put("language", next)
                        },
                        onSignOut = {
                            scope.launch { runCatching { Cloud.signOut() } }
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
}
