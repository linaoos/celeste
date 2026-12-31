package kz.celeste.ui

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import androidx.core.net.toUri
import android.os.*
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import kz.celeste.agent.Agent
import kotlinx.coroutines.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.*
import kotlinx.coroutines.launch
import kz.celeste.accessibility.Screen
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.service.CelesteService
import kz.celeste.tools.Policy
import org.json.*

private val aqua=Color(0xff63e4e5)
private val night=Color(0xff080f1b)
class MainActivity:ComponentActivity(){
    private var page by mutableIntStateOf(0)
    private var tick by mutableIntStateOf(0)
    private var error by mutableStateOf("")
    private var chat:Job?=null
    private var localAgent:Agent?=null
    private fun cancelCommand(){chat?.cancel();CelesteService.instance?.abort()}
    private fun sendText(input:String){
        if(Policy.stop(input)){cancelCommand();return}
        Hub.message("› "+input)
        if(mic() && Settings.canDrawOverlays(this)){service("TEXT",input);return}
        val a=Agent(Cloud,null,{false},{},{_,_->})
        localAgent=a
        chat=lifecycleScope.launch{
            var status="ok"
            try{withTimeout(90000){a.run(input)}}
            catch(e:CancellationException){status="stopped"}
            catch(e:Exception){status="error";error=e.message.orEmpty()}
            finally {
                localAgent=null
                Hub.phase.value=Phase.IDLE
                lifecycleScope.launch{a.persist(status)}
            }
        }
    }
    private val request=registerForActivityResult(ActivityResultContracts.RequestPermission()){tick++}
    override fun onResume(){super.onResume();tick++}
    private fun mic()=checkSelfPermission(Manifest.permission.RECORD_AUDIO)==android.content.pm.PackageManager.PERMISSION_GRANTED
    private fun service(action:String,input:String=""){
        if(!mic()||!Settings.canDrawOverlays(this)){
            page=2;error=tr("Нужны микрофон и оверлей","Microphone and overlay required");return
        }
        runCatching{startForegroundService(Intent(this,CelesteService::class.java).setAction(action).putExtra("input",input))}
            .onFailure{error=it.javaClass.simpleName}
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        setContent{
            val logged by Cloud.logged.collectAsState()
            val prefs by Hub.prefs.collectAsState()
            val phase by Hub.phase.collectAsState()
            val q by Hub.question.collectAsState()
            val running by Hub.running.collectAsState()
            val wake by Hub.wake.collectAsState()
            MaterialTheme(colorScheme=darkColorScheme(primary=aqua,background=night,surface=Color(0xff142234))){
                Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xff112b42),night,night)))
                    .safeDrawingPadding().padding(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
                    Row(verticalAlignment=Alignment.CenterVertically){
                        Text("Ybot",fontSize=28.sp,fontWeight=FontWeight.Bold,color=Color.White,modifier=Modifier.weight(1f))
                        Text(if(running)"Celeste  /  "+phase.name else "Celeste",color=aqua,fontSize=12.sp)
                    }
                    if(logged){
                        val tabs=if(prefs.optString("language")=="en")listOf("Chat","Feed","Permissions","Security","Settings")
                            else listOf("Чат","Лента","Разрешения","Защита","Настройки")
                        Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)){
                            tabs.forEachIndexed{i,s->FilterChip(page==i,{page=i;error=""},{Text(s)})}
                        }
                        if(q.isNotBlank())Panel{
                            Text(q)
                            Row{listOf(true,false).forEach{yes->TextButton({localAgent?.confirm(yes)?:CelesteService.instance?.confirm(yes)}){
                                Text(if(yes)tr("Да","Yes") else tr("Нет","No"))
                            }}}
                        }
                    }
                    if(error.isNotBlank())Text(error,Modifier.clickable{error=""},color=Color(0xffffad92))
                    CompositionLocalProvider(LocalContentColor provides Color.White){
                        if(!logged)Login() else key(page){
                            Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                                verticalArrangement=Arrangement.spacedBy(12.dp)){
                                when(page){
                                    0->{
                                        Box(Modifier.size(146.dp).align(Alignment.CenterHorizontally).clickable{service("VOICE")}){Sphere()}
                                        Text(if(wake)tr("Жду «Celeste»","Listening for Celeste") else tr("Нажмите на шар","Tap the orb"),color=aqua)
                                        val messages by Hub.messages.collectAsState()
                                        messages.takeLast(15).forEach{Panel{Text(it)}}
                                    }
                                    1->Feed()
                                    2->Permissions()
                                    3->Security()
                                    4->Preferences(prefs)
                                }
                            }
                            if(page==0){
                                var text by remember{mutableStateOf("")}
                                OutlinedTextField(text,{text=it},Modifier.fillMaxWidth(),placeholder={Text(tr("Спросите Celeste","Ask Celeste"))},maxLines=4)
                                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                                    Button({
                                        sendText(text.trim())
                                        text=""
                                    },enabled=text.isNotBlank() && (phase==Phase.IDLE || Policy.stop(text))){Text(tr("Отправить","Send"))}
                                    OutlinedButton({if(phase==Phase.IDLE)service("VOICE") else cancelCommand()}){
                                        Text(if(phase==Phase.IDLE)tr("Микрофон","Mic") else tr("Стоп","Stop"))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    @Composable private fun Panel(content:@Composable ColumnScope.()->Unit){
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(20.dp),color=Color(0xff142234),contentColor=Color.White){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
        }
    }
    @Composable private fun Login(){
        var email by remember{mutableStateOf("")}
        var pass by remember{mutableStateOf("")}
        var pending by remember{mutableStateOf(false)}
        val scope=rememberCoroutineScope()
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
            Box(Modifier.size(180.dp).align(Alignment.CenterHorizontally)){Sphere()}
            Text("Вход в Ybot / Sign in",fontSize=23.sp)
            OutlinedTextField(email,{email=it},Modifier.fillMaxWidth(),label={Text("Email")},singleLine=true)
            OutlinedTextField(pass,{pass=it},Modifier.fillMaxWidth(),label={Text("Пароль / Password")},singleLine=true,visualTransformation=PasswordVisualTransformation())
            listOf(false,true).forEach{signup->
                Button({scope.launch{
                    pending=true;error=""
                    runCatching{Cloud.login(email,pass,signup)}.onFailure{error=it.message.orEmpty()}
                    pending=false
                }},Modifier.fillMaxWidth(),enabled=!pending && email.isNotBlank() && pass.isNotBlank()){
                    Text(if(signup)"Регистрация / Sign up" else "Войти / Sign in")
                }
            }
        }
    }
    @Composable private fun Feed(){
        var list by remember{mutableStateOf(listOf<JSONObject>())}
        var reload by remember{mutableIntStateOf(0)}
        LaunchedEffect(reload){
            runCatching{
                list=listOf("task_history","cards").flatMap{table->
                    val rows=Cloud.rows(table+"?order=created_at.desc&limit=40")
                    (0 until rows.length()).map{rows.getJSONObject(it)}
                }.sortedByDescending{it.optString("created_at")}
            }.onFailure{error=it.message.orEmpty()}
        }
        TextButton({reload++}){Text(tr("Обновить","Refresh"))}
        if(list.isEmpty())Text(tr("Пока нет записей","Nothing yet"))
        list.forEach{r->Panel{
            Text(r.optString("title",r.optString("command")),color=aqua,fontWeight=FontWeight.Bold)
            Text(r.optString("markdown",r.optString("result")))
            Text(r.optString("status")+"  "+r.optString("created_at").take(16).replace("T"," ")+" UTC",fontSize=12.sp)
            r.optJSONArray("steps")?.let{steps->Text((0 until steps.length()).joinToString(" › "){steps.getJSONObject(it).optString("tool")},fontSize=12.sp)}
        }}
    }
    @Composable private fun Permissions(){
        val connected by Screen.current.collectAsState()
        val running by Hub.running.collectAsState()
        val uri=("package:"+packageName).toUri()
        fun go(i:Intent){runCatching{startActivity(i)}.onFailure{error="Settings unavailable"}}
        Text(tr("После запуска звук команды и запрошенный текст экрана передаются в Grok. Не включайте доступ без согласия.","Voice commands and requested screen text go to Grok. Enable access only if you agree."))
        key(tick){
            Permission(tr("Микрофон","Microphone"),mic()){request.launch(Manifest.permission.RECORD_AUDIO)}
            Permission(tr("Поверх приложений","Overlay"),Settings.canDrawOverlays(this)){go(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,uri))}
            Permission("Accessibility",connected!=null){go(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))}
            Permission(tr("Уведомления","Notifications"),getSystemService(NotificationManager::class.java).areNotificationsEnabled()){
                if(Build.VERSION.SDK_INT>=33 && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
                    go(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,packageName))
                else if(Build.VERSION.SDK_INT>=33)request.launch(Manifest.permission.POST_NOTIFICATIONS)
                else go(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,uri))
            }
            Permission(tr("Без экономии батареи","Unrestricted battery"),getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)){
                go(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
        }
        Button({if(running)stopService(Intent(this,CelesteService::class.java)) else service("ON")}){
            Text(if(running)tr("Выключить","Turn off") else tr("Запустить Celeste","Start Celeste"))
        }
    }
    @Composable private fun Permission(name:String,ok:Boolean,onClick:()->Unit){
        OutlinedButton(onClick,Modifier.fillMaxWidth()){Text(name+"   /   "+if(ok)"ON" else "OFF")}
    }
    @Composable private fun Security(){
        val blocked by Hub.blocked.collectAsState()
        val prefs by Hub.prefs.collectAsState()
        val scope=rememberCoroutineScope()
        Text(tr("Все приложения вне списка закрыты, включая банки и настройки. Включённый переключатель запрещает доступ.","All unlisted apps are blocked, including banks and settings. Switch on to block."))
        Policy.apps.values.distinct().forEach{pkg->
            Row(verticalAlignment=Alignment.CenterVertically){
                Text(pkg,Modifier.weight(1f),fontSize=13.sp)
                Switch(pkg in blocked,{b->scope.launch{runCatching{Cloud.block(pkg,b)}.onFailure{error=it.message.orEmpty()}}})
            }
        }
        val strict=prefs.optString("confirmations","always")=="always"
        Text(tr("Нажатия и ввод требуют подтверждения, кроме пропуска рекламы. Строгий режим также проверяет прокрутку и возврат.","Confirm taps and typing except ad skip. Strict mode also confirms scroll and back."))
        FilterChip(strict,{scope.launch{save(JSONObject(prefs.toString()).put("confirmations",if(strict)"sensitive" else "always"))}},{Text(tr("Строгий режим","Strict mode"))})
    }
    private suspend fun save(p:JSONObject){
        runCatching{Cloud.save("settings",p);Hub.prefs.value=p;if(Hub.running.value)service("REFRESH")}.onFailure{error=it.message.orEmpty()}
    }
    @Composable private fun Preferences(p:JSONObject){
        val scope=rememberCoroutineScope()
        var volume by remember{mutableFloatStateOf(p.optDouble("volume",.8).toFloat())}
        var sensitivity by remember{mutableFloatStateOf(p.optDouble("sensitivity",.5).toFloat())}
        var limit by remember{mutableFloatStateOf(p.optInt("word_limit",25).toFloat())}
        var overlay by remember{mutableStateOf(p.optBoolean("overlay",true))}
        var english by remember{mutableStateOf(Hub.english)}
        Panel{
            Text(tr("Громкость","Volume"));Slider(volume,{volume=it})
            Text(tr("Чувствительность","Wake sensitivity"));Slider(sensitivity,{sensitivity=it})
            Text(tr("Лимит слов: ","Word limit: ")+limit.toInt());Slider(limit,{limit=it},valueRange=5f..50f)
            FilterChip(overlay,{overlay=!overlay},{Text(tr("Шар в ожидании","Idle orb"))})
            FilterChip(english,{english=!english},{Text(if(english)"English" else "Русский")})
            Button({scope.launch{save(JSONObject(p.toString()).put("volume",volume.toDouble()).put("sensitivity",sensitivity.toDouble())
                .put("word_limit",limit.toInt()).put("overlay",overlay).put("language",if(english)"en" else "ru"))}}){Text(tr("Сохранить","Save"))}
        }
    }
}
