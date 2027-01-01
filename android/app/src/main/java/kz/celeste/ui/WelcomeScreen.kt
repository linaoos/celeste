package kz.celeste.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.ArrowRight
import com.composables.icons.lucide.Lucide
import kz.celeste.data.Hub.tr

@Composable
fun WelcomeScreen(onStart: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(YbotTokens.Bg)
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val topCenter = Offset(size.width * 0.92f, size.height * 0.28f)
            val topRadius = size.width * 1.15f
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0xFF2E2E2E), Color(0xFF141414), YbotTokens.Bg),
                    center = Offset(size.width * 0.72f, size.height * 0.14f),
                    radius = topRadius * 0.95f
                ),
                radius = topRadius,
                center = topCenter
            )
            val bottomCenter = Offset(size.width * 0.85f, size.height * 0.96f)
            val bottomRadius = size.width * 0.95f
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0xFF2A2A2A), Color(0xFF121212), YbotTokens.Bg),
                    center = Offset(size.width * 0.65f, size.height * 0.78f),
                    radius = bottomRadius * 0.9f
                ),
                radius = bottomRadius,
                center = bottomCenter
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .padding(horizontal = 24.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Spacer(Modifier.weight(1.1f))
            YbotLogo(size = 64.dp)
            Spacer(Modifier.height(14.dp))
            Text(
                text = "Ybot",
                color = YbotTokens.TextPrimary,
                fontSize = 44.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = (-0.5).sp
            )
            Spacer(Modifier.height(14.dp))
            Text(
                text = tr("Твой ИИ-помощник\nна каждый день", "Your AI assistant\nfor everyday life"),
                color = YbotTokens.TextSecondary,
                fontSize = 16.sp,
                lineHeight = 23.sp,
                textAlign = TextAlign.Center
            )
            Spacer(Modifier.weight(1.3f))
            YbotButton(
                text = tr("Начать", "Get started"),
                onClick = onStart,
                modifier = Modifier.fillMaxWidth(),
                primary = true,
                trailingIcon = Lucide.ArrowRight
            )
            Spacer(Modifier.height(22.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf(true, false, false).forEach { active ->
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(if (active) YbotTokens.TextPrimary else Color(0xFF4A4A4A))
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}
