package com.example.nexus.service

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale

class VoiceAssistantManager(private val context: Context) {
  private var tts: TextToSpeech? = null
  private var speechRecognizer: SpeechRecognizer? = null
  private var isTtsReady = false

  private val _isListening = MutableStateFlow(false)
  val isListening: StateFlow<Boolean> = _isListening.asStateFlow()

  private val _spokenText = MutableStateFlow("")
  val spokenText: StateFlow<String> = _spokenText.asStateFlow()

  private val _assistantResponse = MutableStateFlow("")
  val assistantResponse: StateFlow<String> = _assistantResponse.asStateFlow()

  private val _isSpeaking = MutableStateFlow(false)
  val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

  private val _soundWaveAmplitudes = MutableStateFlow(List(16) { 0.15f })
  val soundWaveAmplitudes: StateFlow<List<Float>> = _soundWaveAmplitudes.asStateFlow()

  init {
    initTTS()
    initRecognizer()
  }

  private fun initTTS() {
    tts = TextToSpeech(context) { status ->
      if (status == TextToSpeech.SUCCESS) {
        tts?.language = Locale.US
        tts?.setPitch(1.05f)
        tts?.setSpeechRate(1.02f)
        isTtsReady = true
      }
    }
  }

  private fun initRecognizer() {
    try {
      if (SpeechRecognizer.isRecognitionAvailable(context)) {
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
          setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
              _isListening.value = true
            }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {
              val norm = ((rmsdB + 2f) / 12f).coerceIn(0.1f, 1.0f)
              _soundWaveAmplitudes.value = List(16) { norm * (0.4f + (0.6f * Math.random().toFloat())) }
            }
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {
              _isListening.value = false
            }
            override fun onError(error: Int) {
              _isListening.value = false
            }
            override fun onResults(results: Bundle?) {
              _isListening.value = false
              val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              if (!matches.isNullOrEmpty()) {
                _spokenText.value = matches[0]
              }
            }
            override fun onPartialResults(partialResults: Bundle?) {
              val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              if (!matches.isNullOrEmpty()) {
                _spokenText.value = matches[0]
              }
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
        }
      }
    } catch (e: Exception) {
      speechRecognizer = null
    }
  }

  fun startListening(onResult: ((String) -> Unit)? = null) {
    _isListening.value = true
    _spokenText.value = ""
    try {
      if (speechRecognizer != null) {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        speechRecognizer?.startListening(intent)
      }
    } catch (e: Exception) {
      // Fallback
    }
  }

  fun stopListening() {
    _isListening.value = false
    try {
      speechRecognizer?.stopListening()
    } catch (e: Exception) {}
  }

  fun speak(text: String) {
    _assistantResponse.value = text
    if (isTtsReady && tts != null) {
      _isSpeaking.value = true
      tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "nexus_tts")
      // Reset speaking after approximate reading duration
      val durationMs = (text.length * 55L).coerceAtLeast(1500L)
      android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
        _isSpeaking.value = false
      }, durationMs)
    }
  }

  fun stopSpeaking() {
    tts?.stop()
    _isSpeaking.value = false
  }

  fun simulatePresetVoiceCommand(command: String) {
    _spokenText.value = command
  }

  fun destroy() {
    tts?.shutdown()
    speechRecognizer?.destroy()
  }
}
