package kz.celeste.voice

import android.annotation.SuppressLint
import android.content.Context
import android.media.*
import android.util.Base64
import ai.picovoice.porcupine.PorcupineManager
import kz.celeste.data.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import okhttp3.*
import org.json.*
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.math.abs

interface WakeWordEngine { fun start(wake:()->Unit); fun close() }
object TapOnly:WakeWordEngine { override fun start(wake:()->Unit){};override fun close(){} }
class Porcupine(private val context:Context):WakeWordEngine {
    private var manager:PorcupineManager?=null
    override fun start(wake:()->Unit) {
        val key=File(context.filesDir,"wake").readText().trim()
        manager=PorcupineManager.Builder().setAccessKey(key).setKeywordPath("celeste.ppn")
            .setSensitivity(Hub.prefs.value.optDouble("sensitivity",.5).toFloat()).build(context){wake()}
        manager!!.start()
    }
    override fun close(){runCatching{manager?.stop()};runCatching{manager?.delete()};manager=null}
}

data class CallSpec(val id:String,val name:String,val args:JSONObject)
interface VoiceBackend {
    val calls:Channel<CallSpec>
    suspend fun open()
    fun say(text:String)
    suspend fun drain()
    fun result(id:String,text:String,more:Boolean)
    fun close()
}

