package kz.celeste.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kz.celeste.data.Crew
import kz.celeste.data.Hub

@Composable
fun DrawerPane(
    onChat: (String) -> Unit,
    onPremium: () -> Unit,
    onLibrary: () -> Unit,
    onProjects: () -> Unit,
    onSettings: () -> Unit,
    onClose: () -> Unit,
) {
    val mates by Crew.colleagues.collectAsState()
    val premium by Crew.premium.collectAsState()
    val chats by Crew.chats.collectAsState()
    Column(Modifier.fillMaxHeight().width(320.dp).background(Color(0xff111111)).padding(16.dp).verticalScroll(rememberScrollState())) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            RoundIcon("⌕") {}
            RoundIcon("☰", onClose)
        }
        Spacer(Modifier.height(18.dp))
        listOf("Автоматизации" to onLibrary, "Библиотека" to onLibrary, "Проекты" to onProjects).forEach { (label, click) ->
            Pressable(Modifier.fillMaxWidth().padding(vertical = 10.dp), click) { Text(label, color = Color.White, fontSize = 18.sp) }
        }
        mates.forEach { mate ->
            Pressable(Modifier.fillMaxWidth().padding(vertical = 8.dp), { onChat(mate.id) }) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MateAvatar(mate, 36.dp, false)
                    Column {
                        Text(mate.name, color = Color.White, fontWeight = FontWeight.Medium)
                        Text(mate.role, color = Mute, fontSize = 13.sp)
                    }
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        Row(
            Modifier.fillMaxWidth().background(Accent, RoundedCornerShape(22.dp)).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(if (premium) "Premium" else "Free", color = Color.White, fontWeight = FontWeight.Bold)
                Text(if (premium) "Управление экраном открыто" else "Перейти на более высокий уровень", color = Color.White.copy(0.85f), fontSize = 12.sp)
            }
            Pressable(Modifier.background(Color.White, RoundedCornerShape(50)).padding(horizontal = 12.dp, vertical = 8.dp), onPremium) {
                Text(if (premium) "Статус" else "Улучшить", color = Accent, fontWeight = FontWeight.Medium)
            }
        }
        Spacer(Modifier.height(16.dp))
        Text("Чаты", color = Mute)
        mates.forEach { mate ->
            val last = chats[mate.id]?.lastOrNull()?.text ?: "Пока пусто"
            Pressable(Modifier.fillMaxWidth().padding(vertical = 8.dp), { onChat(mate.id) }) {
                Text(last, color = Color.White, maxLines = 1)
            }
        }
        Spacer(Modifier.height(12.dp))
        Pressable(Modifier.fillMaxWidth().padding(vertical = 10.dp), onSettings) { Text("Настройки", color = Color.White, fontSize = 18.sp) }
    }
}

@Composable
fun PremiumScreen(onBack: () -> Unit, onActivate: () -> Unit, onFree: () -> Unit) {
    val premium by Crew.premium.collectAsState()
    val phone by Crew.phoneId.collectAsState()
    val mate = Crew.byId(phone)
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            RoundIcon("‹", onBack)
            Text("Premium", color = Color.White, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        }
        Text(if (premium) "Сейчас Premium" else "Сейчас бесплатный уровень", color = Mute)
        Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Бесплатно", color = Color.White, fontWeight = FontWeight.Bold)
            Text("Два коллеги, обычные инструменты, история, карточки, графики и предложения.", color = Mute)
            Text("Управление экраном скрыто.", color = Mute)
            Text("Картинки: 2 в день.", color = Mute)
        }
        Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Premium", color = Color.White, fontWeight = FontWeight.Bold)
            Text("Один коллега получает управление экраном: ${mate.name}.", color = Mute)
            Text("Картинки: 6 в день.", color = Mute)
            Text("Выше лимит шагов остаётся в текущих правилах приложений.", color = Mute)
        }
        ChipButton(if (premium) "Premium уже включён" else "Оформить Premium", true, onActivate)
        if (premium) ChipButton("Вернуть бесплатный уровень", onClick = onFree)
        Text("Оплата в магазине ещё не подключена. Кнопка включает Premium на этом аккаунте владельца.", color = Mute, fontSize = 13.sp)
    }
}

@Composable
fun LibraryScreen(title: String, onBack: () -> Unit) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            RoundIcon("‹", onBack)
            Text(title, color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        }
        Text("Здесь появятся сохранённые материалы. Пока это полка-заглушка.", color = Mute)
        Hub.let { }
    }
}

@Composable
fun SettingsScreen(
    onBack: () -> Unit,
    onPermissions: @Composable () -> Unit,
    onSaveCrew: () -> Unit,
) {
    val mates by Crew.colleagues.collectAsState()
    val phone by Crew.phoneId.collectAsState()
    val premium by Crew.premium.collectAsState()
    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            RoundIcon("‹", onBack)
            Text("Настройки", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        }
        Text(if (premium) "Подписка: Premium" else "Подписка: Free", color = Color.White)
        mates.forEach { mate ->
            Column(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(18.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(mate.name, color = Color.White, fontWeight = FontWeight.Bold)
                Text(mate.role, color = Mute)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Уведомления", color = Color.White, modifier = Modifier.weight(1f))
                    Switch(mate.notifications, { Crew.setNotifications(mate.id, it); onSaveCrew() })
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Управление экраном", color = Color.White, modifier = Modifier.weight(1f))
                    Switch(phone == mate.id, {
                        if (it) Crew.setPhone(mate.id)
                        onSaveCrew()
                    })
                }
                Text(
                    if (!premium) "Инструмент экрана скрыт без Premium."
                    else if (phone == mate.id) "Этот коллега может управлять экраном."
                    else "Экран доступен только одному коллеге.",
                    color = Mute, fontSize = 13.sp,
                )
            }
        }
        Text("Разрешения", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        onPermissions()
    }
}
