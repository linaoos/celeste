package kz.celeste.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.*
import kz.celeste.data.Hub.tr

@Composable
fun SettingsScreen(
    language: String,
    permissions: List<PermItem>,
    history: List<Pair<String, String>>,
    onToggleLanguage: () -> Unit,
    onSignOut: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().height(48.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = tr("Настройки", "Settings"),
                color = YbotTokens.TextPrimary,
                fontSize = 24.sp,
                fontWeight = FontWeight.SemiBold
            )
        }

        YbotCard(modifier = Modifier.fillMaxWidth(), onClick = onToggleLanguage) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(18.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Lucide.Globe, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(12.dp))
                Text(tr("Язык интерфейса", "Language"), color = YbotTokens.TextPrimary, fontSize = 15.sp, modifier = Modifier.weight(1f))
                Text(if (language == "en") "English" else "Русский", color = YbotTokens.TextSecondary, fontSize = 14.sp)
            }
        }

        YbotCard(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(tr("Разрешения", "Permissions"), color = YbotTokens.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                permissions.forEach { p ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = p.onClick)
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = if (p.granted) Lucide.Check else Lucide.CircleAlert,
                            contentDescription = null,
                            tint = if (p.granted) YbotTokens.Online else YbotTokens.TextSecondary,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(12.dp))
                        Text(p.title, color = YbotTokens.TextPrimary, fontSize = 14.sp, modifier = Modifier.weight(1f))
                        Text(
                            text = if (p.granted) tr("Вкл", "On") else tr("Открыть", "Enable"),
                            color = YbotTokens.TextSecondary,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }

        if (history.isNotEmpty()) {
            YbotCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(tr("Недавние команды", "Recent commands"), color = YbotTokens.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    history.take(8).forEach { (cmd, res) ->
                        Column {
                            Text(cmd, color = YbotTokens.TextPrimary, fontSize = 14.sp, maxLines = 1)
                            if (res.isNotBlank()) Text(res, color = YbotTokens.TextSecondary, fontSize = 12.sp, maxLines = 2)
                        }
                    }
                }
            }
        }

        YbotButton(
            text = tr("Выйти из аккаунта", "Sign Out"),
            onClick = onSignOut,
            modifier = Modifier.fillMaxWidth(),
            primary = false
        )
        Spacer(Modifier.height(8.dp))
    }
}
