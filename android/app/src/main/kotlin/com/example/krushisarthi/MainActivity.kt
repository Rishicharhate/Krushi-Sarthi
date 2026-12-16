package com.example.krushisarthi

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private var ringtone: Ringtone? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Used by the call simulator (lib/features/simulator/call_screen.dart).
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "krushisarthi/ringer")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "start" -> { startRinging(); result.success(null) }
                    "stop" -> { stopRinging(); result.success(null) }
                    else -> result.notImplemented()
                }
            }
    }

    /** The phone's own ringtone and vibration. A silent phone stays silent. */
    private fun startRinging() {
        stopRinging()
        val mode = (getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode
        if (mode == AudioManager.RINGER_MODE_SILENT) return
        if (mode == AudioManager.RINGER_MODE_NORMAL) {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ringtone = RingtoneManager.getRingtone(this, uri)?.apply {
                audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) isLooping = true
                play()
            }
        }
        val pattern = longArrayOf(0, 900, 900)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator().vibrate(VibrationEffect.createWaveform(pattern, 0))
        } else {
            @Suppress("DEPRECATION") vibrator().vibrate(pattern, 0)
        }
    }

    private fun stopRinging() {
        ringtone?.stop()
        ringtone = null
        vibrator().cancel()
    }

    @Suppress("DEPRECATION")
    private fun vibrator() = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator

    override fun onStop() {
        stopRinging() // never keep ringing after the app is left
        super.onStop()
    }
}
