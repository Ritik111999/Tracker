package com.goasplit

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.location.Location
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.PI
import kotlin.math.sin

class GoaSplitLocationModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var sirenTrack: AudioTrack? = null
  private var previousAlarmVolume: Int? = null

  init {
    GoaSplitLocationBridge.listener = { location ->
      emitLocation(location)
    }
  }

  override fun getName(): String = "GoaSplitLocationModule"

  private fun emitLocation(location: Location) {
    if (!reactContext.hasActiveReactInstance()) {
      return
    }
    val map = Arguments.createMap().apply {
      putDouble("latitude", location.latitude)
      putDouble("longitude", location.longitude)
      putDouble("accuracy", location.accuracy.toDouble())
      putDouble("speed", location.speed.toDouble())
      putDouble("heading", location.bearing.toDouble())
      putDouble("timestamp", location.time.toDouble())
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("GoaSplitLocationUpdate", map)
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun startForegroundTracking(title: String, body: String, intervalMs: Double, promise: Promise) {
    try {
      val intent = Intent(reactContext, GoaSplitLocationService::class.java).apply {
        action = GoaSplitLocationService.ACTION_START
        putExtra(GoaSplitLocationService.EXTRA_TITLE, title)
        putExtra(GoaSplitLocationService.EXTRA_BODY, body)
        putExtra(GoaSplitLocationService.EXTRA_INTERVAL_MS, intervalMs.toLong())
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactContext.startForegroundService(intent)
      } else {
        reactContext.startService(intent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("LOCATION_SERVICE_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun stopForegroundTracking(promise: Promise) {
    try {
      val intent = Intent(reactContext, GoaSplitLocationService::class.java).apply {
        action = GoaSplitLocationService.ACTION_STOP
      }
      reactContext.startService(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun isTrackingRunning(promise: Promise) {
    promise.resolve(GoaSplitLocationBridge.isRunning)
  }

  @ReactMethod
  fun startAlertAlarm(title: String, message: String, promise: Promise) {
    try {
      stopMediaAndVibration()
      boostAlarmVolume()
      startSirenAudioTrack()
      startAggressiveVibration()
      postAlertNotification(title, message)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun stopAlertAlarm(promise: Promise) {
    stopMediaAndVibration()
    try {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      nm?.cancel(ALERT_NOTIFICATION_ID)
    } catch (_: Exception) {
    }
    promise.resolve(true)
  }

  private fun boostAlarmVolume() {
    try {
      val audioManager = reactContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
      if (previousAlarmVolume == null) {
        previousAlarmVolume = audioManager.getStreamVolume(AudioManager.STREAM_ALARM)
      }
      val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
      audioManager.setStreamVolume(AudioManager.STREAM_ALARM, maxVol, 0)
    } catch (_: Exception) {
    }
  }

  private fun restoreAlarmVolume() {
    val prev = previousAlarmVolume ?: return
    previousAlarmVolume = null
    try {
      val audioManager = reactContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
      audioManager.setStreamVolume(AudioManager.STREAM_ALARM, prev, 0)
    } catch (_: Exception) {
    }
  }

  private fun startSirenAudioTrack() {
    val sampleRate = 44100
    val durationSec = 0.85
    val numSamples = (sampleRate * durationSec).toInt()
    val samples = ShortArray(numSamples)

    // Aggressive urgent dual-tone pulsing alarm (1100 Hz / 1560 Hz + siren sweep)
    for (i in 0 until numSamples) {
      val t = i.toDouble() / sampleRate
      val freq = when {
        t < 0.14 -> 1560.0
        t < 0.20 -> 0.0
        t < 0.34 -> 1100.0
        t < 0.40 -> 0.0
        t < 0.54 -> 1560.0
        t < 0.60 -> 0.0
        t < 0.76 -> 1100.0 + ((t - 0.60) / 0.16) * 650.0
        else -> 0.0
      }

      if (freq <= 0.0) {
        samples[i] = 0
      } else {
        // Blend fundamental + 2nd harmonic for piercing siren clarity on phone speakers
        val wave = 0.75 * sin(2.0 * PI * freq * t) + 0.25 * sin(2.0 * PI * (freq * 2.0) * t)
        samples[i] = (wave * Short.MAX_VALUE * 0.95).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
      }
    }

    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    val format = AudioFormat.Builder()
      .setSampleRate(sampleRate)
      .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
      .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
      .build()

    val track = AudioTrack.Builder()
      .setAudioAttributes(attributes)
      .setAudioFormat(format)
      .setBufferSizeInBytes(samples.size * 2)
      .setTransferMode(AudioTrack.MODE_STATIC)
      .build()

    track.write(samples, 0, samples.size)
    track.setLoopPoints(0, numSamples, -1)
    track.play()
    sirenTrack = track
  }

  private fun startAggressiveVibration() {
    val pattern = longArrayOf(0, 700, 120, 700, 120, 400, 120)
    val amplitudes = intArrayOf(0, 255, 0, 255, 0, 255, 0)
    val vibrator = getVibrator() ?: return
    if (!vibrator.hasVibrator()) return

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val effect = VibrationEffect.createWaveform(pattern, amplitudes, 0)
      val attrs = VibrationAttributes.Builder()
        .setUsage(VibrationAttributes.USAGE_ALARM)
        .build()
      vibrator.vibrate(effect, attrs)
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator.vibrate(VibrationEffect.createWaveform(pattern, amplitudes, 0))
    } else {
      @Suppress("DEPRECATION")
      vibrator.vibrate(pattern, 0)
    }
  }

  private fun stopMediaAndVibration() {
    try {
      sirenTrack?.let {
        it.pause()
        it.flush()
        it.stop()
        it.release()
      }
    } catch (_: Exception) {
    } finally {
      sirenTrack = null
    }

    restoreAlarmVolume()

    try {
      getVibrator()?.cancel()
    } catch (_: Exception) {
    }
  }

  private fun getVibrator(): Vibrator? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val vm = reactContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
      vm?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      reactContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }

  private fun postAlertNotification(title: String, message: String) {
    try {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          ALERT_CHANNEL_ID,
          "Urgent Trip Safety Alerts",
          NotificationManager.IMPORTANCE_HIGH,
        ).apply {
          description = "Aggressive check-in alarm when a trip member is missing."
          enableVibration(true)
          setBypassDnd(true)
        }
        nm.createNotificationChannel(channel)
      }

      val launchIntent = reactContext.packageManager.getLaunchIntentForPackage(reactContext.packageName)
      val pendingIntent = PendingIntent.getActivity(
        reactContext,
        1,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

      val notification = NotificationCompat.Builder(reactContext, ALERT_CHANNEL_ID)
        .setContentTitle(title)
        .setContentText(message)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setAutoCancel(true)
        .setContentIntent(pendingIntent)
        .build()

      nm.notify(ALERT_NOTIFICATION_ID, notification)
    } catch (_: Exception) {
    }
  }

  companion object {
    const val ALERT_CHANNEL_ID = "goasplit_alerts_urgent"
    const val ALERT_NOTIFICATION_ID = 4202
  }
}
