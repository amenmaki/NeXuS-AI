package com.example

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.example.nexus.data.NexusDatabase
import com.example.nexus.data.NexusLLMEngine
import com.example.nexus.model.PermissionStatusItem
import com.example.nexus.service.NexusAccessibilityService
import com.example.nexus.service.NexusDeviceController
import com.example.nexus.service.NexusWakeWordService
import com.example.nexus.service.VoiceAssistantManager
import com.example.nexus.ui.NexusMainApp
import com.example.ui.theme.MyApplicationTheme

class MainActivity : ComponentActivity() {
  private lateinit var database: NexusDatabase
  private lateinit var llmEngine: NexusLLMEngine
  private lateinit var voiceManager: VoiceAssistantManager

  private val permissionLauncher = registerForActivityResult(
    ActivityResultContracts.RequestMultiplePermissions()
  ) { _ ->
    // Refresh UI permission checklist cleanly when runtime prompt returns
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    // Guard edge-to-edge on older Samsung Experience (API 24-27) devices
    try {
      enableEdgeToEdge()
    } catch (_: Throwable) {}

    database = NexusDatabase(applicationContext)
    llmEngine = NexusLLMEngine(database, applicationContext)
    voiceManager = VoiceAssistantManager(applicationContext)

    val startInHelper = isAssistantLaunchIntent(intent)

    setContent {
      MyApplicationTheme {
        NexusMainApp(
          database = database,
          llmEngine = llmEngine,
          voiceManager = voiceManager,
          startInVoiceHelper = startInHelper,
          onRequestAllPermissions = { requestAllAssistantPermissions() },
          onToggleWakeService = { enabled -> setWakeForegroundService(enabled) },
          onReadPermissionStates = { buildPermissionStates() },
          onOpenSystemSpecialSetting = { kind ->
            when (kind) {
              "overlay" -> NexusDeviceController.openOverlaySettings(this)
              "accessibility" -> NexusDeviceController.openAccessibilitySettings(this)
              "assistant" -> NexusDeviceController.openDefaultAssistantSettings(this)
              "write_settings" -> NexusDeviceController.openWriteSettings(this)
            }
          }
        )
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (isAssistantLaunchIntent(intent)) {
      voiceManager.startListening()
    }
  }

  private fun isAssistantLaunchIntent(intent: Intent?): Boolean {
    if (intent == null) return false
    return intent.action == Intent.ACTION_ASSIST ||
      intent.action == "android.intent.action.VOICE_ASSIST" ||
      intent.action == Intent.ACTION_VOICE_COMMAND ||
      intent.getBooleanExtra("nexus_start_helper", false)
  }

  private fun requestAllAssistantPermissions() {
    try {
      val list = mutableListOf(
        Manifest.permission.RECORD_AUDIO,
        Manifest.permission.CALL_PHONE,
        Manifest.permission.READ_CONTACTS,
        Manifest.permission.SEND_SMS,
        Manifest.permission.CAMERA,
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.READ_CALENDAR,
        Manifest.permission.WRITE_CALENDAR
      )
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        list.add(Manifest.permission.BLUETOOTH_CONNECT)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        list.add(Manifest.permission.POST_NOTIFICATIONS)
      }
      permissionLauncher.launch(list.toTypedArray())
    } catch (_: Throwable) {}
  }

  private fun setWakeForegroundService(enabled: Boolean) {
    try {
      val serviceIntent = Intent(this, NexusWakeWordService::class.java)
      if (enabled) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          startForegroundService(serviceIntent)
        } else {
          startService(serviceIntent)
        }
      } else {
        serviceIntent.action = NexusWakeWordService.ACTION_STOP
        startService(serviceIntent)
      }
    } catch (_: Throwable) {}
  }

  private fun isPermGranted(perm: String): Boolean {
    return try {
      ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
      false
    }
  }

  private fun buildPermissionStates(): List<PermissionStatusItem> {
    val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      Settings.canDrawOverlays(this)
    } else true
    val writeSettingsGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      Settings.System.canWrite(this)
    } else true

    return listOf(
      PermissionStatusItem("mic", "Microphone & Wake Voices", "Hear 1–4 wake phrases", isPermGranted(Manifest.permission.RECORD_AUDIO)),
      PermissionStatusItem("phone", "Phone & Contacts", "Call contacts hands-free", isPermGranted(Manifest.permission.CALL_PHONE) && isPermGranted(Manifest.permission.READ_CONTACTS)),
      PermissionStatusItem("sms", "Messages (SMS)", "Send texts by voice", isPermGranted(Manifest.permission.SEND_SMS)),
      PermissionStatusItem("camera", "Camera & Vision", "Launch camera on command", isPermGranted(Manifest.permission.CAMERA)),
      PermissionStatusItem("location", "Location Services", "Context-aware actions", isPermGranted(Manifest.permission.ACCESS_FINE_LOCATION)),
      PermissionStatusItem("calendar", "Calendar & Alarms", "Manage schedules & timers", isPermGranted(Manifest.permission.WRITE_CALENDAR)),
      PermissionStatusItem("overlay", "Floating Helper Overlay", "Pop over any app like Bixby", overlayGranted),
      PermissionStatusItem("accessibility", "Accessibility Control", "Home, Back, Recents & app clicks", NexusAccessibilityService.isConnected()),
      PermissionStatusItem("write_settings", "Device Settings Control", "Adjust brightness & system prefs", writeSettingsGranted)
    )
  }

  override fun onDestroy() {
    super.onDestroy()
    try {
      voiceManager.destroy()
    } catch (_: Throwable) {}
  }
}
