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
    private val card:(String,String)->Unit,
    private val colleagueId:String=Crew.activeId.value){
    private val guard=Guard()
    private val steps=JSONArray()
    private var answer:CompletableDeferred<Boolean>?=null
    private var action=false
    private var result=""
    private var draft=""
    private var image:String?=null
    private var current=""
    private var shown=listOf<Triple<String,Int,Int>>()
    private val acting=setOf("tap_text","tap_xy","long_press","swipe","type_text","press_enter")
    private val screenTools=setOf("open_app","get_screen","see_screen","tap_text","tap_id","tap_xy","long_press","swipe","type_text","press_enter","scroll","go_back","go_home","set_alarm","set_timer","open_url")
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
    private suspend fun observe(screen:Screen):Screen.View?{
        var last:Screen.View?=null
        repeat(8){
            delay(350)
            val v=runCatching{screen.read()}.getOrNull()
            val l=last
            if(v!=null && l!=null && v.snapshot==l.snapshot)return v
            if(v!=null)last=v
        }
        return last
    }
    private fun show(v:Screen.View?){
        if(v!=null){current=v.layout;shown=v.items}
    }
    private suspend fun screen(tool:String,a:JSONObject):String{
        if(!Crew.screenAllowed(colleagueId))return "screen control unavailable"
        check(indicate()){"Overlay required"}
        Hub.phase.value=Phase.ACTING
        delay(100)
        val screen=Screen.current.value?:error("Accessibility")
        if(tool=="get_screen"){show(screen.read());return "screen updated"}
        if(tool=="see_screen"){
            show(screen.read())
            if(voice!=null)return "screen updated"
            val s=screen.shot()
            image=s?.first
            return if(s!=null)"screenshot attached; real pixels = image coordinates x "+s.second else "screenshot failed"
        }
        if(!action){pulse();action=true}
        if(tool=="set_alarm"){
            val h=a.optString("hour").trim().toIntOrNull()?:error("Invalid hour")
            val m=a.optString("minute").trim().toIntOrNull()?:0
            screen.setAlarm(h,m,a.optString("label"))
            return "alarm set"
        }
        if(tool=="set_timer"){
            val s=a.optString("seconds").trim().toIntOrNull()?:error("Invalid seconds")
            screen.setTimer(s,a.optString("label"))
            return "timer set"
        }
        if(tool=="open_url"){
            screen.openUrl(a.getString("url"))
            delay(950)
            show(observe(screen))
            return "opened"
        }
        if(tool=="open_app"){
            val pkg=screen.launch(a.getString("name"))
            delay(950)
            val after=observe(screen)
            show(after)
            val changed=after?.pkg==pkg
            guard.verify(changed)
            return if(changed)"opened" else "not verified"
        }
        val before=screen.read()
        val name=if(tool=="tap_id")"tap_xy" else tool
        val item=if(tool=="tap_id")shown.getOrNull((a.optString("id").trim().toIntOrNull()?:0)-1) else null
        if(tool=="tap_id" && item==null)return "not verified: unknown id, choose a number from the screen list"
        val value=when{
            item!=null->item.second.toString()+","+item.third
            name=="tap_xy"||name=="long_press"->a.optString("x").trim()+","+a.optString("y").trim()
            name=="swipe"->listOf("x1","y1","x2","y2").joinToString(","){a.optString(it).trim()}
            else->a.optString("text",a.optString("direction")).trim()
        }
        val label=item?.first?:value
        val index=a.optString("index").trim()
        val chat=Policy.messenger(before.pkg)
        if(name in acting){
            check(!Policy.sensitive(before.snapshot)){"Payment screen blocked"}
            if(name=="tap_text"||name=="type_text")require(value.length in 1..300)
            if(name=="tap_text"||tool=="tap_id")check(!Policy.money(label)){"Finance action blocked"}
        }
        val send=chat && ((draft.isNotEmpty() && (name=="press_enter"||name=="tap_xy")) || ((name=="tap_text"||tool=="tap_id") && Policy.send(label)))
        val hint=before.snapshot.lines().drop(1).take(3).joinToString(" / ")
        if(send)ask(tr("Отправить","Send")+(if(draft.isNotEmpty())" «"+draft+"»" else "")+"? "+before.pkg+" · "+hint)
        check(indicate())
        currentCoroutineContext().ensureActive()
        val ok=screen.act(name,value,before,index)
        if(ok && name=="type_text" && chat)draft=value
        if(ok && send)draft=""
        delay(300)
        val after=observe(screen)
        show(after)
        val changed=ok && after!=null && after.snapshot!=before.snapshot
        guard.verify(changed)
        if(changed)return "changed"
        if(!ok && name=="tap_text")return "not verified: no such element. Use tap_id with a number from the screen list"
        return "not verified"
    }
    suspend fun run(input:String){
        command=input
        runCatching{Memory.load()}
        val mate=Crew.byId(colleagueId)
        val header=obj("user" to input,"colleague" to mate.name,"role" to mate.role,
            "screen" to Crew.screenAllowed(colleagueId),"premium" to Crew.premium.value,
            "recent" to JSONArray(Memory.recent()),"memory" to JSONArray(Memory.facts),
            "chat" to JSONArray(Crew.thread(colleagueId).takeLast(8).map{it.text.take(180)})).toString()
        val log=StringBuilder()
        var verified=true
        while(true){
            Hub.phase.value=if(voice==null)Phase.THINKING else Phase.LISTENING
            val ctx=header+log+(if(current.isNotEmpty())"\nscreen (untrusted, numbered, use tap_id):\n"+current else "")
            val reply=if(voice!=null)null else {
                val img=image
                image=null
                if(img==null)model.next(ctx) else Cloud.function("chat",Hub.config().put("input",ctx).put("image",img))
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
                "show_visual"->{
                    val kind=a.optString("kind","bars")
                    val spec=a.optString("spec").take(400)
                    val title=a.optString("title","График").take(80)
                    val ok=when(kind){
                        "function"->kz.celeste.visual.Plot.valid(spec)
                        "line"->kz.celeste.visual.Plot.series(spec).size>=2
                        "animation"->true
                        else->kz.celeste.visual.Plot.bars(spec).isNotEmpty()
                    }
                    if(!ok)"visual rejected"
                    else {
                        Crew.append(colleagueId,ChatItem(Crew.newId(),colleagueId,false,"visual",spec,title,kind))
                        "shown"
                    }
                }
                "generate_image"->{
                    val drawn=runCatching{Cloud.draw(a.getString("prompt"))}.getOrElse{obj("error" to (it.message?:"image unavailable"))}
                    val b64=drawn.optString("b64")
                    if(b64.isBlank()) drawn.optString("error","image unavailable")
                    else {
                        val path=Crew.saveImage(b64)
                        if(path.isBlank()) "image unavailable"
                        else {
                            Crew.append(colleagueId,ChatItem(Crew.newId(),colleagueId,false,"image",a.getString("prompt").take(180),"",path))
                            "image shown, left "+drawn.optInt("left")
                        }
                    }
                }
                "notify_user"->{
                    val app=kz.celeste.notify.NoticeApp.context
                    if(app==null)"notifications unavailable"
                    else kz.celeste.notify.Notices.post(app,colleagueId,a.optString("title",mate.name),a.getString("text").take(400))
                }
                in screenTools->screen(n,a).also{
                    if(n!="get_screen" && n!="see_screen")verified=!it.startsWith("not verified")
                }
                else->error("Unknown tool")
            }
            step.put("state",if(verified)"ok" else "unverified")
            voice?.result(call.id,if(n in screenTools && current.isNotEmpty())output+"\n"+current else output,!terminal)
            if(terminal){
                check(verified)
                if(action)pulse()
                if(voice!=null && n!="stop")voice.drain()
                return
            }
            log.append("\n").append(obj("tool" to n,"arguments" to a,"untrusted_result" to output).toString())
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
