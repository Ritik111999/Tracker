package com.goasplit

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

object GoaSplitLocationBridge {
  @Volatile
  var isRunning: Boolean = false
  @Volatile
  var listener: ((Location) -> Unit)? = null
}

class GoaSplitLocationService : Service(), LocationListener {

  private var locationManager: LocationManager? = null

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopTracking()
      stopSelf()
      return START_NOT_STICKY
    }

    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Tracker Location Active"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: "Recording journey & sharing live trip location"
    val intervalMs = intent?.getLongExtra(EXTRA_INTERVAL_MS, 5000L) ?: 5000L

    val hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    if (!hasFine && !hasCoarse) {
      stopSelf()
      return START_NOT_STICKY
    }

    val notification = buildNotification(title, body)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (_: SecurityException) {
      stopSelf()
      return START_NOT_STICKY
    }

    startLocationUpdates(intervalMs)
    GoaSplitLocationBridge.isRunning = true
    return START_STICKY
  }

  private fun startLocationUpdates(intervalMs: Long) {
    val manager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return
    locationManager = manager

    try {
      manager.removeUpdates(this)
    } catch (_: SecurityException) {
    }

    val minTime = intervalMs.coerceAtLeast(1500L)
    val providers = listOf(
      LocationManager.GPS_PROVIDER,
      LocationManager.NETWORK_PROVIDER,
      LocationManager.PASSIVE_PROVIDER,
    )

    for (provider in providers) {
      try {
        if (manager.isProviderEnabled(provider)) {
          manager.requestLocationUpdates(provider, minTime, 1f, this, Looper.getMainLooper())
          manager.getLastKnownLocation(provider)?.let { GoaSplitLocationBridge.listener?.invoke(it) }
        }
      } catch (_: SecurityException) {
      } catch (_: IllegalArgumentException) {
      }
    }
  }

  private fun stopTracking() {
    GoaSplitLocationBridge.isRunning = false
    try {
      locationManager?.removeUpdates(this)
    } catch (_: SecurityException) {
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
  }

  override fun onDestroy() {
    stopTracking()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onLocationChanged(location: Location) {
    GoaSplitLocationBridge.listener?.invoke(location)
  }

  @Deprecated("Deprecated in Java")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}

  override fun onProviderEnabled(provider: String) {}

  override fun onProviderDisabled(provider: String) {}

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Tracker Live Tracking",
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Keeps journey recording and trip location sharing active."
      }
      val manager = getSystemService(NotificationManager::class.java)
      manager?.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(title: String, body: String): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(body)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setOngoing(true)
      .setContentIntent(pendingIntent)
      .build()
  }

  companion object {
    const val CHANNEL_ID = "goasplit_tracking"
    const val NOTIFICATION_ID = 4201
    const val ACTION_START = "com.goasplit.action.START_LOCATION"
    const val ACTION_STOP = "com.goasplit.action.STOP_LOCATION"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_INTERVAL_MS = "interval_ms"
  }
}
