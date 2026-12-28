package com.strangertalk.app

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.util.UUID

/** Shows Google's account picker. Returns null if the person closes it. */
suspend fun googleToken(activity: Activity): String? {
    if (BuildConfig.USE_EMULATORS) {
        // The Auth emulator accepts a made-up account.
        val id = UUID.randomUUID()
        return """{"sub":"$id","email":"$id@example.com","email_verified":true}"""
    }
    // Generated from google-services.json, so it can't be a compile-time R reference here.
    val clientId = activity.resources.getIdentifier("default_web_client_id", "string", activity.packageName)
    check(clientId != 0) { "google-services.json has no web client; enable Google sign-in and download it again" }
    val request = GetCredentialRequest.Builder()
        .addCredentialOption(GetSignInWithGoogleOption.Builder(activity.getString(clientId)).build())
        .build()
    return try {
        val result = CredentialManager.create(activity).getCredential(activity, request)
        GoogleIdTokenCredential.createFrom(result.credential.data).idToken
    } catch (_: GetCredentialCancellationException) {
        null
    }
}
