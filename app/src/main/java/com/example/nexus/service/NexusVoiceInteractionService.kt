package com.example.nexus.service

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import com.example.MainActivity

class NexusVoiceInteractionService : VoiceInteractionService()

class NexusVoiceInteractionSessionService : VoiceInteractionSessionService() {
  override fun onNewSession(args: Bundle?): VoiceInteractionSession {
    return NexusVoiceInteractionSession(this)
  }
}

class NexusVoiceInteractionSession(context: Context) : VoiceInteractionSession(context) {
  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    try {
      val launch = Intent(context, MainActivity::class.java).apply {
        action = Intent.ACTION_ASSIST
        putExtra("nexus_start_helper", true)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      context.startActivity(launch)
    } catch (_: Throwable) {}
    finish()
  }
}
