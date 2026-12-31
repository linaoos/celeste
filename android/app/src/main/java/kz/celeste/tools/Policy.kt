package kz.celeste.tools

object Policy {
    const val VIDEO="com.google.android.youtube"
    const val CHAT="org.telegram.messenger"
    val apps=mapOf("youtube" to VIDEO,"ютуб" to VIDEO,"ютубе" to VIDEO,
        "telegram" to CHAT,"телеграм" to CHAT,"телеграмм" to CHAT,
        "clock" to "com.google.android.deskclock","часы" to "com.google.android.deskclock",
        "calculator" to "com.google.android.calculator","калькулятор" to "com.google.android.calculator")
    fun allowed(pkg:String,blocked:Set<String>)=pkg in apps.values && pkg !in blocked
    fun skip(pkg:String,label:String)=pkg==VIDEO && label.lowercase().trim() in
        setOf("skip","skip ad","skip ads","пропустить","пропустить рекламу")
    fun stop(text:String)=text.trim().lowercase().trimEnd('.','!','?') in
        setOf("стоп","stop","celeste стоп","celeste, стоп","селеста, стоп","celeste stop")
}
class Guard {
    private var steps=0
    private var unchanged=0
    fun step() { check(++steps<=10){"Лимит шагов"} }
    fun verify(changed:Boolean) {
        unchanged=if(changed)0 else unchanged+1
        check(unchanged<2){"Экран не изменился дважды"}
    }
}
