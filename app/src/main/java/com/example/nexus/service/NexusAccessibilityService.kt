package com.example.nexus.service

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent

class NexusAccessibilityService : AccessibilityService() {

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    // Observes active window context passively when enabled by the user
  }

  override fun onInterrupt() {
    // Required override
  }

  override fun onDestroy() {
    super.onDestroy()
    if (instance === this) {
      instance = null
    }
  }

  companion object {
    @Volatile
    var instance: NexusAccessibilityService? = null
      private set

    fun isConnected(): Boolean = instance != null

    fun performGlobal(action: Int): Boolean {
      return try {
        instance?.performGlobalAction(action) ?: false
      } catch (_: Throwable) {
        false
      }
    }
  }
}
