package kz.celeste.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONArray
import org.json.JSONObject

data class Colleague(
    val id: String,
    val name: String,
    val role: String,
    val accent: Long,
    val notifications: Boolean = true,
)

data class ChatItem(
    val id: String,
    val colleagueId: String,
    val mine: Boolean,
    val kind: String,
    val text: String,
    val title: String = "",
    val payload: String = "",
    val at: Long = System.currentTimeMillis(),
)

object Crew {
    val colleagues = MutableStateFlow(defaults())
    val activeId = MutableStateFlow("a")
    val phoneId = MutableStateFlow("a")
    val onboarded = MutableStateFlow(false)
    val premium = MutableStateFlow(false)
    val chats = MutableStateFlow<Map<String, List<ChatItem>>>(emptyMap())
    val choices = MutableStateFlow<List<String>>(emptyList())
    private var app: Context? = null

    fun attach(context: Context) {
        app = context.applicationContext
        val p = context.getSharedPreferences("crew", Context.MODE_PRIVATE)
        onboarded.value = p.getBoolean("onboarded", false)
        premium.value = p.getBoolean("premium", false)
        phoneId.value = p.getString("phone", "a") ?: "a"
        activeId.value = p.getString("active", "a") ?: "a"
        p.getString("colleagues", null)?.let { raw ->
            runCatching { colleagues.value = parse(JSONArray(raw)) }
        }
        p.getString("chats", null)?.let { raw ->
            runCatching { chats.value = parseChats(JSONObject(raw)) }
        }
    }

    fun active(): Colleague = colleagues.value.first { it.id == activeId.value }
    fun byId(id: String) = colleagues.value.firstOrNull { it.id == id } ?: active()
    fun screenAllowed(id: String = activeId.value) = premium.value && phoneId.value == id

    fun select(id: String) {
        if (colleagues.value.none { it.id == id }) return
        activeId.value = id
        persist()
    }

    fun rename(id: String, name: String, role: String = byId(id).role) {
        val clean = name.trim().take(24).ifBlank { byId(id).name }
        colleagues.value = colleagues.value.map {
            if (it.id == id) it.copy(name = clean, role = role.trim().take(40)) else it
        }
        persist()
    }

    fun setRole(id: String, role: String) = rename(id, byId(id).name, role)

    fun setNotifications(id: String, on: Boolean) {
        colleagues.value = colleagues.value.map { if (it.id == id) it.copy(notifications = on) else it }
        persist()
    }

    fun setPhone(id: String) {
        if (colleagues.value.any { it.id == id }) phoneId.value = id
        persist()
    }

    fun setPremium(on: Boolean) {
        premium.value = on
        persist()
    }

    fun finishOnboarding() {
        onboarded.value = true
        persist()
        colleagues.value.forEach { c ->
            if (thread(c.id).isEmpty()) {
                append(c.id, ChatItem(newId(), c.id, false, "text",
                    "Привет! Я ${c.name}. ${c.role.ifBlank { "Могу помочь с делами, поиском и напоминаниями." }}"))
            }
        }
    }

    fun restore(settings: JSONObject) {
        if (settings.has("premium")) premium.value = settings.optBoolean("premium")
        settings.optString("phone_colleague").takeIf { it == "a" || it == "b" }?.let { phoneId.value = it }
        val raw = settings.opt("colleagues")
        val arr = when (raw) {
            is JSONArray -> raw
            is String -> runCatching { JSONArray(raw) }.getOrNull()
            else -> null
        }
        if (arr != null && arr.length() >= 2) colleagues.value = parse(arr)
        if (settings.optBoolean("onboarded")) onboarded.value = true
        persist()
    }

    fun snapshot(): JSONObject = obj(
        "premium" to premium.value,
        "phone_colleague" to phoneId.value,
        "onboarded" to onboarded.value,
        "colleagues" to JSONArray(colleagues.value.map {
            obj("id" to it.id, "name" to it.name, "role" to it.role,
                "accent" to it.accent, "notifications" to it.notifications)
        }),
    )

    fun thread(id: String) = chats.value[id].orEmpty()

    fun append(colleagueId: String, item: ChatItem) {
        val next = (thread(colleagueId) + item).takeLast(80)
        chats.value = chats.value + (colleagueId to next)
        persistChats()
    }

    fun appendActive(item: ChatItem) = append(activeId.value, item)

    fun clear(id: String) {
        chats.value = chats.value + (id to emptyList())
        persistChats()
    }

    fun newId() = java.util.UUID.randomUUID().toString()

    fun saveImage(b64: String): String {
        val dir = app?.cacheDir ?: return ""
        val file = java.io.File(dir, "img-" + newId() + ".img")
        file.writeBytes(android.util.Base64.decode(b64, android.util.Base64.DEFAULT))
        return file.absolutePath
    }

    private fun persist() {
        val c = app ?: return
        c.getSharedPreferences("crew", Context.MODE_PRIVATE).edit()
            .putBoolean("onboarded", onboarded.value)
            .putBoolean("premium", premium.value)
            .putString("phone", phoneId.value)
            .putString("active", activeId.value)
            .putString("colleagues", JSONArray(colleagues.value.map {
                obj("id" to it.id, "name" to it.name, "role" to it.role,
                    "accent" to it.accent, "notifications" to it.notifications)
            }).toString())
            .apply()
    }

    private fun persistChats() {
        val c = app ?: return
        val root = JSONObject()
        chats.value.forEach { (id, items) ->
            root.put(id, JSONArray(items.map {
                obj("id" to it.id, "colleagueId" to it.colleagueId, "mine" to it.mine,
                    "kind" to it.kind, "text" to it.text, "title" to it.title,
                    "payload" to it.payload.take(120_000), "at" to it.at)
            }))
        }
        c.getSharedPreferences("crew", Context.MODE_PRIVATE).edit().putString("chats", root.toString()).apply()
    }

    private fun parse(arr: JSONArray): List<Colleague> {
        val base = defaults()
        return base.mapIndexed { index, fallback ->
            val o = (0 until arr.length()).map { arr.getJSONObject(it) }
                .firstOrNull { it.optString("id") == fallback.id } ?: arr.optJSONObject(index) ?: return@mapIndexed fallback
            fallback.copy(
                name = o.optString("name", fallback.name).ifBlank { fallback.name }.take(24),
                role = o.optString("role", fallback.role).take(40),
                accent = o.optLong("accent", fallback.accent),
                notifications = o.optBoolean("notifications", true),
            )
        }
    }

    private fun parseChats(root: JSONObject): Map<String, List<ChatItem>> {
        val out = mutableMapOf<String, List<ChatItem>>()
        root.keys().forEach { id ->
            val arr = root.optJSONArray(id) ?: return@forEach
            out[id] = (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                ChatItem(o.optString("id", newId()), id, o.optBoolean("mine"),
                    o.optString("kind", "text"), o.optString("text"), o.optString("title"),
                    o.optString("payload"), o.optLong("at", System.currentTimeMillis()))
            }
        }
        return out
    }

    private fun defaults() = listOf(
        Colleague("a", "Коллега", "Помощник", 0xff3d7eff),
        Colleague("b", "Напарник", "Помощник", 0xffff4fa3),
    )
}
