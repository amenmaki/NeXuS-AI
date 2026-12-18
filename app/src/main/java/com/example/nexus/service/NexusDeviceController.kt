package com.example.nexus.service

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import java.util.Locale

object NexusDeviceController {

  fun executeSystemCommand(context: Context, rawCommand: String): Pair<Boolean, String> {
    val q = rawCommand.trim().lowercase(Locale.getDefault())
    return try {
      when {
        q.contains("go home") || q == "home" -> {
          val ok = NexusAccessibilityService.performGlobal(AccessibilityService.GLOBAL_ACTION_HOME)
          if (ok) true to "Returned to device Home screen."
          else {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
              addCategory(Intent.CATEGORY_HOME)
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(homeIntent)
            true to "Opened Home screen."
          }
        }
        q.contains("go back") || q == "back" -> {
          val ok = NexusAccessibilityService.performGlobal(AccessibilityService.GLOBAL_ACTION_BACK)
          if (ok) true to "Navigated back."
          else false to "Enable NeXuS Accessibility permission for system Back navigation."
        }
        q.contains("recent") -> {
          val ok = NexusAccessibilityService.performGlobal(AccessibilityService.GLOBAL_ACTION_RECENTS)
          if (ok) true to "Opened recent apps."
          else false to "Enable NeXuS Accessibility permission for Recents control."
        }
        q.contains("notification") -> {
          val ok = NexusAccessibilityService.performGlobal(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
          if (ok) true to "Opened notification shade."
          else false to "Enable NeXuS Accessibility permission to open Notifications."
        }
        q.contains("wifi") || q.contains("wi-fi") -> {
          val intent = Intent(Settings.ACTION_WIFI_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Opened Wi-Fi settings."
        }
        q.contains("bluetooth") -> {
          val intent = Intent(Settings.ACTION_BLUETOOTH_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Opened Bluetooth settings."
        }
        q.contains("assistant setting") || q.contains("default assistant") || q.contains("bixby") -> {
          val intent = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Opened Default Digital Assistant settings so you can choose NeXuS."
        }
        q.contains("setting") -> {
          val intent = Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Opened Device Settings."
        }
        q.contains("camera") || q.contains("take photo") -> {
          val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Launched device Camera."
        }
        q.contains("alarm") -> {
          val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_MESSAGE, "NeXuS Reminder")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(intent)
          true to "Opened Alarm setup."
        }
        q.startsWith("call ") -> {
          val target = rawCommand.substringAfter("call ", "").trim()
          val dialUri = Uri.parse("tel:${Uri.encode(target)}")
          val intent = Intent(Intent.ACTION_DIAL, dialUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
          true to "Opened phone dialer for $target."
        }
        q.startsWith("open ") || q.startsWith("launch ") -> {
          val appQuery = rawCommand.replace(Regex("(?i)^(open|launch)\\s+"), "").trim()
          launchInstalledAppByName(context, appQuery)
        }
        else -> false to ""
      }
    } catch (e: Throwable) {
      false to "Could not execute system action: ${e.message ?: "Permission needed"}"
    }
  }

  fun launchInstalledAppByName(context: Context, appQuery: String): Pair<Boolean, String> {
    if (appQuery.isBlank()) return false to "Say an app name after Open."
    return try {
      val pm = context.packageManager
      val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getInstalledApplications(0)
      }
      val normalizedQuery = appQuery.lowercase(Locale.getDefault())
      val match = packages.firstOrNull { info ->
        val label = pm.getApplicationLabel(info).toString().lowercase(Locale.getDefault())
        label == normalizedQuery || label.contains(normalizedQuery)
      }
      if (match != null) {
        val launchIntent = pm.getLaunchIntentForPackage(match.packageName)
        if (launchIntent != null) {
          launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(launchIntent)
          val label = pm.getApplicationLabel(match).toString()
          return true to "Launched $label."
        }
      }
      false to "App '$appQuery' was not found on this device."
    } catch (e: Throwable) {
      false to "App launch unavailable: ${e.message ?: "Check package visibility permission"}"
    }
  }

  fun openOverlaySettings(context: Context) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val intent = Intent(
          Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
          Uri.parse("package:${context.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
      }
    } catch (_: Throwable) {}
  }

  fun openAccessibilitySettings(context: Context) {
    try {
      context.startActivity(
        Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    } catch (_: Throwable) {}
  }

  fun openWriteSettings(context: Context) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        context.startActivity(
          Intent(
            Settings.ACTION_MANAGE_WRITE_SETTINGS,
            Uri.parse("package:${context.packageName}")
          ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    } catch (_: Throwable) {}
  }

  fun openDefaultAssistantSettings(context: Context) {
    try {
      context.startActivity(
        Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    } catch (_: Throwable) {
      try {
        context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (_: Throwable) {}
    }
  }
}
