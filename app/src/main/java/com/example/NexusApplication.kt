package com.example

import android.app.Application
import android.content.Context
import android.util.Log

class NexusApplication : Application() {
  override fun onCreate() {
    super.onCreate()
    installSafeCrashHandler()
  }

  private fun installSafeCrashHandler() {
    val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
      try {
        Log.e("NeXuS", "Uncaught exception on thread ${thread.name}", throwable)
        getSharedPreferences("nexus_crash_log", Context.MODE_PRIVATE)
          .edit()
          .putString("last_crash_msg", throwable.message ?: throwable.javaClass.simpleName)
          .putString("last_crash_stack", Log.getStackTraceString(throwable).take(1500))
          .putLong("last_crash_time", System.currentTimeMillis())
          .apply()
      } catch (_: Throwable) {
        // Never throw inside exception handler
      }
      previousHandler?.uncaughtException(thread, throwable)
    }
  }
}
