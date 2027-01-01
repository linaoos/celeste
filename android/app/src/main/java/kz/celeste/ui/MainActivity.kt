package kz.celeste.ui

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kz.celeste.accessibility.Screen
import kz.celeste.agent.Agent
import kz.celeste.data.Cloud
import kz.celeste.data.Crew
import kz.celeste.data.Hub
import kz.celeste.data.Phase
import kz.celeste.notify.NoticeApp
import kz.celeste.notify.Notices
import kz.celeste.service.CelesteService
import kz.celeste.tools.Policy

class MainActivity : ComponentActivity() {
    private var tick by mutableIntStateOf(0)
    private var error by mutableStateOf("")
    private var chat: Job? = null
    private var localAgent: Agent? = null
    private val request = registerForActivityResult(ActivityResultContracts.RequestPermission()) { tick++ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Crew.attach(this)
        NoticeApp.context = applicationContext
        Notices.ensure(this)
        openFrom(intent)
        if (Build.VERSION.SDK_INT >= 33) request.launch(Manifest.permission.POST_NOTIFICATIONS)
        setContent {
            YbotApp(
                error = error,
                onClearError = { error = "" },
                onSend = ::sendText,
                onVoice = { if (Hub.phase.value == Phase.IDLE) service("VOICE") else cancelCommand() },
                onStop = ::cancelCommand,
                confirm = { yes -> localAgent?.confirm(yes) ?: CelesteService.instance?.confirm(yes) },
                permissions = { PermissionList() },
            )
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        openFrom(intent)
    }

    override fun onResume() {
        super.onResume()
        tick++
    }

    private fun openFrom(intent: Intent?) {
        intent?.getStringExtra("colleague")?.let { Crew.select(it) }
    }

    private fun cancelCommand() {
        chat?.cancel()
        CelesteService.instance?.abort()
    }

    private fun mic() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED

    private fun sendText(input: String) {
        if (Policy.stop(input)) {
            cancelCommand()
            return
        }
        Hub.message("› " + input)
        if (mic() && Settings.canDrawOverlays(this) && Crew.screenAllowed()) {
            service("TEXT", input)
            return
        }
        val agent = Agent(Cloud, null, { false }, {}, { _, _ -> }, Crew.activeId.value)
        localAgent = agent
        chat = lifecycleScope.launch {
            var status = "ok"
            try {
                withTimeout(120000) { agent.run(input) }
            } catch (e: CancellationException) {
                status = "stopped"
            } catch (e: Exception) {
                status = "error"
                error = e.message.orEmpty()
                Hub.message("Не получилось · " + (e.message ?: e.javaClass.simpleName))
            } finally {
                localAgent = null
                Hub.phase.value = Phase.IDLE
                lifecycleScope.launch { agent.persist(status) }
            }
        }
    }

    private fun service(action: String, input: String = "") {
        if (!mic() || !Settings.canDrawOverlays(this)) {
            error = "Для голоса нужны микрофон и показ поверх приложений"
            return
        }
        runCatching {
            startForegroundService(Intent(this, CelesteService::class.java).setAction(action).putExtra("input", input))
        }.onFailure { error = it.javaClass.simpleName }
    }

    @Composable
    private fun PermissionList() {
        val connected by Screen.current.collectAsState()
        val uri = Uri.parse("package:$packageName")
        fun go(intent: Intent) {
            runCatching { startActivity(intent) }.onFailure { error = "Настройки недоступны" }
        }
        tick.let {
            Permission("Микрофон", mic()) { request.launch(Manifest.permission.RECORD_AUDIO) }
            Permission("Поверх приложений", Settings.canDrawOverlays(this)) {
                go(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, uri))
            }
            Permission("Accessibility", connected != null) { go(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
            Permission("Уведомления", getSystemService(NotificationManager::class.java).areNotificationsEnabled()) {
                if (Build.VERSION.SDK_INT >= 33) request.launch(Manifest.permission.POST_NOTIFICATIONS)
                else go(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, uri))
            }
            Permission("Без экономии батареи", getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)) {
                go(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
        }
        Text(
            "Команды и экран уходят в Grok только когда коллега с Premium управляет разрешённым приложением.",
            color = Mute,
            modifier = Modifier.padding(top = 8.dp),
        )
    }

    @Composable
    private fun Permission(name: String, ok: Boolean, onClick: () -> Unit) {
        Row(
            Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(16.dp)).clickable(onClick = onClick).padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(name, color = Color.White)
            Text(if (ok) "ON" else "OFF", color = if (ok) Accent else Mute)
        }
    }
}
