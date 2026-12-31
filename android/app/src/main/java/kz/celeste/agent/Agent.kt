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
        if(name=="get_screen")return screen.read().snapshot
        if(!action){pulse();action=true}
        if(name=="open_app"){
            val pkg=screen.launch(a.getString("name"))
            delay(950)
            val changed=runCatching{screen.read().pkg==pkg}.getOrDefault(false)
            guard.verify(changed)
            return if(changed)"opened" else "not verified"
        }
        val before=screen.read()
        val value=a.optString("text",a.optString("direction")).trim()
        val safe=Policy.skip(before.pkg,value) && name=="tap_text"
        if(name=="tap_text"||name=="type_text"){
            require(value.length in 1..300)
            // No verified recipient identity in the accessibility tree. Fail closed.
            check(before.pkg!=Policy.CHAT){"Telegram read only"}
            check(!Regex("(?i)pay|оплат|купить|buy|перевести|send|отправ").containsMatchIn(value))
            if(!safe)ask(before.pkg+" · "+(if(name=="tap_text")tr("Нажать","Tap") else tr("Ввести","Type"))+" «"+value+"»?")
        }else if(Hub.prefs.value.optString("confirmations")=="always")ask(before.pkg+" · "+name+" "+value+"?")
        check(indicate())
        currentCoroutineContext().ensureActive()
        val ok=screen.act(name,value,before)
        delay(650)
        val changed=ok && runCatching{screen.read().snapshot!=before.snapshot}.getOrDefault(false)
        guard.verify(changed)
        return if(changed)"changed" else "not verified"
    }
    suspend fun run(input:String){
        command=input
        var context=obj("user" to input).toString()
        var verified=true
        while(true){
            Hub.phase.value=if(voice==null)Phase.THINKING else Phase.LISTENING
            val call=voice?.calls?.receive()?:model.next(context).let{CallSpec("",it.getString("name"),it.getJSONObject("args"))}
            currentCoroutineContext().ensureActive()
            guard.step()
            val n=call.name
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
                "open_app","get_screen","tap_text","type_text","scroll","go_back"->screen(n,a).also{
                    if(n!="get_screen")verified=it!="not verified"
                }
                else->error("Unknown tool")
            }
            step.put("state",if(verified)"ok" else "unverified")
            voice?.result(call.id,output,!terminal)
            if(terminal){
                check(verified)
                if(action)pulse()
                if(voice!=null && n!="stop"){
                    Hub.phase.value=Phase.LISTENING
                    delay(1000)
                    while(Hub.phase.value==Phase.SPEAKING)delay(250)
                    delay(950)
                }
                return
            }
            context+="\n"+obj("tool" to n,"arguments" to a,"untrusted_result" to output)
        }
    }
    suspend fun persist(status:String){
        if(command.isBlank() && steps.length()==0 && status!="error")return
        val row=obj("command" to command.ifBlank{"Voice"},"status" to status,"steps" to steps,
            "result" to result.ifBlank{status})
        runCatching{Cloud.save("task_history",row)}.onFailure{Log.w("Celeste","History unavailable")}
    }
}
