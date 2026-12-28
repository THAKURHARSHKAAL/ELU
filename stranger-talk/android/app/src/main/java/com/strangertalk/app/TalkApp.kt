package com.strangertalk.app

import android.app.Application
import com.strangertalk.app.data.Backend
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.MemoryCacheSettings
import com.google.firebase.functions.FirebaseFunctions

class TalkApp : Application() {
    lateinit var backend: Backend
        private set

    override fun onCreate() {
        super.onCreate()
        if (BuildConfig.USE_EMULATORS) {
            // Firebase only checks the shape of the key; the emulators ignore it.
            FirebaseApp.initializeApp(
                this,
                FirebaseOptions.Builder()
                    .setProjectId("demo-stranger-talk").setApplicationId("1:1:android:1").setApiKey("A00000000000000000000000000000000000000").build(),
            )
            val host = "10.0.2.2" // the PC, as seen from an Android emulator
            FirebaseAuth.getInstance().useEmulator(host, 9099)
            FirebaseFirestore.getInstance().useEmulator(host, 8080)
            FirebaseFunctions.getInstance().useEmulator(host, 5001)
        }
        // Conversations stay in memory only; nothing is written to the phone.
        FirebaseFirestore.getInstance().firestoreSettings =
            FirebaseFirestoreSettings.Builder(FirebaseFirestore.getInstance().firestoreSettings)
                .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build()
        backend = Backend(FirebaseAuth.getInstance(), FirebaseFirestore.getInstance(), FirebaseFunctions.getInstance())
    }
}
