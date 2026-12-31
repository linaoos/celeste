package kz.celeste.accessibility

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Intent
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo as Node
import kz.celeste.data.Hub
import kz.celeste.tools.Policy
import kotlinx.coroutines.flow.MutableStateFlow

class Screen:AccessibilityService(){
    companion object { val current=MutableStateFlow<Screen?>(null) }
    override fun onServiceConnected(){current.value=this}
    override fun onDestroy(){current.value=null;super.onDestroy()}
    override fun onAccessibilityEvent(event:AccessibilityEvent?) {}
    override fun onInterrupt(){}
    private fun unlocked(){check(!getSystemService(KeyguardManager::class.java).isDeviceLocked){"Locked"}}
    fun launch(name:String):String {
        unlocked()
        val pkg=Policy.apps[name.lowercase().trim()]?:error("Not allowed")
        check(Policy.allowed(pkg,Hub.blocked.value))
        val launch=packageManager.getLaunchIntentForPackage(pkg)?:error("Not installed")
        startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return pkg
    }
    data class View(val pkg:String,val snapshot:String,val nodes:List<Node>)
    fun read():View {
        unlocked()
        val root=rootInActiveWindow?:error("No window")
        val pkg=root.packageName.toString()
        check(Policy.allowed(pkg,Hub.blocked.value)){"Blocked app"}
        val nodes=mutableListOf<Node>()
        var count=0
        fun visit(n:Node,depth:Int) {
            if(++count>300 || depth>20 || n.packageName?.toString()!=pkg)return
            check(!n.isPassword){"Private window"}
            if(n.isVisibleToUser)nodes.add(n)
            for(i in 0 until minOf(60,n.childCount))n.getChild(i)?.let{visit(it,depth+1)}
        }
        visit(root,0)
        val labels=nodes.flatMap{listOfNotNull(it.text,it.contentDescription)}.map{it.toString().take(160)}
        return View(pkg,pkg+"\n"+labels.distinct().joinToString("\n").take(3500),nodes)
    }
    fun act(name:String,value:String,expected:View):Boolean {
        val v=read()
        check(v.pkg==expected.pkg && v.snapshot==expected.snapshot){"Window changed"}
        val nodes=v.nodes
        return when(name){
            "tap_text"->{
                val n=nodes.singleOrNull{node->listOfNotNull(node.text,node.contentDescription)
                    .any{it.toString().trim().equals(value.trim(),true)}}?:return false
                var target:Node=n
                repeat(4){
                    if(target.packageName?.toString()!=v.pkg || target.isPassword)return false
                    if(target.isClickable && target.isEnabled)return target.performAction(Node.ACTION_CLICK)
                    target=target.parent?:return false
                }
                false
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
