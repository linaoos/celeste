package kz.celeste.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.*
import kz.celeste.data.Hub.tr
import java.util.Calendar

@Composable
fun HomeScreen(
    userName: String,
    agentReady: Boolean,
    onProfile: () -> Unit,
    onVoice: () -> Unit,
    onChat: () -> Unit,
    onPhoneControl: () -> Unit,
    onHistory: () -> Unit
) {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    val greeting = when (hour) {
        in 5..11 -> tr("Доброе утро,", "Good morning,")
        in 12..17 -> tr("Добрый день,", "Good afternoon,")
        else -> tr("Добрый вечер,", "Good evening,")
    }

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
            YbotLogo(20.dp)
            Spacer(Modifier.width(10.dp))
            Text(
                text = "Ybot",
                color = YbotTokens.TextPrimary,
                fontSize = 18.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(Modifier.weight(1f))
            YbotCircleIconButton(
                icon = Lucide.User,
                onClick = onProfile
            )
        }

        Text(
            text = "$greeting\n$userName",
            color = YbotTokens.TextPrimary,
            fontSize = 32.sp,
            lineHeight = 38.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(top = 6.dp, bottom = 4.dp)
        )

        YbotCard(
            modifier = Modifier.fillMaxWidth(),
            onClick = onVoice
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 22.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(18.dp)
            ) {
                YbotOrb(84.dp)
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Ybot",
                        color = YbotTokens.TextPrimary,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = tr("Твой личный\nИИ-ассистент", "Your personal\nAI assistant"),
                        color = YbotTokens.TextSecondary,
                        fontSize = 14.sp,
                        lineHeight = 19.sp
                    )
                }
                Icon(
                    imageVector = Lucide.ChevronRight,
                    contentDescription = null,
                    tint = YbotTokens.TextSecondary,
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            YbotCard(
                modifier = Modifier.weight(1f).height(148.dp),
                onClick = onChat
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(18.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Icon(
                        imageVector = Lucide.MessageCircle,
                        contentDescription = null,
                        tint = YbotTokens.TextPrimary,
                        modifier = Modifier.size(YbotTokens.IconDefault)
                    )
                    Column {
                        Text(
                            text = tr("Чат", "Chat"),
                            color = YbotTokens.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = tr("Спроси что угодно", "Ask anything"),
                            color = YbotTokens.TextSecondary,
                            fontSize = 13.sp,
                            lineHeight = 17.sp
                        )
                    }
                }
            }

            YbotCard(
                modifier = Modifier.weight(1f).height(148.dp),
                onClick = onPhoneControl
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(18.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Icon(
                        imageVector = Lucide.Smartphone,
                        contentDescription = null,
                        tint = YbotTokens.TextPrimary,
                        modifier = Modifier.size(YbotTokens.IconDefault)
                    )
                    Column {
                        Text(
                            text = "Phone Control",
                            color = YbotTokens.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (agentReady)
                                tr("Агент готов к работе", "Let Ybot use\nyour phone")
                            else
                                tr("Настрой разрешения", "Set up permissions"),
                            color = YbotTokens.TextSecondary,
                            fontSize = 13.sp,
                            lineHeight = 17.sp
                        )
                    }
                }
            }
        }

        YbotCard(
            modifier = Modifier.fillMaxWidth(),
            onClick = onHistory
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                YbotLogo(20.dp)
                Text(
                    text = tr("Умный ассистент в кармане\nИстория и заметки", "A smarter assistant\nin your pocket"),
                    color = YbotTokens.TextSecondary,
                    fontSize = 14.sp,
                    lineHeight = 19.sp,
                    modifier = Modifier.weight(1f)
                )
                Icon(
                    imageVector = Lucide.ChevronRight,
                    contentDescription = null,
                    tint = YbotTokens.TextSecondary,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}
