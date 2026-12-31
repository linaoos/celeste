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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.TextStyle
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

private val ink=Color(0xff101010)
private val card=Color(0xff1c1c1c)
private val blue=Color(0xff3aa0ff)
private val deep=Color(0xff0a2447)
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
            try{withTimeout(120000){a.run(input)}}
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
            val msgs by Hub.messages.collectAsState()
            val drawer=rememberDrawerState(DrawerValue.Closed)
            val scope=rememberCoroutineScope()
            val tabs=if(prefs.optString("language")=="en")listOf("Chat","Feed","Permissions","Security","Settings")
                else listOf("Чат","Лента","Разрешения","Защита","Настройки")
            MaterialTheme(colorScheme=darkColorScheme(primary=blue,background=ink,surface=Color(0xff171717),onSurface=Color.White)){
                ModalNavigationDrawer(drawerContent={
                    ModalDrawerSheet{
                        Column(Modifier.fillMaxHeight().padding(20.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                            Text("Ybot",fontSize=28.sp,fontWeight=FontWeight.Bold,color=Color.White)
                            Spacer(Modifier.height(12.dp))
                            if(logged)tabs.forEachIndexed{i,s->
                                Text(s,Modifier.fillMaxWidth().clickable{page=i;error="";scope.launch{drawer.close()}}.padding(vertical=14.dp),
                                    fontSize=20.sp,color=if(page==i)blue else Color.White)
                            }
                            Spacer(Modifier.weight(1f))
                            if(logged)Pill(tr("Новый чат","New chat"),Color.White,Color.Black){
                                Hub.messages.value=listOf<String>();page=0;scope.launch{drawer.close()}
                            }
                        }
                    }
                },drawerState=drawer,gesturesEnabled=logged){
                    Column(Modifier.fillMaxSize().background(ink).safeDrawingPadding().padding(horizontal=16.dp,vertical=10.dp),
                        verticalArrangement=Arrangement.spacedBy(12.dp)){
                        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                            Round("☰"){scope.launch{drawer.open()}}
                            Spacer(Modifier.weight(1f))
                            Text(if(running)"Celeste · "+phase.name else "Ybot",color=blue,fontSize=13.sp)
                        }
                        if(error.isNotBlank())Text(error,Modifier.clickable{error=""},color=Color(0xffffad92))
                        if(logged && q.isNotBlank())Panel{
                            Text(q)
                            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                                listOf(true,false).forEach{yes->
                                    Pill(if(yes)tr("Да","Yes") else tr("Нет","No"),if(yes)Color.White else Color(0xff2a2a2a),if(yes)Color.Black else Color.White){
                                        localAgent?.confirm(yes)?:CelesteService.instance?.confirm(yes)
                                    }
                                }
                            }
                        }
                        CompositionLocalProvider(LocalContentColor provides Color.White){
                            if(!logged)Login()
                            else if(page==0)ChatPage(phase,wake,msgs)
                            else key(page){
                                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                                    verticalArrangement=Arrangement.spacedBy(12.dp)){
                                    when(page){
                                        1->Feed()
                                        2->Permissions()
                                        3->Security()
                                        4->Preferences(prefs)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    @Composable private fun Round(label:String,onClick:()->Unit){
        Box(Modifier.size(48.dp).background(Color(0xff0a0a0a),CircleShape).border(1.dp,Color(0xff2a2a2a),CircleShape).clickable(onClick=onClick),
            contentAlignment=Alignment.Center){Text(label,color=Color.White,fontSize=20.sp)}
    }
    @Composable private fun Pill(label:String,bg:Color,fg:Color,onClick:()->Unit){
        Box(Modifier.background(bg,RoundedCornerShape(50)).clickable(onClick=onClick).padding(horizontal=18.dp,vertical=12.dp)){
            Text(label,color=fg,fontWeight=FontWeight.Medium)
        }
    }
    @Composable private fun Panel(content:@Composable ColumnScope.()->Unit){
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(20.dp),color=card,contentColor=Color.White){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
        }
    }
    @Composable private fun ColumnScope.ChatPage(phase:Phase,wake:Boolean,msgs:List<String>){
        var text by remember{mutableStateOf("")}
        val scroll=rememberScrollState()
        val tips=listOf(
            tr("Открой Spotify и включи музыку","Open Spotify and play music"),
            tr("Найди на YouTube lo-fi и включи первое видео","Search YouTube for lo-fi and play the first video"),
            tr("Что сейчас на экране?","What is on my screen?"))
        LaunchedEffect(msgs.size){scroll.animateScrollTo(scroll.maxValue)}
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(scroll),verticalArrangement=Arrangement.spacedBy(10.dp)){
            if(msgs.isEmpty()){
                Spacer(Modifier.height(80.dp))
                Box(Modifier.size(150.dp).align(Alignment.CenterHorizontally).alpha(.55f).clickable{service("VOICE")}){Sphere()}
                Text(if(wake)tr("Жду «Celeste»","Listening for Celeste") else tr("Нажмите на шар","Tap the orb"),
                    Modifier.align(Alignment.CenterHorizontally),color=Color.Gray)
            }else msgs.takeLast(30).forEach{m->
                if(m.startsWith("› "))Box(Modifier.fillMaxWidth(),contentAlignment=Alignment.CenterEnd){
                    Text(m.removePrefix("› "),Modifier.background(Color(0xff2a2a2a),RoundedCornerShape(20.dp)).padding(horizontal=14.dp,vertical=10.dp),color=Color.White)
                }else Text(m,color=Color.White,fontSize=16.sp)
            }
        }
        if(msgs.isEmpty() && text.isBlank())Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
            tips.forEach{t->Pill(t,card,Color.White){text=t}}
        }
        Column(Modifier.fillMaxWidth().background(card,RoundedCornerShape(28.dp)).padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
            BasicTextField(text,{text=it},Modifier.fillMaxWidth(),textStyle=TextStyle(color=Color.White,fontSize=18.sp),
                cursorBrush=SolidColor(Color.White),maxLines=4,decorationBox={inner->
                    Box{
                        if(text.isEmpty())Text(tr("Задайте любой вопрос","Ask anything"),color=Color.Gray,fontSize=18.sp)
                        inner()
                    }
                })
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
                Round("+"){Hub.messages.value=listOf<String>()}
                Pill(if(phase==Phase.IDLE)tr("Быстрый","Fast") else phase.name,Color(0xff262626),Color.White){}
                Spacer(Modifier.weight(1f))
                if(text.isNotBlank() && (phase==Phase.IDLE || Policy.stop(text)))
                    Pill(tr("Отправить","Send"),Color.White,Color.Black){sendText(text.trim());text=""}
                else Pill(if(phase==Phase.IDLE)tr("Голосовой","Voice") else tr("Стоп","Stop"),Color.White,Color.Black){
                    if(phase==Phase.IDLE)service("VOICE") else cancelCommand()
                }
            }
        }
    }
    @Composable private fun Login(){
        var email by remember{mutableStateOf("")}
        var pass by remember{mutableStateOf("")}
        var pending by remember{mutableStateOf(false)}
        val scope=rememberCoroutineScope()
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
            Box(Modifier.size(180.dp).align(Alignment.CenterHorizontally).alpha(.7f)){Sphere()}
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
        Pill(tr("Обновить","Refresh"),card,Color.White){reload++}
        if(list.isEmpty())Text(tr("Пока нет записей","Nothing yet"))
        list.forEach{r->Panel{
            Text(r.optString("title",r.optString("command")),color=blue,fontWeight=FontWeight.Bold)
            Text(r.optString("markdown",r.optString("result")))
            Text(r.optString("status")+"  "+r.optString("created_at").take(16).replace("T"," ")+" UTC",fontSize=12.sp,color=Color.Gray)
            r.optJSONArray("steps")?.let{steps->Text((0 until steps.length()).joinToString(" › "){steps.getJSONObject(it).optString("tool")},fontSize=12.sp,color=Color.Gray)}
        }}
    }
    @Composable private fun Permissions(){
        val connected by Screen.current.collectAsState()
        val running by Hub.running.collectAsState()
        val uri=("package:"+packageName).toUri()
        fun go(i:Intent){runCatching{startActivity(i)}.onFailure{error="Settings unavailable"}}
        Text(tr("Команды, текст экрана и скриншоты отправляются в Grok. Включайте доступ только если согласны. После обновления заново включите службу Accessibility, чтобы появились скриншоты и нажатия.","Commands, screen text and screenshots go to Grok. Re-enable the Accessibility service after updating to get screenshots and taps."),color=Color.Gray)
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
        Pill(if(running)tr("Выключить","Turn off") else tr("Запустить Celeste","Start Celeste"),Color.White,Color.Black){
            if(running)stopService(Intent(this,CelesteService::class.java)) else service("ON")
        }
    }
    @Composable private fun Permission(name:String,ok:Boolean,onClick:()->Unit){
        Row(Modifier.fillMaxWidth().background(card,RoundedCornerShape(16.dp)).clickable(onClick=onClick).padding(16.dp),verticalAlignment=Alignment.CenterVertically){
            Text(name,Modifier.weight(1f),color=Color.White)
            Text(if(ok)"ON" else "OFF",color=if(ok)blue else Color.Gray,fontWeight=FontWeight.Bold)
        }
    }
    @Composable private fun Security(){
        val blocked by Hub.blocked.collectAsState()
        val prefs by Hub.prefs.collectAsState()
        val scope=rememberCoroutineScope()
        Text(tr("Доступны все приложения, кроме банков, кошельков, бирж, магазина приложений и настроек. Здесь можно закрыть ещё и свои. Включённый переключатель запрещает доступ.","All apps are available except banks, wallets, exchanges, the app store and settings. Switch on to block more."),color=Color.Gray)
        (Policy.apps.values.distinct()+blocked).distinct().forEach{pkg->
            Row(verticalAlignment=Alignment.CenterVertically){
                Text(pkg,Modifier.weight(1f),fontSize=13.sp)
                Switch(pkg in blocked,{b->scope.launch{runCatching{Cloud.block(pkg,b)}.onFailure{error=it.message.orEmpty()}}})
            }
        }
        val strict=prefs.optString("confirmations","always")=="always"
        Text(tr("Нажатия и ввод требуют подтверждения, кроме пропуска рекламы. Отправка сообщений всегда требует «да». Строгий режим также проверяет прокрутку и возврат.","Taps and typing need confirmation. Sending a message always needs a yes. Strict mode also confirms scroll and back."),color=Color.Gray)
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
            Pill(tr("Сохранить","Save"),Color.White,Color.Black){scope.launch{save(JSONObject(p.toString()).put("volume",volume.toDouble()).put("sensitivity",sensitivity.toDouble())
                .put("word_limit",limit.toInt()).put("overlay",overlay).put("language",if(english)"en" else "ru"))}}
        }
    }
}
