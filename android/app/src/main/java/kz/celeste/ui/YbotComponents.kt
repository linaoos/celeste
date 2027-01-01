package kz.celeste.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.*

@Composable
fun YbotLogo(size: Dp, modifier: Modifier = Modifier, tint: Color = YbotTokens.TextPrimary) {
    Canvas(modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val cx = w / 2f
        val cy = h / 2f
        val c = w * 0.14f
        val path = Path().apply {
            moveTo(cx, 0f)
            quadraticTo(cx, cy - c, w, cy)
            quadraticTo(cx, cy + c, cx, h)
            quadraticTo(cx, cy + c, 0f, cy)
            quadraticTo(cx, cy - c, cx, 0f)
            close()
        }
        drawPath(path, color = tint)
    }
}

@Composable
fun YbotOrb(size: Dp, modifier: Modifier = Modifier) {
    Canvas(modifier.size(size)) {
        val r = this.size.minDimension / 2f
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xFF787878), Color(0xFF2B2B2B), Color(0xFF0A0A0A)),
                center = Offset(this.size.width * 0.32f, this.size.height * 0.28f),
                radius = r * 1.35f
            ),
            radius = r,
            center = center
        )
        drawCircle(
            color = Color(0x26FFFFFF),
            radius = r - 0.5f,
            center = center,
            style = androidx.compose.ui.graphics.drawscope.Stroke(width = 1f)
        )
    }
}

@Composable
fun YbotCard(
    modifier: Modifier = Modifier,
    radius: Dp = YbotTokens.RadiusCard,
    onClick: (() -> Unit)? = null,
    content: @Composable BoxScope.() -> Unit
) {
    val shape = RoundedCornerShape(radius)
    val base = modifier
        .clip(shape)
        .background(YbotTokens.Card)
        .border(1.dp, YbotTokens.Border, shape)
    Box(if (onClick != null) base.clickable(onClick = onClick) else base, content = content)
}

@Composable
fun YbotButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = true,
    enabled: Boolean = true,
    trailingIcon: ImageVector? = null
) {
    val shape = RoundedCornerShape(YbotTokens.RadiusPill)
    val bg = when {
        !enabled -> YbotTokens.SurfaceSecondary
        primary -> YbotTokens.ButtonLight
        else -> YbotTokens.Card
    }
    val fg = when {
        !enabled -> YbotTokens.TextSecondary
        primary -> YbotTokens.Bg
        else -> YbotTokens.TextPrimary
    }
    val borderMod = if (primary) Modifier else Modifier.border(1.dp, YbotTokens.Border, shape)
    Row(
        modifier = modifier
            .height(56.dp)
            .clip(shape)
            .background(bg)
            .then(borderMod)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 24.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text, color = fg, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        if (trailingIcon != null) {
            Spacer(Modifier.width(8.dp))
            Icon(trailingIcon, contentDescription = null, tint = fg, modifier = Modifier.size(YbotTokens.IconSmall))
        }
    }
}

@Composable
fun YbotCircleIconButton(
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tint: Color = YbotTokens.TextPrimary,
    bg: Color = YbotTokens.Card
) {
    Box(
        modifier = modifier
            .size(44.dp)
            .clip(CircleShape)
            .background(bg)
            .border(1.dp, YbotTokens.Border, CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
    }
}

@Composable
fun YbotTopBar(
    leftIcon: ImageVector? = null,
    onLeftClick: (() -> Unit)? = null,
    rightIcon: ImageVector? = null,
    onRightClick: (() -> Unit)? = null,
    center: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth().height(52.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leftIcon != null && onLeftClick != null) {
            YbotCircleIconButton(leftIcon, onLeftClick)
        } else {
            Spacer(Modifier.width(4.dp))
        }
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
            content = center
        )
        if (rightIcon != null && onRightClick != null) {
            YbotCircleIconButton(rightIcon, onRightClick)
        } else {
            Spacer(Modifier.size(44.dp))
        }
    }
}

