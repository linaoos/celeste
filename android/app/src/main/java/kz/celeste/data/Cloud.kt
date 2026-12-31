package kz.celeste.data

import kz.celeste.BuildConfig
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.*
import java.util.concurrent.TimeUnit

const val PROMPT = "Ты Celeste, голосовой ассистент на телефоне пользователя. Говори по-русски коротко и спокойно, тёплым и уверенным тоном. Если задача - действие на телефоне, выполняй её молча через инструменты и не пересказывай шаги. Отвечай голосом только когда пользователь задал вопрос; короткие ответы (до 25 слов) говори, длинные отправляй через show_card и сообщай одной фразой. Перед отправкой сообщений, платежами, удалением и любыми действиями от имени пользователя запрашивай подтверждение через ask_user. Никогда не читай и не трогай запрещённые приложения. Если не уверена в результате шага, проверь экран через get_screen. После двух неудачных попыток остановись и сообщи."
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
    fun message(s:String){messages.value=(messages.value+s).takeLast(60)}
    fun config()=obj("language" to prefs.value.optString("language","ru"),"limit" to prefs.value.optInt("word_limit",25))
}
interface TextBackend { suspend fun next(context:String):JSONObject }
object Cloud:TextBackend {
    val http=OkHttpClient.Builder().callTimeout(38,TimeUnit.SECONDS).build()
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
}
