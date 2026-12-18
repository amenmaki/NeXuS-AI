package com.example.nexus.service

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import androidx.core.content.ContextCompat
import com.example.nexus.model.WakeVoiceProfile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale

class VoiceAssistantManager(private val context: Context) {
  private var tts: TextToSpeech? = null
  private var speechRecognizer: SpeechRecognizer? = null
  private var isTtsReady = false
  private var wakeModeActive = false
  private var activeWakeProfiles: List<WakeVoiceProfile> = emptyList()
  private var onCommandCallback: ((String, WakeVoiceProfile?) -> Unit)? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  private val _isListening = MutableStateFlow(false)
  val isListening: StateFlow<Boolean> = _isListening.asStateFlow()

  private val _isWakeArmed = MutableStateFlow(false)
  val isWakeArmed: StateFlow<Boolean> = _isWakeArmed.asStateFlow()

  private val _lastMatchedVoiceSlot = MutableStateFlow<WakeVoiceProfile?>(null)
  val lastMatchedVoiceSlot: StateFlow<WakeVoiceProfile?> = _lastMatchedVoiceSlot.asStateFlow()

  private val _spokenText = MutableStateFlow("")
  val spokenText: StateFlow<String> = _spokenText.asStateFlow()

  private val _assistantResponse = MutableStateFlow("")
  val assistantResponse: StateFlow<String> = _assistantResponse.asStateFlow()

  private val _isSpeaking = MutableStateFlow(false)
  val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

  private val _soundWaveAmplitudes = MutableStateFlow(List(16) { 0.15f })
  val soundWaveAmplitudes: StateFlow<List<Float>> = _soundWaveAmplitudes.asStateFlow()

  init {
    // Safe lazy TTS init; never instantiate SpeechRecognizer until mic permission & UI ready
    mainHandler.post { initTTSSafe() }
  }

  private fun hasAudioPermission(): Boolean {
    return try {
      ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.RECORD_AUDIO
      ) == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
      false
    }
  }

  private fun initTTSSafe() {
    try {
      tts = TextToSpeech(context.applicationContext) { status ->
        if (status == TextToSpeech.SUCCESS) {
          try {
            tts?.language = Locale.US
            tts?.setPitch(1.03f)
            tts?.setSpeechRate(1.02f)
            isTtsReady = true
          } catch (_: Throwable) {}
        }
      }
    } catch (_: Throwable) {
      tts = null
      isTtsReady = false
    }
  }

  private fun ensureRecognizerSafe(): SpeechRecognizer? {
    if (speechRecognizer != null) return speechRecognizer
    if (!hasAudioPermission()) return null
    return try {
      if (!SpeechRecognizer.isRecognitionAvailable(context)) return null
      SpeechRecognizer.createSpeechRecognizer(context.applicationContext).apply {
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
            if (wakeModeActive) {
              scheduleWakeRearm()
            }
          }
          override fun onResults(results: Bundle?) {
            _isListening.value = false
            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            if (!matches.isNullOrEmpty()) {
              handleRecognizedPhrase(matches[0])
            } else if (wakeModeActive) {
              scheduleWakeRearm()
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
      }.also { speechRecognizer = it }
    } catch (_: Throwable) {
      speechRecognizer = null
      null
    }
  }

  private fun handleRecognizedPhrase(rawText: String) {
    val clean = rawText.trim()
    _spokenText.value = clean
    if (clean.isEmpty()) {
      if (wakeModeActive) scheduleWakeRearm()
      return
    }

    val matchedSlot = findMatchingWakeVoice(clean)
    if (wakeModeActive) {
      if (matchedSlot != null) {
        _lastMatchedVoiceSlot.value = matchedSlot
        val stripped = stripWakePhrase(clean, matchedSlot.wakePhrase)
        if (stripped.isNotBlank()) {
          onCommandCallback?.invoke(stripped, matchedSlot)
        } else {
          speak("Yes ${matchedSlot.speakerName}, I am listening.")
        }
      } else {
        // Direct command spoken while listening
        onCommandCallback?.invoke(clean, null)
      }
      scheduleWakeRearm(delayMs = 1400L)
    } else {
      onCommandCallback?.invoke(clean, matchedSlot)
    }
  }

  private fun findMatchingWakeVoice(transcript: String): WakeVoiceProfile? {
    val lower = transcript.lowercase(Locale.getDefault())
    return activeWakeProfiles.firstOrNull { slot ->
      if (!slot.enabled) return@firstOrNull false
      val phrase = slot.wakePhrase.trim().lowercase(Locale.getDefault())
      phrase.isNotEmpty() && (lower.contains(phrase) || (phrase.contains("nexus") && lower.contains("nexis")))
    }
  }

  private fun stripWakePhrase(transcript: String, wakePhrase: String): String {
    if (wakePhrase.isBlank()) return transcript
    val escaped = Regex.escape(wakePhrase.trim())
    return transcript.replace(Regex("(?i)$escaped"), "").trim(' ', ',', '.', '!')
  }

  private fun scheduleWakeRearm(delayMs: Long = 700L) {
    mainHandler.postDelayed({
      if (wakeModeActive && !_isSpeaking.value) {
        startListeningInternal()
      }
    }, delayMs)
  }

  fun configureWakeVoices(
    profiles: List<WakeVoiceProfile>,
    onCommand: (String, WakeVoiceProfile?) -> Unit
  ) {
    activeWakeProfiles = profiles.take(4)
    onCommandCallback = onCommand
  }

  fun setWakeListeningEnabled(enabled: Boolean) {
    wakeModeActive = enabled
    _isWakeArmed.value = enabled
    if (enabled) {
      startListening()
    } else {
      stopListening()
    }
  }

  fun startListening(onResult: ((String) -> Unit)? = null) {
    if (!hasAudioPermission()) {
      _assistantResponse.value = "Grant Microphone permission to use NeXuS Voice Helper."
      _isListening.value = false
      return
    }
    if (onResult != null) {
      onCommandCallback = { text, _ -> onResult(text) }
    }
    startListeningInternal()
  }

  private fun startListeningInternal() {
    mainHandler.post {
      try {
        val rec = ensureRecognizerSafe() ?: run {
          _isListening.value = false
          return@post
        }
        _isListening.value = true
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        rec.startListening(intent)
      } catch (_: Throwable) {
        _isListening.value = false
      }
    }
  }

  fun stopListening() {
    _isListening.value = false
    mainHandler.post {
      try {
        speechRecognizer?.stopListening()
      } catch (_: Throwable) {}
    }
  }

  fun speak(text: String) {
    _assistantResponse.value = text
    try {
      if (isTtsReady && tts != null) {
        _isSpeaking.value = true
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "nexus_tts")
        val durationMs = (text.length * 55L).coerceAtLeast(1500L)
        mainHandler.postDelayed({
          _isSpeaking.value = false
          if (wakeModeActive) scheduleWakeRearm(350L)
        }, durationMs)
      }
    } catch (_: Throwable) {
      _isSpeaking.value = false
    }
  }

  fun stopSpeaking() {
    try {
      tts?.stop()
    } catch (_: Throwable) {}
    _isSpeaking.value = false
  }

  fun simulatePresetVoiceCommand(command: String) {
    _spokenText.value = command
  }

  fun destroy() {
    wakeModeActive = false
    mainHandler.removeCallbacksAndMessages(null)
    try {
      tts?.shutdown()
    } catch (_: Throwable) {}
    try {
      speechRecognizer?.destroy()
    } catch (_: Throwable) {}
  }
}
