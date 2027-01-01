package kz.celeste.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo as Node
import kz.celeste.data.Hub
import kz.celeste.tools.Policy
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume

class Screen:AccessibilityService(){
    companion object { val current=MutableStateFlow<Screen?>(null) }
    override fun onServiceConnected(){current.value=this}
    override fun onDestroy(){current.value=null;super.onDestroy()}
    override fun onAccessibilityEvent(event:AccessibilityEvent?) {}
    override fun onInterrupt(){}
    private fun unlocked(){check(!getSystemService(KeyguardManager::class.java).isDeviceLocked){"Locked"}}
    fun launch(name:String):String {
        unlocked()
        val key=name.lowercase().trim()
        val pm=packageManager
        val list=pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)
        val pkg=Policy.apps[key]
            ?:list.firstOrNull{it.activityInfo.packageName==key}?.activityInfo?.packageName
            ?:list.filter{val l=it.loadLabel(pm).toString();!Policy.denyLabel(l) && l.lowercase().contains(key)}
                .sortedBy{if(it.loadLabel(pm).toString().lowercase()==key)0 else 1}
                .firstOrNull()?.activityInfo?.packageName
            ?:error("Not found")
        check(Policy.allowed(pkg,Hub.blocked.value)){"Blocked app"}
        val launch=packageManager.getLaunchIntentForPackage(pkg)?:error("Not installed")
        startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return pkg
    }
    data class View(val pkg:String,val snapshot:String,val layout:String,val items:List<Triple<String,Int,Int>>,val nodes:List<Node>)
    fun read():View {
        unlocked()
        val root=rootInActiveWindow?:error("No window")
        val pkg=root.packageName.toString()
        check(Policy.allowed(pkg,Hub.blocked.value)){"Blocked app"}
        val nodes=mutableListOf<Node>()
        var count=0
        fun visit(n:Node,depth:Int) {
            if(++count>400 || depth>25 || n.packageName?.toString()!=pkg)return
            check(!n.isPassword){"Private window"}
            if(n.isVisibleToUser)nodes.add(n)
            for(i in 0 until minOf(80,n.childCount))n.getChild(i)?.let{visit(it,depth+1)}
        }
        visit(root,0)
        val labels=nodes.flatMap{listOfNotNull(it.text,it.contentDescription)}.map{it.toString().take(160)}
        val rect=Rect()
        val items=nodes.mapNotNull{n->
            val t=listOfNotNull(n.text,n.contentDescription).joinToString(" | "){s->s.toString().take(120)}
            if(t.isBlank() && !n.isEditable)null else {
                n.getBoundsInScreen(rect)
                Triple(t+(if(n.isEditable)" [input]" else if(n.isClickable)" [btn]" else ""),rect.centerX(),rect.centerY())
            }
        }.distinct().take(120)
        val layout=pkg+"\n"+items.mapIndexed{i,t->"["+(i+1)+"] "+t.first+" @"+t.second+","+t.third}.joinToString("\n")
        return View(pkg,pkg+"\n"+labels.distinct().joinToString("\n").take(3500),layout,items,nodes)
    }
    suspend fun shot():Pair<String,String>? {
        read()
        if(Build.VERSION.SDK_INT<30)return null
        val real=resources.displayMetrics.widthPixels
        val w=minOf(720,real)
        val data=suspendCancellableCoroutine<String?>{c->
            takeScreenshot(Display.DEFAULT_DISPLAY,mainExecutor,object:TakeScreenshotCallback{
                override fun onSuccess(r:ScreenshotResult){
                    val out=runCatching{
                        val hw=r.hardwareBuffer
                        val src=Bitmap.wrapHardwareBuffer(hw,r.colorSpace)!!.copy(Bitmap.Config.ARGB_8888,false)
                        hw.close()
                        val bmp=Bitmap.createScaledBitmap(src,w,src.height*w/src.width,true)
                        val o=ByteArrayOutputStream()
                        bmp.compress(Bitmap.CompressFormat.JPEG,60,o)
                        Base64.encodeToString(o.toByteArray(),Base64.NO_WRAP)
                    }.getOrNull()
                    c.resume(out)
                }
                override fun onFailure(code:Int){c.resume(null)}
            })
        }
        return data?.let{it to (Math.round(real*100f/w)/100.0).toString()}
    }
    fun act(name:String,value:String,expected:View,index:String=""):Boolean {
        val v=read()
        check(v.pkg==expected.pkg && v.snapshot==expected.snapshot){"Window changed"}
        val nodes=v.nodes
        return when(name){
            "tap_text"->{
                val q=value.trim()
                fun names(n:Node)=listOfNotNull(n.text,n.contentDescription).map{it.toString().trim()}
                var m=nodes.filter{n->names(n).any{it.equals(q,true)}}
                if(m.isEmpty())m=nodes.filter{n->names(n).any{it.contains(q,true)}}
                val i=index.toIntOrNull()
                var target:Node=(if(i!=null)m.getOrNull(i-1) else m.singleOrNull())?:return false
                repeat(4){
                    if(target.packageName?.toString()!=v.pkg || target.isPassword)return false
                    if(target.isClickable && target.isEnabled)return target.performAction(Node.ACTION_CLICK)
                    target=target.parent?:return false
                }
                false
            }
            "tap_xy"->{
                val p=value.split(",").mapNotNull{it.trim().toFloatOrNull()}
                val dm=resources.displayMetrics
                if(p.size!=2 || p[0]<0 || p[1]<0 || p[0]>dm.widthPixels || p[1]>dm.heightPixels)return false
                val path=Path().apply{moveTo(p[0],p[1])}
                dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path,0,60)).build(),null,null)
            }
            "press_enter"->{
                val f=rootInActiveWindow?.findFocus(Node.FOCUS_INPUT)?:nodes.firstOrNull{it.isEditable && it.isFocused}
                if(f==null || f.isPassword || Build.VERSION.SDK_INT<30)false
                else f.performAction(Node.AccessibilityAction.ACTION_IME_ENTER.id)
            }
            "type_text"->nodes.singleOrNull{it.isEditable && it.isFocused && !it.isPassword}
                ?.performAction(Node.ACTION_SET_TEXT,Bundle().apply{
                    putCharSequence(Node.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,value)
                })==true
            "scroll"->nodes.firstOrNull{it.isScrollable}?.performAction(
                if(value=="up") Node.ACTION_SCROLL_BACKWARD else Node.ACTION_SCROLL_FORWARD)==true
            "go_back"->performGlobalAction(GLOBAL_ACTION_BACK)
            else->false
        }
    }
}
