package kz.celeste.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.*
import kz.celeste.data.Hub.tr

data class PermItem(val title: String, val granted: Boolean, val required: Boolean, val onClick: () -> Unit)

@Composable
fun PhoneControlScreen(
    active: Boolean,
    ready: Boolean,
    permissions: List<PermItem>,
    onBack: () -> Unit,
    onSettings: () -> Unit,
    onToggle: () -> Unit,
    onQuickCommand: (String) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        YbotTopBar(
            leftIcon = Lucide.ChevronLeft,
            onLeftClick = onBack,
            rightIcon = Lucide.Settings,
            onRightClick = onSettings
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Phone Control",
                    color = YbotTokens.TextPrimary,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Beta",
                    color = YbotTokens.TextSecondary,
                    fontSize = 11.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(YbotTokens.Card)
                        .border(1.dp, YbotTokens.Border, RoundedCornerShape(8.dp))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }

        Spacer(Modifier.height(20.dp))
        PhoneControlPanel(active = active)
        Spacer(Modifier.height(20.dp))

        Text(
            text = if (active)
                tr("Ybot может управлять\nтвоим телефоном", "Ybot can now\ncontrol your phone")
            else
                tr("Включи управление\nтелефоном", "Enable Phone\nControl"),
            color = YbotTokens.TextPrimary,
            fontSize = 23.sp,
            lineHeight = 29.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )

        Spacer(Modifier.height(14.dp))
        Text(
            text = tr("Попробуй сказать:", "Try saying something like:"),
            color = YbotTokens.TextSecondary,
            fontSize = 13.sp
        )
        Spacer(Modifier.height(12.dp))

        val examples = listOf(
            Triple(Lucide.Smartphone, tr("Открой YouTube", "Open YouTube"), tr("Открой YouTube", "Open YouTube")),
            Triple(Lucide.Send, tr("Напиши сообщение Лине", "Send a message to Lina"), tr("Открой Telegram", "Open Telegram")),
            Triple(Lucide.Search, tr("Поставь будильник на 8 утра", "Set an alarm for 8 AM"), tr("Поставь будильник на 8:00", "Set an alarm for 8:00"))
        )

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            examples.forEach { (icon, label, cmd) ->
                SuggestionPill(icon = icon, text = label, onClick = { onQuickCommand(cmd) })
            }
        }

        if (!ready) {
            Spacer(Modifier.height(18.dp))
            YbotCard(modifier = Modifier.fillMaxWidth(), radius = 20.dp) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = tr("Разрешения для запуска", "Required permissions"),
                        color = YbotTokens.TextSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                    permissions.forEach { p ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable(onClick = p.onClick)
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = if (p.granted) Lucide.Check else Lucide.ShieldAlert,
                                contentDescription = null,
                                tint = if (p.granted) YbotTokens.Online else YbotTokens.TextSecondary,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                text = p.title,
                                color = YbotTokens.TextPrimary,
                                fontSize = 14.sp,
                                modifier = Modifier.weight(1f)
                            )
                            if (!p.granted) {
                                Icon(
                                    imageVector = Lucide.ChevronRight,
                                    contentDescription = null,
                                    tint = YbotTokens.TextSecondary,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(22.dp))
        YbotButton(
            text = if (active) tr("Выключить управление", "Turn Off Control") else tr("Включить управление", "Turn On Control"),
            onClick = onToggle,
            modifier = Modifier.fillMaxWidth(),
            primary = true,
            enabled = active || ready
        )
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun SuggestionPill(icon: ImageVector, text: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .widthIn(min = 230.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(YbotTokens.Card)
            .border(1.dp, YbotTokens.Border, RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Icon(icon, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(YbotTokens.IconSmall))
        Text(text, color = YbotTokens.TextPrimary, fontSize = 14.sp)
    }
}
