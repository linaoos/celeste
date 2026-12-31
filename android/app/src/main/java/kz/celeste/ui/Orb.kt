package kz.celeste.ui

import android.content.Context
import android.graphics.PixelFormat
import android.view.*
import android.view.WindowManager.LayoutParams
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.*
import androidx.savedstate.*
import kz.celeste.data.*
import kotlin.math.*

class Orb(private val context:Context,owner:LifecycleOwner,saved:SavedStateRegistryOwner,press:()->Unit){
    private val wm=context.getSystemService(WindowManager::class.java)
    private val size=(context.resources.displayMetrics.density*74).toInt()
    private val params=LayoutParams(size,size,LayoutParams.TYPE_APPLICATION_OVERLAY,
        LayoutParams.FLAG_NOT_FOCUSABLE or LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT).apply{
        gravity=Gravity.TOP or Gravity.START;x=24;y=280;alpha=.93f
    }
    private val view=ComposeView(context).apply{
        setViewTreeLifecycleOwner(owner)
        setViewTreeSavedStateRegistryOwner(saved)
        setContent{Sphere()}
        contentDescription="Celeste"
        setOnClickListener{press()}
        var x0=0f;var y0=0f;var sx=0;var sy=0;var drag=false
        setOnTouchListener{_,e->
            when(e.actionMasked){
                MotionEvent.ACTION_DOWN->{x0=e.rawX;y0=e.rawY;sx=params.x;sy=params.y;drag=false}
                MotionEvent.ACTION_MOVE->{
                    val dx=e.rawX-x0;val dy=e.rawY-y0
                    if(hypot(dx,dy)>ViewConfiguration.get(context).scaledTouchSlop)drag=true
                    if(drag){
                        val bounds=wm.currentWindowMetrics.bounds
                        params.x=(sx+dx.toInt()).coerceIn(0,maxOf(0,bounds.width()-size))
                        params.y=(sy+dy.toInt()).coerceIn(0,maxOf(0,bounds.height()-size))
                        wm.updateViewLayout(this,params)
                    }
                }
                MotionEvent.ACTION_UP->if(!drag)performClick()
            }
            true
        }
    }
    fun show(){if(!view.isAttachedToWindow)wm.addView(view,params)}
    fun hide(){if(view.isAttachedToWindow)wm.removeViewImmediate(view)}
    val visible get()=view.isAttachedToWindow && view.isShown
}

@Composable fun Sphere(){
    val phase by Hub.phase.collectAsState()
    val amp by Hub.amplitude.collectAsState()
    val transition=rememberInfiniteTransition(label="orbit")
    val t by transition.animateFloat(0f,360f,infiniteRepeatable(tween(12000,easing=LinearEasing)),label="flow")
    Canvas(Modifier.fillMaxSize()){
        val c=center
        val base=size.minDimension*.34f
        val level=when(phase){
            Phase.LISTENING,Phase.SPEAKING->amp*.16f
            else->sin(t*PI.toFloat()/60f)*.035f
        }
        val r=base*(1+level)
        val tint=when(phase){
            Phase.CONFIRM->Color(0xffffb648)
            Phase.ERROR->Color(0xffff445c)
            Phase.ACTING->Color(0xff69ffbc)
            else->Color(0xff34edff)
        }
        drawCircle(Brush.radialGradient(listOf(tint.copy(.8f),tint.copy(0f)),c,base*1.46f),base*1.46f)
        drawCircle(Brush.radialGradient(listOf(tint,Color(0xff146bd3),Color(0xff071738)),c-Offset(r*.34f,r*.42f),r*1.48f),r)
        clipPath(Path().apply{addOval(Rect(c,r))}){
            repeat(5){i->
                rotate(t*(if(phase==Phase.THINKING)6 else 1)+i*72f){
                    val y=c.y+r*.17f*sin(t*PI.toFloat()/90f+i)
                    val p=Path().apply{
                        moveTo(c.x-r,y)
                        cubicTo(c.x-r*.6f,y-r*1.4f,c.x+r*.35f,y+r*1.3f,c.x+r,y-r*.4f)
                        cubicTo(c.x+r*.4f,y+r*1.55f,c.x-r*.6f,y-r*.55f,c.x-r,y)
                    }
                    drawPath(p,Brush.linearGradient(listOf(Color.White.copy(.28f),tint.copy(.07f))))
                }
            }
        }
        drawCircle(tint.copy(.85f),r,style=Stroke(r*.045f))
        drawOval(Color.White.copy(.54f),c-Offset(.46f*r,.68f*r),Size(.48f*r,.17f*r))
        if(phase==Phase.ACTING || phase==Phase.CONFIRM)drawArc(tint,t*4,290f,false,c-Offset(r,r)*1.18f,Size(r*2.36f,r*2.36f),style=Stroke(r*.085f,cap=StrokeCap.Round))
        if(phase==Phase.SPEAKING || phase==Phase.LISTENING)drawCircle(tint.copy(.68f),base*(1.16f+amp*.23f),style=Stroke(base*.04f))
    }
}
