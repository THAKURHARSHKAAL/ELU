package com.strangertalk.app.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.transform
import kotlinx.coroutines.tasks.await

/** An answer from the server that keeps this person out, as opposed to a failure. */
class NotAllowed(val underage: Boolean, val until: Long?) : Exception()

/** The server behind the app. See backend/firestore.rules for who may read and write what. */
class Backend(
    private val auth: FirebaseAuth,
    private val db: FirebaseFirestore,
    private val functions: FirebaseFunctions,
) {
    val uid: String? get() = auth.currentUser?.uid
    val webBase get() = "https://${db.app.options.projectId}.web.app"

    suspend fun signIn(googleIdToken: String) {
        auth.signInWithCredential(GoogleAuthProvider.getCredential(googleIdToken, null)).await()
    }

    fun signOut() = auth.signOut()

    suspend fun myProfile(): Card? = db.document("users/$uid").get().await().takeIf { it.exists() }?.toCard()

    suspend fun saveProfile(card: Card) {
        call(
            "saveProfile",
            "name" to card.name, "emoji" to card.emoji, "age" to card.age, "country" to card.country,
            "acceptedRules" to true,
        )
    }

    /** One attempt at finding someone. Repeat it to stay in the queue. */
    suspend fun findMatch(mode: Mode, want: String): String? =
        call("findMatch", "mode" to mode.id, "want" to want)["sessionId"] as String?

    /**
     * Emits the session id once someone else picks us from the queue. Cached
     * answers are skipped: they can still name the conversation we just left.
     */
    fun matches(): Flow<String> = db.document("state/$uid").snapshots(MetadataChanges.INCLUDE)
        .filter { !it.metadata.isFromCache }.mapNotNull { it.getString("sessionId") }

    suspend fun leave() { call("leave") }

    suspend fun myRole(sid: String): String =
        checkNotNull(db.document("sessions/$sid/roles/$uid").get().await().getString("role"))

    fun session(sid: String): Flow<Session> = db.document("sessions/$sid").snapshots().mapNotNull { it.toSession() }

    fun messages(sid: String): Flow<List<Message>> =
        db.collection("sessions/$sid/messages").orderBy("at", Query.Direction.DESCENDING).limit(200)
            .snapshots().map { snapshot ->
                snapshot.documents.map { Message(it.id, it.getString("from").orEmpty(), it.getString("text").orEmpty()) }
            }

    suspend fun send(sid: String, role: String, text: String) {
        db.collection("sessions/$sid/messages")
            .add(mapOf("from" to role, "text" to text, "at" to FieldValue.serverTimestamp())).await()
    }

    suspend fun beat(sid: String, role: String) {
        db.document("sessions/$sid/presence/$role").set(mapOf("at" to FieldValue.serverTimestamp())).await()
    }

    fun beats(sid: String, role: String): Flow<Unit> = db.document("sessions/$sid/presence/$role").snapshots().map { }

    suspend fun voice(sid: String, action: String) { call("voice", "sessionId" to sid, "action" to action) }

    suspend fun iceServers(sid: String): IceServers {
        val result = call("iceServers", "sessionId" to sid)
        return IceServers(
            relayOnly = result["relayOnly"] != false,
            servers = (result["servers"] as List<*>).map { server ->
                server as Map<*, *>
                IceServerInfo(
                    (server["urls"] as List<*>).map { it as String },
                    server["username"] as String, server["credential"] as String,
                )
            },
        )
    }

    suspend fun signal(sid: String, role: String, call: Int, signal: Signal) {
        db.collection("sessions/$sid/signals").add(
            mapOf(
                "from" to role, "call" to call, "type" to signal.type, "data" to signal.data,
                "at" to FieldValue.serverTimestamp(),
            ),
        ).await()
    }

    /** What the other side has sent for this call, from the beginning, each once. */
    fun signals(sid: String, otherRole: String, call: Int): Flow<Signal> =
        db.collection("sessions/$sid/signals").orderBy("at").snapshots().transform { snapshot ->
            for (change in snapshot.documentChanges) {
                val d = change.document
                if (change.type == DocumentChange.Type.ADDED &&
                    d.getString("from") == otherRole && d.getLong("call") == call.toLong()
                ) emit(Signal(d.getString("type").orEmpty(), d.getString("data").orEmpty()))
            }
        }

    suspend fun block(sid: String) { call("block", "sessionId" to sid) }

    suspend fun report(sid: String, reason: ReportReason, details: String) {
        call("report", "sessionId" to sid, "reason" to reason.id, "details" to details)
    }

    suspend fun deleteAccount() {
        call("deleteAccount")
        auth.signOut()
    }

    private suspend fun call(name: String, vararg data: Pair<String, Any>): Map<*, *> = try {
        functions.getHttpsCallable(name).call(mapOf(*data)).await().data as Map<*, *>
    } catch (e: FirebaseFunctionsException) {
        val details = e.details as? Map<*, *>
        when (details?.get("code")) {
            "UNDERAGE" -> throw NotAllowed(underage = true, until = null)
            "SUSPENDED" -> throw NotAllowed(underage = false, until = (details["until"] as? Number)?.toLong())
            else -> throw e
        }
    }
}

private fun DocumentSnapshot.toCard(prefix: String = "") = Card(
    getString("${prefix}name").orEmpty(), getString("${prefix}emoji").orEmpty(),
    getLong("${prefix}age")?.toInt() ?: 0, getString("${prefix}country").orEmpty(),
)

private fun DocumentSnapshot.toSession(): Session? {
    if (!exists()) return null
    return Session(
        mode = if (getString("mode") == Mode.VOICE.id) Mode.VOICE else Mode.CHAT,
        active = getString("status") == "active",
        endedBy = getString("endedBy"),
        a = toCard("a."), b = toCard("b."),
        voice = Voice(
            when (getString("voice.state")) {
                "on" -> VoiceState.ON
                "requested" -> VoiceState.REQUESTED
                else -> VoiceState.OFF
            },
            getString("voice.by"), getLong("voice.call")?.toInt() ?: 0,
        ),
    )
}
