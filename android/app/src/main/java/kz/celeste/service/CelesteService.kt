package kz.celeste.service

import android.app.*
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.*
import android.provider.Settings
import androidx.lifecycle.*
import androidx.savedstate.*
import kz.celeste.agent.Agent
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.tools.Policy
import kz.celeste.ui.*
import kz.celeste.voice.*
import kotlinx.coroutines.*

class CelesteService:LifecycleService(),SavedStateRegistryOwner {
    companion object {var instance:CelesteService?=null; private set}
    private val registry=SavedStateRegistryController.create(this)
    override val savedStateRegistry get()=registry.savedStateRegistry
    private val jobs=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private var wake:WakeWordEngine=TapOnly
    private var orb:Orb?=null
    private var job:Job?=null
    private var agent:Agent?=null
    private var backend:VoiceBackend?=null
    private var failed=false
    private val notifications get()=getSystemService(NotificationManager::class.java)
    private fun notice(text:String,channel:String):Notification.Builder{
        val open=PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this,channel).setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(open)
            .setContentTitle("Celeste").setContentText(text)
    }
    override fun onCreate(){
        registry.performAttach();registry.performRestore(null)
        super.onCreate()
        notifications.createNotificationChannel(NotificationChannel("agent","Celeste",NotificationManager.IMPORTANCE_LOW))
        notifications.createNotificationChannel(NotificationChannel("cards","Ybot",NotificationManager.IMPORTANCE_DEFAULT))
        val stop=PendingIntent.getService(this,1,Intent(this,javaClass).setAction("OFF"),PendingIntent.FLAG_IMMUTABLE)
        startForeground(7,notice(tr("Голосовой помощник","Voice assistant"),"agent").setOngoing(true)
            .addAction(Notification.Action.Builder(null,tr("Выключить","Turn off"),stop).build()).build(),
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        instance=this
        Hub.running.value=true
        orb=Orb(this,this,this){toggle()}
        idle()
    }
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        super.onStartCommand(intent,flags,startId)
        when(intent?.action){
            "OFF"->{abort();stopSelf()}
            "VOICE"->toggle()
            "TEXT"->start(intent.getStringExtra("input").orEmpty())
            "REFRESH"->if(job==null)idle()
        }
        return START_NOT_STICKY
    }
    private fun visible():Boolean{
        if(!Settings.canDrawOverlays(this))return false
        return runCatching{orb?.show();orb?.visible==true}.getOrDefault(false)
    }
    private fun idle(){
        wake.close();Hub.wake.value=false
        Hub.phase.value=Phase.IDLE
        if(Hub.prefs.value.optBoolean("overlay",true))visible() else orb?.hide()
        if(Settings.canDrawOverlays(this) && Cloud.logged.value){
            wake=Porcupine(this)
            runCatching{
                wake.start{jobs.launch{if(job==null)start("")}}
                Hub.wake.value=true
            }.onFailure{wake.close();wake=TapOnly}
        }
    }
    fun toggle(){if(job!=null)abort() else start("")}
    fun confirm(value:Boolean){agent?.confirm(value)}
    fun abort(){backend?.close();job?.cancel()}
    private fun pulse(){getSystemService(Vibrator::class.java).vibrate(VibrationEffect.createOneShot(45,90))}
    private fun start(input:String){
        if(Policy.stop(input)){abort();return}
        if(job!=null || !Cloud.logged.value)return
        val voice=input.isBlank()
        if(voice && !visible()){Hub.message(tr("Разрешите оверлей","Allow overlay"));return}
        wake.close();Hub.wake.value=false;failed=false
        val child=SupervisorJob(jobs.coroutineContext.job)
        val session=CoroutineScope(child+Dispatchers.Main.immediate+CoroutineExceptionHandler{_,_->failed=true;abort()})
        val v=if(voice)Realtime(session,{s->if(Policy.stop(s))abort() else agent?.transcript(s)},{error->
            session.launch{failed=error;abort()}
        }) else null
        backend=v
        val a=Agent(Cloud,v,::visible,::pulse){title,body->
            runCatching{notifications.notify(42,notice(body,"cards").setContentTitle(title)
                .setStyle(Notification.BigTextStyle().bigText(body)).setAutoCancel(true).build())}
        }
        agent=a
        job=jobs.launch(start=CoroutineStart.LAZY){
            var status="ok"
            try{
                Hub.phase.value=Phase.THINKING
                withTimeout(90000){
                    v?.open()
                    a.run(input)
                }
            }catch(e:Throwable){
                status=if(e is CancellationException && e !is TimeoutCancellationException && !failed)"stopped" else "error"
                if(status=="error"){
                    Hub.phase.value=Phase.ERROR
                    val msg=tr("Не удалось выполнить команду","Could not complete the command")
                    if(voice && !failed)v?.say(msg) else Hub.message(msg+" · "+(e.message?.takeIf{it.startsWith("HTTP")}?:e.javaClass.simpleName))
                    delay(if(voice)2500 else 650)
                }
            }finally{
                v?.close();child.cancel();backend=null;agent=null;job=null
                Hub.question.value=""
                if(instance===this@CelesteService)idle()
                jobs.launch{a.persist(status)}
            }
        }.also{ }
        job?.start()
    }
    override fun onDestroy(){
        instance=null;abort();wake.close();orb?.hide();jobs.cancel()
        Hub.running.value=false;Hub.wake.value=false;Hub.phase.value=Phase.IDLE
        super.onDestroy()
    }
}
