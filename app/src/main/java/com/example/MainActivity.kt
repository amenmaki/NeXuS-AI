package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.example.nexus.data.NexusDatabase
import com.example.nexus.data.NexusLLMEngine
import com.example.nexus.service.VoiceAssistantManager
import com.example.nexus.ui.NexusMainApp
import com.example.ui.theme.MyApplicationTheme

class MainActivity : ComponentActivity() {
  private lateinit var database: NexusDatabase
  private lateinit var llmEngine: NexusLLMEngine
  private lateinit var voiceManager: VoiceAssistantManager

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()

    database = NexusDatabase(applicationContext)
    llmEngine = NexusLLMEngine(database)
    voiceManager = VoiceAssistantManager(applicationContext)

    setContent {
      MyApplicationTheme {
        NexusMainApp(
          database = database,
          llmEngine = llmEngine,
          voiceManager = voiceManager
        )
      }
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    voiceManager.destroy()
  }
}
