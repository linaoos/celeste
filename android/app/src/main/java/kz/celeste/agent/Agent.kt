package kz.celeste.agent

import android.util.Log
import kz.celeste.data.*
import kz.celeste.data.Hub.tr
import kz.celeste.accessibility.Screen
import kz.celeste.tools.*
import kz.celeste.voice.*
import kotlinx.coroutines.*
import org.json.*

class Agent(private val model:TextBackend,private val voice:VoiceBackend?,
    private val indicate:()->Boolean,private val pulse:()->Unit,
    private val card:(String,String)->Unit){
    private val guard=Guard()
    private val steps=JSONArray()
    private var answer:CompletableDeferred<Boolean>?=null
    private var action=false
    private var result=""
    private var draft=""
    private var image:String?=null
    private val acting=setOf("tap_text","tap_xy","type_text","press_enter")
    var command=""
    fun confirm(yes:Boolean){answer?.complete(yes)}
    fun transcript(s:String){
        val t=s.lowercase().trim().trimEnd('.','!', '?')
        if(answer!=null){
            if(t in setOf("да","yes","нет","no"))confirm(t=="да"||t=="yes")
        }else if(command.isEmpty())command=s.take(1000)
    }
    private suspend fun ask(q:String){
        val a=CompletableDeferred<Boolean>()
        answer=a
        Hub.phase.value=Phase.CONFIRM
        Hub.question.value=q
        try{
            voice?.say(q)
            if(!withTimeout(20000){a.await()})throw CancellationException("Rejected")
        }finally{answer=null;Hub.question.value=""}
        Hub.phase.value=Phase.ACTING
    }
    private fun speak(s:String){
        result=s
        if(voice==null)Hub.message(s) else voice.say(s)
    }
    private suspend fun publish(title:String,body:String){
        Cloud.save("cards",obj("title" to title,"markdown" to body))
        card(title,body)
        if(voice==null)Hub.message(body)
        speak(tr("Отправила в Ybot","Sent to Ybot"))
    }
    private suspend fun screen(name:String,a:JSONObject):String{
        check(indicate()){"Overlay required"}
        Hub.phase.value=Phase.ACTING
        delay(100)
        val screen=Screen.current.value?:error("Accessibility")
        if(name=="get_screen")return screen.read().layout
        if(name=="see_screen"){
            if(voice!=null)return screen.read().layout
            val s=screen.shot()
            image=s?.first
            return if(s!=null)"screenshot attached; real pixels = image coordinates x "+s.second else "screenshot failed"
        }
        if(!action){pulse();action=true}
        if(name=="open_app"){
            val pkg=screen.launch(a.getString("name"))
            delay(950)
            val changed=runCatching{screen.read().pkg==pkg}.getOrDefault(false)
            guard.verify(changed)
            return if(changed)"opened" else "not verified"
        }
        val before=screen.read()
        val value=if(name=="tap_xy")a.optString("x").trim()+","+a.optString("y").trim()
            else a.optString("text",a.optString("direction")).trim()
        val index=a.optString("index").trim()
        val chat=Policy.messenger(before.pkg)
        if(name in acting){
            check(!Policy.sensitive(before.snapshot)){"Payment screen blocked"}
            if(name=="tap_text"||name=="type_text")require(value.length in 1..300)
            if(name=="tap_text")check(!Policy.money(value)){"Finance action blocked"}
        }
        val send=chat && ((draft.isNotEmpty() && (name=="press_enter"||name=="tap_xy")) || (name=="tap_text" && Policy.send(value)))
        val safe=Policy.skip(before.pkg,value) && name=="tap_text"
        val hint=before.snapshot.lines().drop(1).take(3).joinToString(" / ")
        if(send){
            ask(tr("Отправить","Send")+(if(draft.isNotEmpty())" «"+draft+"»" else "")+"? "+before.pkg+" · "+hint)
        }else if(name=="type_text" && chat){
        }else if(name=="tap_text"||name=="tap_xy"||name=="type_text"){
            if(!safe)ask(before.pkg+" · "+(if(name=="type_text")tr("Ввести","Type") else tr("Нажать","Tap"))+" «"+value+"»?")
        }else if(Hub.prefs.value.optString("confirmations")=="always")ask(before.pkg+" · "+name+" "+value+"?")
        check(indicate())
        currentCoroutineContext().ensureActive()
        val ok=screen.act(name,value,before,index)
        delay(650)
        if(ok && name=="type_text" && chat)draft=value
        if(ok && send)draft=""
        val changed=ok && runCatching{screen.read().snapshot!=before.snapshot}.getOrDefault(false)
        guard.verify(changed)
        return if(changed)"changed" else "not verified"
    }
    suspend fun run(input:String){
        command=input
        runCatching{Memory.load()}
        var context=obj("user" to input,"recent" to JSONArray(Memory.recent()),"memory" to JSONArray(Memory.facts)).toString()
        var verified=true
        while(true){
            Hub.phase.value=if(voice==null)Phase.THINKING else Phase.LISTENING
            val reply=if(voice!=null)null else {
                val img=image
                image=null
                if(img==null)model.next(context) else Cloud.function("chat",Hub.config().put("input",context).put("image",img))
            }
            val call=voice?.calls?.receive()?:reply!!.let{CallSpec("",it.getString("name"),it.getJSONObject("args"))}
            currentCoroutineContext().ensureActive()
            guard.step()
            val n=if(action && verified && call.name=="speak")"stop" else call.name
            val a=call.args
            val step=obj("tool" to n,"time" to System.currentTimeMillis())
            steps.put(step)
            Log.i("Celeste","Step "+steps.length()+": "+n)
            Hub.phase.value=Phase.THINKING
            var terminal=false
            val output=when(n){
                "stop"->{terminal=true;"done"}
                "speak"->{
                    val s=a.getString("text")
                    if(s.split(Regex("\\s+")).size>Hub.prefs.value.optInt("word_limit",25))publish("Celeste",s)
                    else speak(s)
                    terminal=true;"spoken"
                }
                "show_card"->{publish(a.getString("title"),a.getString("markdown"));terminal=true;"saved"}
                "web_search"->Cloud.function("chat",Hub.config().put("search",a.getString("query"))).getJSONObject("args").getString("text").take(6000)
                "ask_user"->{ask(a.getString("question").take(500));"confirmed"}
                "remember"->{Memory.remember(a.getString("text"));"saved"}
                "open_app","get_screen","see_screen","tap_text","tap_xy","type_text","press_enter","scroll","go_back"->screen(n,a).also{
                    if(n!="get_screen" && n!="see_screen")verified=it!="not verified"
                }
                else->error("Unknown tool")
            }
            step.put("state",if(verified)"ok" else "unverified")
            voice?.result(call.id,output,!terminal)
            if(terminal){
                check(verified)
                if(action)pulse()
                if(voice!=null && n!="stop")voice.drain()
                return
            }
            context+="\n"+obj("tool" to n,"arguments" to a,"untrusted_result" to output)
        }
    }
    suspend fun persist(status:String){
        if(command.isBlank() && steps.length()==0 && status!="error")return
        val row=obj("command" to command.ifBlank{"Voice"},"status" to status,"steps" to steps,
            "result" to result.ifBlank{status})
        Memory.note(command.ifBlank{"Voice"},result.ifBlank{status})
        runCatching{Cloud.save("task_history",row)}.onFailure{Log.w("Celeste","History unavailable")}
    }
}
