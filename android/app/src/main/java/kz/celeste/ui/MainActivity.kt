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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import kotlinx.coroutines.launch
import kz.celeste.accessibility.Screen
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.service.CelesteService
import kz.celeste.tools.Policy
import org.json.*

private val ink=Color(0xff0b0b0b)
private val card=Color(0xff161616)
private val line=Color(0xff262626)
private val blue=Color(0xff3aa0ff)
class MainActivity:ComponentActivity(){
    private var page by mutableIntStateOf(0)
    private var sub by mutableIntStateOf(0)
    private var tick by mutableIntStateOf(0)
    private var started by mutableStateOf(false)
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
            page=3;error=tr("Нужны микрофон и оверлей","Microphone and overlay required");return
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
            val msgs by Hub.messages.collectAsState()
            MaterialTheme(colorScheme=darkColorScheme(primary=blue,background=ink,surface=Color(0xff171717),onSurface=Color.White)){
                Box(Modifier.fillMaxSize().background(ink)){
                    CompositionLocalProvider(LocalContentColor provides Color.White){
                        when{
                            !logged && !started -> Welcome()
                            !logged -> Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
                                if(error.isNotBlank())Text(error,Modifier.clickable{error=""},color=Color(0xffffad92))
                                Login()
                            }
                            else -> Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal=16.dp,vertical=10.dp),
                                verticalArrangement=Arrangement.spacedBy(12.dp)){
                                if(error.isNotBlank())Text(error,Modifier.clickable{error=""},color=Color(0xffffad92))
                                if(q.isNotBlank())Panel{
                                    Text(q)
                                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                                        listOf(true,false).forEach{yes->
                                            Pill(if(yes)tr("Да","Yes") else tr("Нет","No"),if(yes)Color.White else Color(0xff2a2a2a),if(yes)Color.Black else Color.White){
                                                localAgent?.confirm(yes)?:CelesteService.instance?.confirm(yes)
                                            }
                                        }
                                    }
                                }
                                key(page,sub){
                                    when{
                                        page==1 -> ChatPage(phase,msgs)
                                        page==3 -> PhoneControl()
                                        else -> Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                                            verticalArrangement=Arrangement.spacedBy(12.dp)){
                                            if(page==0)Home()
                                            else if(sub==0)SettingsList()
                                            else SubPage(prefs)
                                        }
                                    }
                                }
                                if(sub==0 && (page==0||page==2))BottomNav()
                            }
                        }
                    }
                }
            }
        }
    }
    @Composable private fun Orb(d:Dp){
        Box(Modifier.size(d).drawBehind{
            drawCircle(Brush.radialGradient(listOf(Color(0xff5a5a5a),Color(0xff1a1a1a),Color(0xff050505)),
                center=Offset(size.width*.35f,size.height*.3f),radius=size.width*.75f))
        })
    }
    @Composable private fun Round(label:String,onClick:()->Unit){
        Box(Modifier.size(46.dp).background(Color(0xff141414),CircleShape).border(1.dp,line,CircleShape).clickable(onClick=onClick),
            contentAlignment=Alignment.Center){Text(label,color=Color.White,fontSize=20.sp)}
    }
    @Composable private fun Pill(label:String,bg:Color,fg:Color,onClick:()->Unit){
        Box(Modifier.background(bg,RoundedCornerShape(50)).clickable(onClick=onClick).padding(horizontal=18.dp,vertical=12.dp)){
            Text(label,color=fg,fontWeight=FontWeight.Medium)
        }
    }
    @Composable private fun Chip(label:String,onClick:()->Unit){
        Box(Modifier.background(card,RoundedCornerShape(50)).border(1.dp,line,RoundedCornerShape(50)).clickable(onClick=onClick).padding(horizontal=14.dp,vertical=10.dp)){
            Text(label,color=Color.White,fontSize=13.sp)
        }
    }
    @Composable private fun Panel(content:@Composable ColumnScope.()->Unit){
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(20.dp),color=card,contentColor=Color.White){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
        }
    }
    @Composable private fun Glass(modifier:Modifier,onClick:()->Unit,content:@Composable ()->Unit){
        Box(modifier.background(card,RoundedCornerShape(24.dp)).border(1.dp,line,RoundedCornerShape(24.dp)).clickable(onClick=onClick).padding(18.dp)){content()}
    }
    @Composable private fun Welcome(){
        Box(Modifier.fillMaxSize().drawBehind{
            val c1=Offset(size.width*1.0f,size.height*.18f)
            drawCircle(Brush.radialGradient(listOf(Color(0xff2c2c2c),Color(0xff0b0b0b)),center=c1,radius=size.width*.95f),radius=size.width*.95f,center=c1)
            val c2=Offset(size.width*.1f,size.height*.95f)
            drawCircle(Brush.radialGradient(listOf(Color(0xff232323),Color(0xff0b0b0b)),center=c2,radius=size.width*.8f),radius=size.width*.8f,center=c2)
        }.safeDrawingPadding()){
            Column(Modifier.align(Alignment.Center),horizontalAlignment=Alignment.CenterHorizontally){
                Text("✦",fontSize=64.sp,color=Color.White)
                Text("Ybot",fontSize=48.sp,fontWeight=FontWeight.Bold,color=Color.White)
                Spacer(Modifier.height(12.dp))
                Text(tr("Твой ИИ-помощник\nна каждый день","Your AI assistant\nfor everyday life"),color=Color.Gray,fontSize=17.sp,textAlign=TextAlign.Center)
            }
            Column(Modifier.align(Alignment.BottomCenter).padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(20.dp)){
                Box(Modifier.fillMaxWidth().background(Color(0xffeeeeee),RoundedCornerShape(50)).clickable{started=true}.padding(vertical=18.dp),contentAlignment=Alignment.Center){
                    Text(tr("Начать →","Get started →"),color=Color.Black,fontWeight=FontWeight.Medium,fontSize=17.sp)
                }
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                    listOf(true,false,false).forEach{on->Box(Modifier.size(7.dp).background(if(on)Color.White else Color(0xff444444),CircleShape))}
                }
            }
        }
    }
    @Composable private fun Home(){
        val h=java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val greet=when{
            h<5->tr("Доброй ночи","Good night")
            h<12->tr("Доброе утро","Good morning")
            h<18->tr("Добрый день","Good afternoon")
            else->tr("Добрый вечер","Good evening")
        }
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
            Text("✦  Ybot",Modifier.weight(1f),fontSize=20.sp,fontWeight=FontWeight.Medium,color=Color.White)
            Round("◉"){page=2}
        }
        Spacer(Modifier.height(8.dp))
        Text(greet+" 👋",fontSize=32.sp,fontWeight=FontWeight.Bold,color=Color.White)
        Glass(Modifier.fillMaxWidth(),{page=1}){
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(16.dp)){
                Orb(84.dp)
                Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)){
                    Text("Ybot",fontSize=22.sp,fontWeight=FontWeight.Bold,color=Color.White)
                    Text(tr("Твой личный ИИ-помощник","Your personal AI assistant"),color=Color.Gray)
                }
                Text("›",fontSize=26.sp,color=Color.Gray)
            }
        }
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(12.dp)){
            Glass(Modifier.weight(1f),{page=1}){
                Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
                    Text("💬",fontSize=26.sp)
                    Spacer(Modifier.height(10.dp))
                    Text(tr("Чат","Chat"),fontSize=18.sp,fontWeight=FontWeight.Bold,color=Color.White)
                    Text(tr("Спроси что угодно","Ask anything"),color=Color.Gray,fontSize=14.sp)
                }
            }
            Glass(Modifier.weight(1f),{page=3}){
                Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
                    Text("📱",fontSize=26.sp)
                    Spacer(Modifier.height(10.dp))
                    Text(tr("Управление телефоном","Phone Control"),fontSize=18.sp,fontWeight=FontWeight.Bold,color=Color.White)
                    Text(tr("Пусть Ybot работает с телефоном","Let Ybot use your phone"),color=Color.Gray,fontSize=14.sp)
                }
            }
        }
        Glass(Modifier.fillMaxWidth(),{page=3}){
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(16.dp)){
                Text("✦",fontSize=28.sp,color=Color.White)
                Text(tr("Умнее помощник\nу тебя в кармане","A smarter assistant\nin your pocket"),Modifier.weight(1f),color=Color.White)
                Text("›",fontSize=26.sp,color=Color.Gray)
            }
        }
    }
    @Composable private fun BottomNav(){
        Row(Modifier.fillMaxWidth().background(card,RoundedCornerShape(28.dp)).border(1.dp,line,RoundedCornerShape(28.dp)).padding(6.dp),
            horizontalArrangement=Arrangement.spacedBy(6.dp)){
            listOf(Triple("🏠",tr("Главная","Home"),0),Triple("💬",tr("Чат","Chat"),1),Triple("⚙️",tr("Настройки","Settings"),2)).forEach{(ic,l,p)->
                Column(Modifier.weight(1f).background(if(page==p)Color(0xff262626) else Color.Transparent,RoundedCornerShape(22.dp))
                    .clickable{page=p;sub=0;error=""}.padding(vertical=8.dp),horizontalAlignment=Alignment.CenterHorizontally){
                    Text(ic,fontSize=20.sp)
                    Text(l,fontSize=12.sp,color=if(page==p)Color.White else Color.Gray)
                }
            }
        }
    }
    @Composable private fun Bot(text:String){
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp),verticalAlignment=Alignment.Top){
            Orb(32.dp)
            Text(text,Modifier.background(card,RoundedCornerShape(20.dp)).padding(horizontal=16.dp,vertical=12.dp),color=Color.White)
        }
    }
    @Composable private fun ColumnScope.ChatPage(phase:Phase,msgs:List<String>){
        var text by remember{mutableStateOf("")}
        val scroll=rememberScrollState()
        val tips=listOf(
            tr("Открой Spotify и включи музыку","Open Spotify and play music"),
            tr("Найди на YouTube lo-fi и включи первое видео","Search YouTube for lo-fi and play the first video"),
            tr("Что сейчас на экране?","What is on my screen?"))
        LaunchedEffect(msgs.size){scroll.animateScrollTo(scroll.maxValue)}
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            Round("‹"){page=0}
            Orb(40.dp)
            Column(Modifier.weight(1f)){
                Text("Ybot",fontWeight=FontWeight.Bold,fontSize=17.sp,color=Color.White)
                Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(6.dp)){
                    Box(Modifier.size(8.dp).background(if(phase==Phase.IDLE)Color(0xff30d158) else blue,CircleShape))
                    Text(if(phase==Phase.IDLE)tr("В сети","Online") else phase.name,fontSize=13.sp,color=Color.Gray)
                }
            }
            Round("⋯"){Hub.messages.value=listOf<String>()}
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(scroll),verticalArrangement=Arrangement.spacedBy(12.dp)){
            Bot(tr("Привет! Чем могу помочь?","Hey! How can I help you today?"))
            msgs.takeLast(30).forEach{m->
                if(m.startsWith("› "))Box(Modifier.fillMaxWidth(),contentAlignment=Alignment.CenterEnd){
                    Text(m.removePrefix("› "),Modifier.background(Color(0xff262626),RoundedCornerShape(20.dp)).padding(horizontal=16.dp,vertical=12.dp),color=Color.White)
                }else Bot(m)
            }
        }
        Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
            Row(Modifier.fillMaxWidth().background(card,RoundedCornerShape(30.dp)).border(1.dp,line,RoundedCornerShape(30.dp)).padding(8.dp),
                verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
                Round("+"){text=tips.random()}
                BasicTextField(text,{text=it},Modifier.weight(1f),textStyle=TextStyle(color=Color.White,fontSize=17.sp),
                    cursorBrush=SolidColor(Color.White),maxLines=4,decorationBox={inner->
                        Box{
                            if(text.isEmpty())Text(tr("Сообщение Ybot…","Message Ybot…"),color=Color.Gray,fontSize=17.sp)
                            inner()
                        }
                    })
                val canSend=text.isNotBlank() && (phase==Phase.IDLE || Policy.stop(text))
                Box(Modifier.size(44.dp).background(Color.White,CircleShape).clickable{
                    if(canSend){sendText(text.trim());text=""} else if(phase!=Phase.IDLE)cancelCommand()
                },contentAlignment=Alignment.Center){
                    Text(if(!canSend && phase!=Phase.IDLE)"■" else "↑",color=Color.Black,fontSize=20.sp,fontWeight=FontWeight.Bold)
                }
            }
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                Chip("🎙 "+tr("Голос","Voice")){if(phase==Phase.IDLE)service("VOICE") else cancelCommand()}
                Chip("📱 "+tr("Управление","Control")){page=3}
            }
        }
    }
    @Composable private fun ColumnScope.PhoneControl(){
        val running by Hub.running.collectAsState()
        val connected by Screen.current.collectAsState()
        val t=tick
        val ready=mic() && Settings.canDrawOverlays(this@MainActivity) && connected!=null
        val tips=listOf(
            Pair("📱",tr("Открой YouTube","Open YouTube")),
            Pair("➤",tr("Отправь сообщение Лине","Send a message to Lina")),
            Pair("🔍",tr("Найди билеты на рейсы","Search for flights")))
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
            Round("‹"){page=0}
            Row(Modifier.weight(1f),horizontalArrangement=Arrangement.Center,verticalAlignment=Alignment.CenterVertically){
                Text(tr("Управление телефоном","Phone Control"),fontWeight=FontWeight.Medium,color=Color.White)
                Spacer(Modifier.width(8.dp))
                Text("Beta",Modifier.background(card,RoundedCornerShape(50)).padding(horizontal=10.dp,vertical=4.dp),color=Color.Gray,fontSize=12.sp)
            }
            Round("⚙"){page=2;sub=1}
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),horizontalAlignment=Alignment.CenterHorizontally){
            Spacer(Modifier.height(24.dp))
            Box(Modifier.size(170.dp).background(Color(0xff141414),CircleShape),contentAlignment=Alignment.Center){
                Box(Modifier.size(128.dp).background(Color(0xff0c0c0c),CircleShape).border(1.dp,Color(0xff333333),CircleShape),contentAlignment=Alignment.Center){
                    Text("✦",fontSize=48.sp,color=if(running)Color.White else Color.Gray)
                }
            }
            Spacer(Modifier.height(20.dp))
            Text(if(running)tr("Ybot теперь управляет\nвашим телефоном","Ybot now\ncontrols your phone") else tr("Управление выключено","Control is off"),
                fontSize=22.sp,fontWeight=FontWeight.Medium,color=Color.White,textAlign=TextAlign.Center)
            Spacer(Modifier.height(16.dp))
            if(!ready){
                Text(tr("Чтобы управление работало, включите микрофон, «поверх приложений» и Accessibility:","To make control work, enable microphone, overlay and Accessibility:"),
                    color=Color.Gray,fontSize=14.sp,textAlign=TextAlign.Center)
                Spacer(Modifier.height(10.dp))
                Column(Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(8.dp)){PermList()}
            }else{
                Text(tr("Попробуйте сказать:","Try saying something like:"),color=Color.Gray,fontSize=14.sp)
                Spacer(Modifier.height(10.dp))
                Column(horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(8.dp)){
                    tips.forEach{t2->Chip(t2.first+"  "+t2.second){sendText(t2.second);page=1}}
                }
            }
            Spacer(Modifier.height(16.dp))
        }
        val on=running || ready
        Box(Modifier.fillMaxWidth().background(if(on)Color(0xffeeeeee) else Color(0xff3a3a3a),RoundedCornerShape(50)).clickable{
            if(running)stopService(Intent(this@MainActivity,CelesteService::class.java))
            else if(ready)service("ON")
            else error=tr("Сначала включите разрешения выше","Enable the permissions above first")
        }.padding(vertical=18.dp),contentAlignment=Alignment.Center){
            Text(if(running)tr("Выключить управление","Turn Off Control") else tr("Включить управление","Turn On Control"),
                color=if(on)Color.Black else Color.Gray,fontWeight=FontWeight.Medium,fontSize=17.sp)
        }
    }
    @Composable private fun SettingsList(){
        Text(tr("Настройки","Settings"),fontSize=28.sp,fontWeight=FontWeight.Bold,color=Color.White)
        listOf(Pair(tr("Разрешения","Permissions"),1),Pair(tr("Защита","Security"),2),Pair(tr("История","History"),3),Pair(tr("Параметры","Preferences"),4)).forEach{(l,s)->
            Glass(Modifier.fillMaxWidth(),{sub=s}){
                Row(verticalAlignment=Alignment.CenterVertically){
                    Text(l,Modifier.weight(1f),fontSize=17.sp,color=Color.White)
                    Text("›",fontSize=26.sp,color=Color.Gray)
                }
            }
        }
    }
    @Composable private fun SubPage(prefs:JSONObject){
        val title=when(sub){1->tr("Разрешения","Permissions");2->tr("Защита","Security");3->tr("История","History");else->tr("Параметры","Preferences")}
        Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            Round("‹"){sub=0}
            Text(title,fontSize=22.sp,fontWeight=FontWeight.Bold,color=Color.White)
        }
        when(sub){
            1->Permissions()
            2->Security()
            3->Feed()
            else->Preferences(prefs)
        }
    }
    @Composable private fun Login(){
        var email by remember{mutableStateOf("")}
        var pass by remember{mutableStateOf("")}
        var pending by remember{mutableStateOf(false)}
        val scope=rememberCoroutineScope()
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
            Box(Modifier.align(Alignment.CenterHorizontally).padding(vertical=16.dp)){Orb(130.dp)}
            Text("Вход в Ybot / Sign in",fontSize=23.sp)
            OutlinedTextField(email,{email=it},Modifier.fillMaxWidth(),label={Text("Email")},singleLine=true)
            OutlinedTextField(pass,{pass=it},Modifier.fillMaxWidth(),label={Text("Пароль / Password")},singleLine=true,visualTransformation=PasswordVisualTransformation())
            listOf(false,true).forEach{signup->
                Box(Modifier.fillMaxWidth().background(if(signup)card else Color(0xffeeeeee),RoundedCornerShape(50)).clickable(enabled=!pending && email.isNotBlank() && pass.isNotBlank()){scope.launch{
                    pending=true;error=""
                    runCatching{Cloud.login(email,pass,signup)}.onFailure{error=it.message.orEmpty()}
                    pending=false
                }}.padding(vertical=16.dp),contentAlignment=Alignment.Center){
                    Text(if(signup)"Регистрация / Sign up" else "Войти / Sign in",color=if(signup)Color.White else Color.Black,fontWeight=FontWeight.Medium)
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
        Chip(tr("Обновить","Refresh")){reload++}
        if(list.isEmpty())Text(tr("Пока нет записей","Nothing yet"),color=Color.Gray)
        list.forEach{r->Panel{
            Text(r.optString("title",r.optString("command")),color=blue,fontWeight=FontWeight.Bold)
            Text(r.optString("markdown",r.optString("result")))
            Text(r.optString("status")+"  "+r.optString("created_at").take(16).replace("T"," ")+" UTC",fontSize=12.sp,color=Color.Gray)
            r.optJSONArray("steps")?.let{steps->Text((0 until steps.length()).joinToString(" › "){steps.getJSONObject(it).optString("tool")},fontSize=12.sp,color=Color.Gray)}
        }}
    }
    @Composable private fun Permissions(){
        Text(tr("Команды, текст экрана и скриншоты отправляются в Grok. Включайте доступ только если согласны. После обновления заново включите службу Accessibility, чтобы появились скриншоты и нажатия.","Commands, screen text and screenshots go to Grok. Re-enable the Accessibility service after updating to get screenshots and taps."),color=Color.Gray)
        PermList()
    }
    @Composable private fun PermList(){
        val connected by Screen.current.collectAsState()
        val uri=("package:"+packageName).toUri()
        fun go(i:Intent){runCatching{startActivity(i)}.onFailure{error="Settings unavailable"}}
        key(tick){
            Permission(tr("Микрофон","Microphone"),mic()){request.launch(Manifest.permission.RECORD_AUDIO)}
            Permission(tr("Поверх приложений","Overlay"),Settings.canDrawOverlays(this)){go(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,uri))}
            Permission("Accessibility",connected!=null){go(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))}
            Permission(tr("Уведомления (желательно)","Notifications (recommended)"),getSystemService(NotificationManager::class.java).areNotificationsEnabled()){
                if(Build.VERSION.SDK_INT>=33 && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
                    go(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,packageName))
                else if(Build.VERSION.SDK_INT>=33)request.launch(Manifest.permission.POST_NOTIFICATIONS)
                else go(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,uri))
            }
            Permission(tr("Без экономии батареи (желательно)","Unrestricted battery (recommended)"),getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)){
                go(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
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
        Text(tr("Отправка сообщений всегда требует «да». Остальные действия выполняются сразу.","Sending a message always needs a yes. Other actions run immediately."),color=Color.Gray)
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
