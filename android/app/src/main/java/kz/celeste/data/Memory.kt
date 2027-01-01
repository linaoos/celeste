package kz.celeste.data

object Memory {
    private val log=ArrayDeque<String>()
    @Volatile var facts=listOf<String>()
    private val secret=Regex("(?i)[0-9]{9,}|cvv|cvc|парол|password|iban")
    fun note(command:String,result:String){
        synchronized(log){
            log.addLast(command.take(200)+" -> "+result.take(200))
            while(log.size>8)log.removeFirst()
        }
    }
    fun recent():List<String> = synchronized(log){log.toList()}
    suspend fun load(){
        val r=Cloud.rows("memories?select=content&order=created_at.desc&limit=30")
        facts=(0 until r.length()).map{r.getJSONObject(it).getString("content")}
    }
    suspend fun remember(text:String){
        val t=text.trim().take(300)
        require(t.length>2 && !secret.containsMatchIn(t)){"Not stored"}
        Cloud.save("memories",obj("content" to t))
        facts=listOf(t)+facts
    }
}
