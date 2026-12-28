package com.strangertalk.app.call

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.strangertalk.app.MainActivity
import com.strangertalk.app.R

/** Keeps the microphone working while the app is in the background during a call. */
class CallService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == HANG_UP) {
            onHangUp?.invoke()
            return START_NOT_STICKY
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, "Ongoing call", NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        val hangUp = PendingIntent.getService(
            this, 1, Intent(this, CallService::class.java).setAction(HANG_UP), PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_call_note)
            .setContentTitle("Call in progress")
            .setContentText("Your microphone is on. Tap to return.")
            .setContentIntent(open)
            .addAction(0, "Hang up", hangUp)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .build()
        ServiceCompat.startForeground(this, 1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        onHangUp?.invoke()
        stopSelf()
    }

    companion object {
        private const val CHANNEL = "call"
        private const val HANG_UP = "com.strangertalk.app.HANG_UP"
        private var onHangUp: (() -> Unit)? = null

        /** Returns false when the app isn't visible: Android allows a microphone service to start only from there. */
        fun start(context: Context, onHangUp: () -> Unit): Boolean = try {
            context.startService(Intent(context, CallService::class.java))
            this.onHangUp = onHangUp
            true
        } catch (_: IllegalStateException) {
            false
        }

        fun stop(context: Context) {
            onHangUp = null
            context.stopService(Intent(context, CallService::class.java))
        }
    }
}
