package com.strangertalk.app.data

/** What a stranger gets to see, and all they get to see. */
data class Card(val name: String, val emoji: String, val age: Int, val country: String)

enum class Mode(val id: String) { VOICE("voice"), CHAT("chat") }

const val ANYWHERE = "ANY"
const val MIN_AGE = 18

enum class VoiceState { OFF, REQUESTED, ON }

data class Voice(val state: VoiceState = VoiceState.OFF, val requestedBy: String? = null, val call: Int = 0)

data class Session(val mode: Mode, val active: Boolean, val endedBy: String?, val a: Card, val b: Card, val voice: Voice) {
    fun other(role: String) = if (role == "a") b else a
}

data class Message(val id: String, val from: String, val text: String)

data class Signal(val type: String, val data: String)

data class IceServers(val relayOnly: Boolean, val servers: List<IceServerInfo>)
data class IceServerInfo(val urls: List<String>, val username: String, val credential: String)

enum class ReportReason(val id: String, val label: String) {
    UNDERAGE("underage", "Seems to be under 18"),
    SEXUAL("sexual", "Sexual content"),
    HARASSMENT("harassment", "Harassment or threats"),
    HATE("hate", "Hate speech"),
    SCAM("scam", "Scam or spam"),
    OTHER("other", "Something else"),
}
