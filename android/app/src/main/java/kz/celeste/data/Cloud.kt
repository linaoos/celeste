package kz.celeste.data

import kz.celeste.BuildConfig
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.*
import java.util.concurrent.TimeUnit

const val PROMPT = "Ты коллега пользователя в Ybot. Говори по-русски коротко и спокойно. Обычные действия на телефоне выполняй сразу и не пересказывай шаги. Подтверждение через ask_user нужно только перед отправкой сообщения, платежом, удалением и изменением переписки. Короткие ответы говори через speak, длинные отправляй через show_card. График, схему или анимацию показывай через show_visual. Картинку рисуй через generate_image только по просьбе. Напоминание или предложение можно отправить через notify_user, без спама. Если управление экраном недоступно, не пытайся его вызвать. Никогда не читай и не трогай запрещённые приложения."
fun obj(vararg pairs:Pair<String,Any>)=JSONObject().apply { pairs.forEach { put(it.first,it.second) } }
enum class Phase { IDLE, LISTENING, THINKING, ACTING, SPEAKING, ERROR, CONFIRM }
object Hub {
    val phase=MutableStateFlow(Phase.IDLE)
    val amplitude=MutableStateFlow(0f)
    val question=MutableStateFlow("")
    val running=MutableStateFlow(false)
    val wake=MutableStateFlow(false)
    val messages=MutableStateFlow(listOf<String>())
    val prefs=MutableStateFlow(JSONObject())
    val blocked=MutableStateFlow(setOf<String>())
    val english get()=prefs.value.optString("language")=="en"
    fun tr(ru:String,en:String)=if(english) en else ru
    fun message(s:String){
        messages.value=(messages.value+s).takeLast(60)
        val mine=s.startsWith("› ")
        Crew.appendActive(ChatItem(Crew.newId(),Crew.activeId.value,mine,if(mine)"user" else "text",s.removePrefix("› ")))
    }
    fun config():JSONObject {
        val mate=Crew.active()
        return obj("language" to prefs.value.optString("language","ru"),"limit" to prefs.value.optInt("word_limit",25),
            "core" to true,"screen" to Crew.screenAllowed(),"colleague" to mate.name,"role" to mate.role,
            "colleague_id" to mate.id,"premium" to Crew.premium.value)
    }
}
interface TextBackend { suspend fun next(context:String):JSONObject }
object Cloud:TextBackend {
    val http=OkHttpClient.Builder().callTimeout(70,TimeUnit.SECONDS).build()
    @Volatile private var jwt=""
    private var refresh=""
    private var expires=0L
    val logged=MutableStateFlow(false)
    @Synchronized private fun send(path:String,body:JSONObject?,method:String):String {
        require(BuildConfig.KEY.isNotBlank()){"SUPABASE_PUBLISHABLE_KEY"}
        if(!path.startsWith("auth/") && System.currentTimeMillis()>expires){
            check(refresh.isNotEmpty()){"Войдите снова"}
            session(JSONObject(send("auth/v1/token?grant_type=refresh_token",obj("refresh_token" to refresh),"POST")))
        }
        val r=Request.Builder().url(BuildConfig.URL+"/"+path).header("apikey",BuildConfig.KEY)
        if(!path.startsWith("auth/")) r.header("Authorization","Bearer "+jwt)
        if(path.startsWith("rest/"))r.header("Prefer","resolution=merge-duplicates,return=minimal")
        r.method(method,body?.toString()?.toRequestBody("application/json".toMediaType()))
        return http.newCall(r.build()).execute().use {
            check(it.isSuccessful){"HTTP "+it.code}
            it.body.string()
        }
    }
    private fun session(j:JSONObject){
        jwt=j.getString("access_token")
        refresh=j.getString("refresh_token")
        expires=System.currentTimeMillis()+(j.optLong("expires_in",3600)-60)*1000
    }
    suspend fun login(email:String,password:String,signup:Boolean)=withContext(Dispatchers.IO){
        val j=JSONObject(send("auth/v1/"+if(signup)"signup" else "token?grant_type=password",
            obj("email" to email.trim(),"password" to password),"POST"))
        check(j.has("access_token")){"Проверьте почту / Check email"}
        session(j)
        Hub.prefs.value=rows("settings").optJSONObject(0)?:JSONObject()
        Crew.restore(Hub.prefs.value)
        val apps=rows("blocked_apps")
        Hub.blocked.value=(0 until apps.length()).map{apps.getJSONObject(it).getString("package")}.toSet()
        logged.value=true
    }
    suspend fun rows(table:String)=withContext(Dispatchers.IO){JSONArray(send("rest/v1/"+table,null,"GET"))}
    suspend fun save(table:String,j:JSONObject)=withContext(Dispatchers.IO){send("rest/v1/"+table,j,"POST")}
    suspend fun block(pkg:String,add:Boolean)=withContext(Dispatchers.IO){
        require(pkg.matches(Regex("[a-zA-Z0-9_.]+")))
        if(add) save("blocked_apps",obj("package" to pkg))
        else send("rest/v1/blocked_apps?package=eq."+pkg,null,"DELETE")
        Hub.blocked.value=if(add) Hub.blocked.value+pkg else Hub.blocked.value-pkg
    }
    suspend fun function(name:String,b:JSONObject)=withContext(Dispatchers.IO){
        JSONObject(send("functions/v1/celeste-"+name,b,"POST"))
    }
    override suspend fun next(context:String)=function("chat",Hub.config().put("input",context))
    suspend fun draw(prompt:String)=withContext(Dispatchers.IO){
        JSONObject(send("functions/v1/celeste-chat",Hub.config().put("draw",prompt.take(400)),"POST"))
    }
}
