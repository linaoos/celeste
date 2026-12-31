package kz.celeste.tools

object Policy {
    const val VIDEO="com.google.android.youtube"
    const val CHAT="org.telegram.messenger"
    const val MUSIC="com.spotify.music"
    val apps=mapOf("youtube" to VIDEO,"ютуб" to VIDEO,"ютубе" to VIDEO,
        "telegram" to CHAT,"телеграм" to CHAT,"телеграмм" to CHAT,
        "spotify" to MUSIC,"спотифай" to MUSIC,"спотифи" to MUSIC,
        "clock" to "com.google.android.deskclock","часы" to "com.google.android.deskclock",
        "calculator" to "com.google.android.calculator","калькулятор" to "com.google.android.calculator")
    private val bad=Regex("(?i)kaspi|homebank|halyk|freedom|forte|jusan|sber|tinkoff|alfa|revolut|paypal|wallet|binance|bybit|okx|coinbase|metamask|bank|(^|[^a-z])pay|payment|finance|vending|spay|visa|mastercard|банк|кошел|оплат|деньг")
    private val system=setOf("com.android.settings","com.android.packageinstaller","com.google.android.packageinstaller","com.samsung.android.packageinstaller","kz.celeste")
    private val msg=Regex("(?i)telegram|whatsapp|viber|messag|sms|mms|signal|vkontakte|instagram|discord|slack|mail|challegram")
    private val cash=Regex("(?i)pay|оплат|купить|купи|buy|purchase|перевест|перевод|checkout|donate|донат|top up|пополн")
    private val cashScreen=Regex("(?i)номер карты|card number|cvv|cvc|оплатить|pay now|place order|оформить заказ|confirm payment|подтвердить платеж|checkout")
    private val sendBtn=Regex("(?i)send|отправ")
    fun deny(pkg:String)=pkg in system || bad.containsMatchIn(pkg)
    fun denyLabel(label:String)=bad.containsMatchIn(label)
    fun allowed(pkg:String,blocked:Set<String>)=!deny(pkg) && pkg !in blocked
    fun messenger(pkg:String)=msg.containsMatchIn(pkg)
    fun money(text:String)=cash.containsMatchIn(text)
    fun sensitive(screen:String)=cashScreen.containsMatchIn(screen)
    fun send(text:String)=sendBtn.containsMatchIn(text)
    fun skip(pkg:String,label:String)=pkg==VIDEO && label.lowercase().trim() in
        setOf("skip","skip ad","skip ads","пропустить","пропустить рекламу")
    fun stop(text:String)=text.trim().lowercase().trimEnd('.','!','?') in
        setOf("стоп","stop","celeste стоп","celeste, стоп","селеста, стоп","celeste stop")
}
class Guard {
    private var steps=0
    private var unchanged=0
    fun step() { check(++steps<=25){"Лимит шагов"} }
    fun verify(changed:Boolean) {
        unchanged=if(changed)0 else unchanged+1
        check(unchanged<3){"Экран не изменился трижды"}
    }
}