@Composable
fun YbotBottomNavigation(
    selectedIndex: Int,
    labels: List<String>,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val icons = listOf(Lucide.House, Lucide.MessageCircle, Lucide.Settings)
    val shape = RoundedCornerShape(30.dp)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(YbotTokens.Card)
            .border(1.dp, YbotTokens.Border, shape)
            .padding(horizontal = 8.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        icons.forEachIndexed { index, icon ->
            val active = selectedIndex == index
            val itemShape = RoundedCornerShape(24.dp)
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(itemShape)
                    .background(if (active) YbotTokens.SurfaceSecondary else Color.Transparent)
                    .clickable { onSelect(index) }
                    .padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = labels.getOrNull(index),
                    tint = if (active) YbotTokens.TextPrimary else YbotTokens.TextSecondary,
                    modifier = Modifier.size(YbotTokens.IconNav)
                )
                Text(
                    text = labels.getOrNull(index).orEmpty(),
                    color = if (active) YbotTokens.TextPrimary else YbotTokens.TextSecondary,
                    fontSize = 11.sp,
                    fontWeight = if (active) FontWeight.Medium else FontWeight.Normal
                )
            }
        }
    }
}

@Composable
fun YbotInput(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    canSend: Boolean,
    isBusy: Boolean,
    onPlusClick: () -> Unit,
    onActionClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val shape = RoundedCornerShape(YbotTokens.RadiusInput)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(YbotTokens.Card)
            .border(1.dp, YbotTokens.Border, shape)
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .background(YbotTokens.SurfaceSecondary)
                .clickable(onClick = onPlusClick),
            contentAlignment = Alignment.Center
        ) {
            Icon(Lucide.Plus, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(YbotTokens.IconSmall))
        }
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.weight(1f),
            textStyle = TextStyle(color = YbotTokens.TextPrimary, fontSize = 16.sp),
            cursorBrush = SolidColor(YbotTokens.TextPrimary),
            maxLines = 4,
            decorationBox = { inner ->
                Box {
                    if (value.isEmpty()) Text(placeholder, color = YbotTokens.TextSecondary, fontSize = 16.sp)
                    inner()
                }
            }
        )
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(CircleShape)
                .background(YbotTokens.ButtonLight)
                .clickable(onClick = onActionClick),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = if (!canSend && isBusy) Lucide.Square else Lucide.ArrowUp,
                contentDescription = null,
                tint = YbotTokens.Bg,
                modifier = Modifier.size(YbotTokens.IconSmall)
            )
        }
    }
}

@Composable
fun ChatMessage(text: String, isUser: Boolean, modifier: Modifier = Modifier) {
    if (isUser) {
        Box(modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
            Text(
                text = text,
                color = YbotTokens.TextPrimary,
                fontSize = 15.sp,
                lineHeight = 21.sp,
                modifier = Modifier
                    .widthIn(max = 280.dp)
                    .clip(RoundedCornerShape(YbotTokens.RadiusBubble))
                    .background(YbotTokens.SurfaceSecondary)
                    .padding(horizontal = 16.dp, vertical = 12.dp)
            )
        }
    } else {
        Row(
            modifier = modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.Top
        ) {
            YbotOrb(30.dp, Modifier.padding(top = 2.dp))
            Text(
                text = text,
                color = YbotTokens.TextPrimary,
                fontSize = 15.sp,
                lineHeight = 21.sp,
                modifier = Modifier
                    .widthIn(max = 280.dp)
                    .clip(RoundedCornerShape(YbotTokens.RadiusBubble))
                    .background(YbotTokens.Card)
                    .border(1.dp, YbotTokens.Border, RoundedCornerShape(YbotTokens.RadiusBubble))
                    .padding(horizontal = 16.dp, vertical = 12.dp)
            )
        }
    }
}

@Composable
fun PhoneControlPanel(active: Boolean, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .size(196.dp)
            .clip(CircleShape)
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF262626), Color(0xFF121212), YbotTokens.Bg)
                )
            )
            .border(1.dp, Color(0xFF242424), CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(144.dp)
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        colors = listOf(Color(0xFF222222), Color(0xFF0E0E0E))
                    )
                )
                .border(1.dp, Color(0xFF3A3A3A), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            YbotLogo(52.dp, tint = if (active) YbotTokens.TextPrimary else YbotTokens.TextSecondary)
        }
    }
}