class Realtime(private val scope:CoroutineScope,private val transcript:(String)->Unit,
    private val end:(Boolean)->Unit):VoiceBackend,WebSocketListener(){
    override val calls=Channel<CallSpec>(10)
    private val audio=Channel<ByteArray>(150)
    private val ready=CompletableDeferred<Unit>()
    private lateinit var session:JSONObject
    @Volatile private var ws:WebSocket?=null
    @Volatile private var player:AudioTrack?=null
    @Volatile private var last=android.os.SystemClock.elapsedRealtime()
    @Volatile private var closed=false
    @Volatile private var audible=false
    private var pendingSpeech:String?=null
    private var busy=false
    private var responseHasTool=false
    private var spoken=CompletableDeferred<Unit>().apply{complete(Unit)}
    private val queued=java.util.concurrent.atomic.AtomicInteger()
    private val pendingIds=mutableSetOf<String>()
    private var continueTurn=false
    private val seen=mutableSetOf<String>()
    override suspend fun open(){
        val ticket=Cloud.function("voice",Hub.config())
        currentCoroutineContext().ensureActive()
        val format=obj("type" to "audio/pcm","rate" to 24000)
        session=obj("instructions" to ticket.optString("instructions",PROMPT),
            "voice" to "celeste","tools" to ticket.getJSONArray("tools"),
            "turn_detection" to obj("type" to "server_vad"),
            "audio" to obj("input" to obj("format" to format,"transcription" to
                obj("language_hint" to if(Hub.english)"en" else "ru")),"output" to obj("format" to format)))
        val req=Request.Builder().url("wss://api.grok.com/v1/realtime?model=grok-voice-latest")
            .header("Authorization","Bearer "+ticket.getString("value")).build()
        ws=Cloud.http.newBuilder().callTimeout(0,TimeUnit.SECONDS).build().newWebSocket(req,this)
        withTimeout(15000){ready.await()}
        Hub.phase.value=Phase.LISTENING
        scope.launch(Dispatchers.IO){capture()}
        scope.launch(Dispatchers.IO){play()}
        scope.launch {
            while(isActive){
                delay(1000)
                if(android.os.SystemClock.elapsedRealtime()-last>30000){end(false);break}
            }
        }
    }
    private fun touch(){last=android.os.SystemClock.elapsedRealtime()}
    private fun send(j:JSONObject){if(ws?.send(j.toString())!=true && !closed)end(true)}
    override fun onOpen(webSocket:WebSocket,response:Response){
        webSocket.send(obj("type" to "session.update","session" to session).toString())
    }
    override fun onFailure(webSocket:WebSocket,t:Throwable,response:Response?){if(!closed)end(true)}
    override fun onClosed(webSocket:WebSocket,code:Int,reason:String){if(!closed)end(false)}
    override fun onMessage(webSocket:WebSocket,text:String){
        scope.launch {
            if(closed)return@launch
            val j=JSONObject(text)
            when(j.optString("type")){
                "session.updated"->{touch();ready.complete(Unit)}
                "input_audio_buffer.speech_started"->{
                    touch();audible=false;pendingSpeech=null
                    if(busy)send(obj("type" to "response.cancel"))
                    while(audio.tryReceive().isSuccess) queued.decrementAndGet()
                    spoken.complete(Unit)
                    runCatching{player?.apply{pause();flush();play()}}
                    if(Hub.question.value.isBlank()) Hub.phase.value=Phase.LISTENING
                }
                "input_audio_buffer.speech_stopped"->{touch();if(Hub.question.value.isBlank())Hub.phase.value=Phase.THINKING}
                "conversation.item.input_audio_transcription.completed"->transcript(j.optString("transcript"))
                "response.created"->{busy=true;responseHasTool=false}
                "response.audio.delta","response.output_audio.delta"->if(audible){
                    touch()
                    if(audio.trySend(Base64.decode(j.getString("delta"),Base64.DEFAULT)).isSuccess)queued.incrementAndGet()
                }
                "response.function_call_arguments.done"->{
                    val id=j.getString("call_id")
                    if(seen.add(id)){
                        responseHasTool=true
                        pendingIds.add(id)
                        touch()
                        if(Hub.question.value.isBlank())calls.trySend(CallSpec(id,j.getString("name"),JSONObject(j.getString("arguments"))))
                        else result(id,"Waiting for explicit confirmation",false)
                    }
                }
                "response.done"->{
                    if(audible)spoken.complete(Unit)
                    else if(!responseHasTool && pendingSpeech==null && Hub.question.value.isEmpty() && pendingIds.isEmpty()){
                        // A provider may answer directly instead of calling speak.
                        val parts=j.optJSONObject("response")?.optJSONArray("output")
                        val chunk=parts?.optJSONObject(0)?.optJSONArray("content")?.optJSONObject(0)
                        val text=chunk?.optString("transcript",chunk.optString("text")).orEmpty()
                        if(text.isNotBlank())calls.trySend(CallSpec("","speak",obj("text" to text)))
                    }
                    busy=false;audible=false
                    pendingSpeech?.let{pendingSpeech=null;say(it)}
                    advance()
                }
                "error"->{
                    val msg=j.optJSONObject("error")?.optString("message").orEmpty()
                    if(!ready.isCompleted && session.optString("voice")=="celeste" && msg.contains("voice",true)){
                        session.put("voice","eve")
                        send(obj("type" to "session.update","session" to session))
                    } else if(!msg.contains("cancel",true))end(true)
                }
            }
        }
    }
    override fun say(text:String){
        if(spoken.isCompleted)spoken=CompletableDeferred()
        if(busy){pendingSpeech=text;return}
        audible=true
        send(obj("type" to "conversation.item.create","item" to obj("type" to "force_message",
            "role" to "assistant","interruptible" to true,"content" to JSONArray().put(obj("type" to "output_text","text" to text)))))
    }
    override suspend fun drain(){
        withTimeoutOrNull(25000){
            spoken.await()
            while(queued.get()>0)delay(40)
            delay(350)
        }
    }
    private fun advance(){
        if(continueTurn && !busy && !audible && pendingIds.isEmpty()){
            continueTurn=false
            send(obj("type" to "response.create"))
        }
    }
    override fun result(id:String,text:String,more:Boolean){
        if(id.isEmpty())return
        send(obj("type" to "conversation.item.create","item" to obj("type" to "function_call_output","call_id" to id,"output" to text)))
        pendingIds.remove(id)
        continueTurn=more
        advance()
    }
    private fun meter(bytes:ByteArray,n:Int){
        var peak=0
        for(i in 1 until n step 8)peak=maxOf(peak,abs(bytes[i].toInt()))
        Hub.amplitude.value=(peak/60f).coerceAtMost(1f)
    }
    @SuppressLint("MissingPermission")
    private suspend fun capture(){
        val ch=AudioFormat.CHANNEL_IN_MONO
        val pcm=AudioFormat.ENCODING_PCM_16BIT
        val mic=AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,24000,ch,pcm,
            maxOf(9600,AudioRecord.getMinBufferSize(24000,ch,pcm)))
        try{
            mic.startRecording()
            val b=ByteArray(1920)
            while(currentCoroutineContext().isActive && !closed){
                val n=mic.read(b,0,b.size)
                check(n>0)
                if(Hub.phase.value==Phase.LISTENING)meter(b,n)
                if(!closed)send(obj("type" to "input_audio_buffer.append","audio" to Base64.encodeToString(b,0,n,Base64.NO_WRAP)))
            }
        } finally {runCatching{mic.stop()};mic.release()}
    }
    private suspend fun play(){
        val out=AudioTrack.Builder().setAudioFormat(AudioFormat.Builder().setSampleRate(24000)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(maxOf(9600,AudioTrack.getMinBufferSize(24000,4,2))).build()
        player=out
        try{
            out.setVolume(Hub.prefs.value.optDouble("volume",.8).toFloat())
            out.play()
            for(b in audio){
                if(closed)break
                if(Hub.question.value.isBlank())Hub.phase.value=Phase.SPEAKING
                meter(b,b.size);out.write(b,0,b.size);queued.decrementAndGet()
                if(!audible && Hub.phase.value==Phase.SPEAKING) Hub.phase.value=Phase.LISTENING
            }
        }finally{player=null;out.release()}
    }
    override fun close(){
        closed=true;ws?.cancel();calls.close();audio.close()
        runCatching{player?.apply{pause();flush()}}
    }
}
