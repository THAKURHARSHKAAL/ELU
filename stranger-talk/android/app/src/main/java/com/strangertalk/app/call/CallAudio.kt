package com.strangertalk.app.call

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.PowerManager

/** Puts the phone into call mode, picks where sound comes out, and gives it all back afterwards. */
class CallAudio(context: Context) {
    private val manager = context.getSystemService(AudioManager::class.java)
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
    ).build()

    /** Turns the screen off while the phone is held to the ear, so a cheek can't press buttons. */
    private val earLock = context.getSystemService(PowerManager::class.java).let { power ->
        if (power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
            power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "strangertalk:ear")
        } else null
    }
    private var started = false
    private var speaker = false

    fun start() {
        started = true
        manager.requestAudioFocus(focus)
        manager.mode = AudioManager.MODE_IN_COMMUNICATION
        route()
    }

    fun setSpeaker(on: Boolean) {
        speaker = on
        if (started) route()
    }

    fun stop() {
        if (!started) return
        started = false
        if (earLock?.isHeld == true) earLock.release()
        if (Build.VERSION.SDK_INT >= 31) manager.clearCommunicationDevice()
        else @Suppress("DEPRECATION") { manager.isSpeakerphoneOn = false }
        manager.mode = AudioManager.MODE_NORMAL
        manager.abandonAudioFocusRequest(focus)
    }

    private fun route() {
        var atEar = !speaker
        if (Build.VERSION.SDK_INT >= 31) {
            val order = if (speaker) listOf(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) else listOf(
                AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_USB_HEADSET,
                AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_BUILTIN_EARPIECE,
            )
            val devices = manager.availableCommunicationDevices
            order.firstNotNullOfOrNull { type -> devices.find { it.type == type } }?.let {
                manager.setCommunicationDevice(it)
                atEar = it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
            }
        } else {
            @Suppress("DEPRECATION")
            manager.isSpeakerphoneOn = speaker
        }
        earLock?.let { if (atEar && !it.isHeld) it.acquire(6 * 3600_000L) else if (!atEar && it.isHeld) it.release() }
    }
}
