package kz.celeste.ui

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.composables.icons.lucide.*
import kz.celeste.data.Hub.tr
import kz.celeste.data.Phase

@Composable
fun ChatScreen(
    messages: List<Pair<Boolean, String>>,
    phase: Phase,
    question: String,
    onBack: () -> Unit,
    onHistory: () -> Unit,
    onSend: (String) -> Unit,
    onVoice: () -> Unit,
    onStop: () -> Unit,
    onConfirm: (Boolean) -> Unit
) {
    val ctx = LocalContext.current
    var draft by remember { mutableStateOf("") }
    var attachedLabel by remember { mutableStateOf<String?>(null) }
    var attachedPayload by remember { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.lastIndex)
    }

    fun readFileName(uri: Uri): String {
        ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return c.getString(0) ?: "file"
        }
        return uri.lastPathSegment ?: "file"
    }

    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            val name = readFileName(uri)
            val text = runCatching {
                ctx.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText().take(3500) }
            }.getOrNull().orEmpty()
            attachedLabel = name
            attachedPayload = if (text.isNotBlank()) "[Файл: $name]\n$text" else "[Файл: $name]"
        }
    }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            val name = readFileName(uri)
            attachedLabel = name
            attachedPayload = "[Изображение: $name]"
        }
    }

    val busy = phase != Phase.IDLE && phase != Phase.ERROR
    val statusText = when (phase) {
        Phase.IDLE -> tr("В сети", "Online")
        Phase.LISTENING -> tr("Слушаю...", "Listening...")
        Phase.THINKING -> tr("Думаю...", "Thinking...")
        Phase.ACTING -> tr("Выполняю...", "Acting...")
        Phase.SPEAKING -> tr("Говорю...", "Speaking...")
        Phase.CONFIRM -> tr("Жду подтверждения", "Waiting for confirmation")
        Phase.ERROR -> tr("Ошибка", "Error")
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
    ) {
        YbotTopBar(
            leftIcon = Lucide.ChevronLeft,
            onLeftClick = onBack,
            rightIcon = Lucide.Ellipsis,
            onRightClick = onHistory
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(Modifier.size(36.dp)) {
                    YbotOrb(36.dp)
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .align(Alignment.BottomEnd)
                            .clip(CircleShape)
                            .background(YbotTokens.Online)
                            .border(1.5.dp, YbotTokens.Bg, CircleShape)
                    )
                }
                Column {
                    Text("Ybot", color = YbotTokens.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text(statusText, color = YbotTokens.TextSecondary, fontSize = 12.sp)
                }
            }
        }

        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (messages.isEmpty()) {
                item {
                    ChatMessage(
                        text = tr("Привет! Чем я могу помочь сегодня?", "Hey! How can I help you today?"),
                        isUser = false
                    )
                }
            }
            items(messages) { (isUser, text) ->
                ChatMessage(text = text, isUser = isUser)
            }
        }

        if (phase == Phase.CONFIRM && question.isNotBlank()) {
            YbotCard(
                modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                radius = 18.dp
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(question, color = YbotTokens.TextPrimary, fontSize = 14.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        YbotButton(
                            text = tr("Да", "Yes"),
                            onClick = { onConfirm(true) },
                            modifier = Modifier.weight(1f).height(44.dp),
                            primary = true
                        )
                        YbotButton(
                            text = tr("Нет", "No"),
                            onClick = { onConfirm(false) },
                            modifier = Modifier.weight(1f).height(44.dp),
                            primary = false
                        )
                    }
                }
            }
        }

        if (attachedLabel != null) {
            Row(
                modifier = Modifier
                    .padding(bottom = 8.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(YbotTokens.SurfaceSecondary)
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Lucide.Paperclip, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(14.dp))
                Text(attachedLabel!!, color = YbotTokens.TextPrimary, fontSize = 12.sp, maxLines = 1)
                Icon(
                    Lucide.X,
                    contentDescription = null,
                    tint = YbotTokens.TextSecondary,
                    modifier = Modifier.size(14.dp).clickable { attachedLabel = null; attachedPayload = null }
                )
            }
        }

        val canSend = draft.isNotBlank() || attachedPayload != null
        YbotInput(
            value = draft,
            onValueChange = { draft = it },
            placeholder = tr("Написать Ybot...", "Message Ybot..."),
            canSend = canSend,
            isBusy = busy,
            onPlusClick = { filePicker.launch(arrayOf("*/*")) },
            onActionClick = {
                if (canSend) {
                    val body = listOfNotNull(attachedPayload, draft.trim().takeIf { it.isNotEmpty() }).joinToString("\n")
                    draft = ""
                    attachedLabel = null
                    attachedPayload = null
                    onSend(body)
                } else if (busy) {
                    onStop()
                } else {
                    onVoice()
                }
            }
        )

        Spacer(Modifier.height(10.dp))

        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .height(40.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(YbotTokens.Card)
                    .border(1.dp, YbotTokens.Border, RoundedCornerShape(20.dp))
                    .clickable { imagePicker.launch("image/*") }
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(Lucide.Image, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(tr("Картинка", "Image"), color = YbotTokens.TextPrimary, fontSize = 13.sp, maxLines = 1)
            }

            Row(
                modifier = Modifier
                    .weight(1f)
                    .height(40.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(YbotTokens.Card)
                    .border(1.dp, YbotTokens.Border, RoundedCornerShape(20.dp))
                    .clickable { filePicker.launch(arrayOf("*/*")) }
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(Lucide.Paperclip, contentDescription = null, tint = YbotTokens.TextPrimary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(tr("Файл", "Attach File"), color = YbotTokens.TextPrimary, fontSize = 13.sp, maxLines = 1)
            }

            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(if (phase == Phase.LISTENING) YbotTokens.ButtonLight else YbotTokens.Card)
                    .border(1.dp, YbotTokens.Border, CircleShape)
                    .clickable(onClick = if (busy) onStop else onVoice),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Lucide.AudioLines,
                    contentDescription = null,
                    tint = if (phase == Phase.LISTENING) YbotTokens.Bg else YbotTokens.TextPrimary,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
