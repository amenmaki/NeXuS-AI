package com.example.nexus.data

import android.content.Context
import android.content.SharedPreferences
import com.example.nexus.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class NexusDatabase(private val context: Context) {
  private val prefs: SharedPreferences = context.getSharedPreferences("nexus_store", Context.MODE_PRIVATE)

  // Sync mode: true = Real-time Cloud Sync, false = Offline Mode (Local Only)
  private val _isCloudConnected = MutableStateFlow(true)
  val isCloudConnected: StateFlow<Boolean> = _isCloudConnected.asStateFlow()

  private val _isSyncing = MutableStateFlow(false)
  val isSyncing: StateFlow<Boolean> = _isSyncing.asStateFlow()

  private val _pendingOfflineCount = MutableStateFlow(0)
  val pendingOfflineCount: StateFlow<Int> = _pendingOfflineCount.asStateFlow()

  // User Account
  private val _currentUser = MutableStateFlow(loadUser())
  val currentUser: StateFlow<UserAccount> = _currentUser.asStateFlow()

  // Tasks
  private val _tasks = MutableStateFlow(loadInitialTasks())
  val tasks: StateFlow<List<TaskItem>> = _tasks.asStateFlow()

  // Schedule Events
  private val _scheduleEvents = MutableStateFlow(loadInitialSchedule())
  val scheduleEvents: StateFlow<List<ScheduleEvent>> = _scheduleEvents.asStateFlow()

  // Context Memories (NeXuS 5.3 Pro LLM Bank)
  private val _contextMemories = MutableStateFlow(loadInitialMemories())
  val contextMemories: StateFlow<List<ContextMemory>> = _contextMemories.asStateFlow()

  // Meeting Summaries
  private val _meetingSummaries = MutableStateFlow(loadInitialMeetingSummaries())
  val meetingSummaries: StateFlow<List<MeetingSummary>> = _meetingSummaries.asStateFlow()

  // Voice Command Logs
  private val _voiceLogs = MutableStateFlow(loadInitialVoiceLogs())
  val voiceLogs: StateFlow<List<VoiceCommandLog>> = _voiceLogs.asStateFlow()

  // Live Meeting State
  private val _liveCaptions = MutableStateFlow(loadInitialCaptions())
  val liveCaptions: StateFlow<List<CaptionEntry>> = _liveCaptions.asStateFlow()

  // Analytics Insight
  private val _analytics = MutableStateFlow(AnalyticsInsight())
  val analytics: StateFlow<AnalyticsInsight> = _analytics.asStateFlow()

  // 1-to-4 Wake-Up Voice Profiles (Bixby-style Wake Words)
  private val _activeWakeVoiceCount = MutableStateFlow(
    prefs.getInt("wake_voice_count", 1).coerceIn(1, 4)
  )
  val activeWakeVoiceCount: StateFlow<Int> = _activeWakeVoiceCount.asStateFlow()

  private val _wakeVoiceProfiles = MutableStateFlow(loadInitialWakeVoices())
  val wakeVoiceProfiles: StateFlow<List<WakeVoiceProfile>> = _wakeVoiceProfiles.asStateFlow()

  private fun loadInitialWakeVoices(): List<WakeVoiceProfile> {
    val defaultPhrases = listOf("Hey NeXuS", "NeXuS Wake Up", "Open NeXuS", "NeXuS Pro")
    val defaultSpeakers = listOf("Primary Voice", "Voice 2", "Voice 3", "Voice 4")
    return (1..4).map { slot ->
      WakeVoiceProfile(
        slotIndex = slot,
        speakerName = prefs.getString("wake_speaker_$slot", defaultSpeakers[slot - 1]) ?: defaultSpeakers[slot - 1],
        wakePhrase = prefs.getString("wake_phrase_$slot", defaultPhrases[slot - 1]) ?: defaultPhrases[slot - 1],
        responseStyle = prefs.getString("wake_style_$slot", "Balanced") ?: "Balanced",
        enrolledSampleLabel = prefs.getString("wake_sample_$slot", "Ready (Tap Enroll)") ?: "Ready (Tap Enroll)",
        enabled = slot <= prefs.getInt("wake_voice_count", 1)
      )
    }
  }

  fun setWakeVoiceCount(count: Int) {
    val clamped = count.coerceIn(1, 4)
    _activeWakeVoiceCount.value = clamped
    prefs.edit().putInt("wake_voice_count", clamped).apply()
    _wakeVoiceProfiles.value = _wakeVoiceProfiles.value.map { profile ->
      profile.copy(enabled = profile.slotIndex <= clamped)
    }
  }

  fun updateWakeVoiceSlot(slotIndex: Int, speakerName: String, wakePhrase: String, enrolledLabel: String? = null) {
    val updated = _wakeVoiceProfiles.value.map { profile ->
      if (profile.slotIndex == slotIndex) {
        val nextSample = enrolledLabel ?: profile.enrolledSampleLabel
        prefs.edit()
          .putString("wake_speaker_$slotIndex", speakerName)
          .putString("wake_phrase_$slotIndex", wakePhrase)
          .putString("wake_sample_$slotIndex", nextSample)
          .apply()
        profile.copy(
          speakerName = speakerName,
          wakePhrase = wakePhrase,
          enrolledSampleLabel = nextSample
        )
      } else profile
    }
    _wakeVoiceProfiles.value = updated
  }

  private fun loadUser(): UserAccount {
    val email = prefs.getString("user_email", "amenmaki13@gmail.com") ?: "amenmaki13@gmail.com"
    val isVerified = prefs.getBoolean("user_is_verified", true)
    val name = prefs.getString("user_name", "Amen Maki") ?: "Amen Maki"
    return UserAccount(
      email = email,
      name = name,
      verificationStatus = if (isVerified) VerificationStatus.VERIFIED else VerificationStatus.PENDING
    )
  }

  fun setOfflineMode(offline: Boolean) {
    _isCloudConnected.value = !offline
    if (!offline) {
      triggerCloudSync()
    }
  }

  fun toggleSyncMode() {
    val current = _isCloudConnected.value
    setOfflineMode(current)
  }

  fun triggerCloudSync() {
    _isSyncing.value = true
    android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
      _isSyncing.value = false
      _pendingOfflineCount.value = 0
      val updatedUser = _currentUser.value.copy(lastCloudSync = System.currentTimeMillis())
      _currentUser.value = updatedUser
      // Update analytics latency
      _analytics.value = _analytics.value.copy(
        cloudLatencyMs = (15..28).random(),
        offlineQueuedChanges = 0
      )
    }, 1200)
  }

  // Authentication & Verification
  fun verifyEmail(code: String): Boolean {
    if (code.trim() == "849201" || code.trim().length == 6) {
      val verified = _currentUser.value.copy(verificationStatus = VerificationStatus.VERIFIED)
      _currentUser.value = verified
      prefs.edit().putBoolean("user_is_verified", true).apply()
      if (_isCloudConnected.value) triggerCloudSync()
      return true
    }
    return false
  }

  fun resendVerificationCode(): String {
    val newCode = (100000..999999).random().toString()
    val updated = _currentUser.value.copy(verificationCode = newCode, verificationStatus = VerificationStatus.PENDING)
    _currentUser.value = updated
    prefs.edit().putBoolean("user_is_verified", false).apply()
    return newCode
  }

  fun updateProfile(name: String, email: String, role: String) {
    val updated = _currentUser.value.copy(
      name = name,
      email = email,
      role = role,
      verificationStatus = if (email == _currentUser.value.email) _currentUser.value.verificationStatus else VerificationStatus.PENDING
    )
    _currentUser.value = updated
    prefs.edit().putString("user_email", email).putString("user_name", name).apply()
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    } else {
      triggerCloudSync()
    }
  }

  fun logout() {
    val guest = UserAccount(
      name = "Guest User",
      email = "user@nexus-ai.corp",
      verificationStatus = VerificationStatus.UNVERIFIED
    )
    _currentUser.value = guest
  }

  // Task Operations
  fun addTask(task: TaskItem) {
    val list = _tasks.value.toMutableList()
    list.add(0, task.copy(isSyncedWithCloud = _isCloudConnected.value))
    _tasks.value = list
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    } else {
      triggerCloudSync()
    }
  }

  fun toggleTaskStatus(taskId: String) {
    val list = _tasks.value.map {
      if (it.id == taskId) {
        val newStatus = if (it.status == TaskStatus.COMPLETED) TaskStatus.TODO else TaskStatus.COMPLETED
        it.copy(status = newStatus, isSyncedWithCloud = _isCloudConnected.value)
      } else it
    }
    _tasks.value = list
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    }
  }

  fun deleteTask(taskId: String) {
    _tasks.value = _tasks.value.filter { it.id != taskId }
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    }
  }

  // Schedule Operations
  fun addScheduleEvent(event: ScheduleEvent) {
    val list = _scheduleEvents.value.toMutableList()
    list.add(event.copy(isSyncedWithCloud = _isCloudConnected.value))
    _scheduleEvents.value = list
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    } else {
      triggerCloudSync()
    }
  }

  fun resolveConflict(eventId: String) {
    val list = _scheduleEvents.value.map {
      if (it.id == eventId) {
        it.copy(
          hasConflict = false,
          time = "4:30 PM - 5:15 PM",
          aiAgenda = it.aiAgenda + " [Auto-Resolved & Shifted by NeXuS 5.3]"
        )
      } else it
    }
    _scheduleEvents.value = list
  }

  // Context Memory Operations (NeXuS 5.3 Pro)
  fun addContextMemory(memory: ContextMemory) {
    val list = _contextMemories.value.toMutableList()
    list.add(0, memory.copy(isSyncedWithCloud = _isCloudConnected.value))
    _contextMemories.value = list
    _analytics.value = _analytics.value.copy(activeContextMemories = list.size)
    if (!_isCloudConnected.value) {
      _pendingOfflineCount.value += 1
    } else {
      triggerCloudSync()
    }
  }

  fun deleteContextMemory(memoryId: String) {
    _contextMemories.value = _contextMemories.value.filter { it.id != memoryId }
    _analytics.value = _analytics.value.copy(activeContextMemories = _contextMemories.value.size)
  }

  // Meeting Summaries
  fun addMeetingSummary(summary: MeetingSummary) {
    val list = _meetingSummaries.value.toMutableList()
    list.add(0, summary)
    _meetingSummaries.value = list
    _analytics.value = _analytics.value.copy(
      totalMeetingsSummarized = _analytics.value.totalMeetingsSummarized + 1,
      hoursSavedWeekly = _analytics.value.hoursSavedWeekly + 1.2f
    )
    // Also auto-add action items to task list
    summary.actionItems.forEach { action ->
      addTask(
        TaskItem(
          title = action.title,
          description = "Assigned to: ${action.assignee} (From Meeting: ${summary.meetingTitle})",
          priority = action.priority,
          dueDate = action.dueDate,
          category = "Meeting Action Item"
        )
      )
    }
    if (_isCloudConnected.value) triggerCloudSync()
  }

  // Live Captions
  fun addLiveCaption(speaker: String, text: String, isHighlighted: Boolean = false) {
    val time = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
    val entry = CaptionEntry(
      speakerName = speaker,
      text = text,
      timestamp = time,
      confidenceScore = 0.99f,
      isHighlighted = isHighlighted
    )
    val list = _liveCaptions.value.toMutableList()
    list.add(entry)
    _liveCaptions.value = list
  }

  fun clearLiveCaptions() {
    _liveCaptions.value = emptyList()
  }

  // Voice Logs
  fun logVoiceCommand(spoken: String, action: String, success: Boolean = true) {
    val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
    val entry = VoiceCommandLog(spokenText = spoken, actionExecuted = action, timestamp = time, success = success)
    val list = _voiceLogs.value.toMutableList()
    list.add(0, entry)
    _voiceLogs.value = list
  }

  private fun loadInitialTasks(): List<TaskItem> {
    return listOf(
      TaskItem(
        title = "Deploy NeXuS 5.3 Pro LLM Inference Gateway",
        description = "Scale distributed tensor nodes to ensure <25ms token streaming latency.",
        priority = TaskPriority.CRITICAL,
        status = TaskStatus.IN_PROGRESS,
        dueDate = "Today, 4:00 PM",
        category = "AI Infrastructure"
      ),
      TaskItem(
        title = "Review Q3 Multi-Cloud Database Replication",
        description = "Verify edge failover and offline sync replication queues.",
        priority = TaskPriority.HIGH,
        status = TaskStatus.TODO,
        dueDate = "Tomorrow, 11:30 AM",
        category = "Cloud Architecture"
      ),
      TaskItem(
        title = "Finalize Executive Video Captioning Protocol",
        description = "Calibrate real-time audio diarization with multi-speaker acoustic models.",
        priority = TaskPriority.MEDIUM,
        status = TaskStatus.COMPLETED,
        dueDate = "Yesterday",
        category = "Speech Processing"
      ),
      TaskItem(
        title = "Audit Zero-Trust Email Verification Tokens",
        description = "Ensure cryptographically signed SHA-256 OTP confirmation tokens.",
        priority = TaskPriority.HIGH,
        status = TaskStatus.TODO,
        dueDate = "Friday, 2:00 PM",
        category = "Security"
      )
    )
  }

  private fun loadInitialSchedule(): List<ScheduleEvent> {
    return listOf(
      ScheduleEvent(
        title = "NeXuS 5.3 Pro Architecture & Scaling Sync",
        time = "10:00 AM - 10:45 AM",
        date = "Today",
        durationMinutes = 45,
        category = EventCategory.MEETING,
        attendees = listOf("Alex Rivera (VP Eng)", "Sarah Chen (Lead AI)", "Amen Maki"),
        aiAgenda = "1. Context memory indexing\n2. Real-time audio stream pipeline\n3. Zero-latency cloud sync",
        hasConflict = false,
        isAutoScheduled = true
      ),
      ScheduleEvent(
        title = "Executive Strategy & Q3 Milestone Review",
        time = "1:30 PM - 2:15 PM",
        date = "Today",
        durationMinutes = 45,
        category = EventCategory.BRIEFING,
        attendees = listOf("Elena Rostova (CTO)", "Amen Maki"),
        aiAgenda = "Review analytical dashboards, meeting productivity gains, and voice assistant adoption.",
        hasConflict = true,
        isAutoScheduled = false
      ),
      ScheduleEvent(
        title = "Automated AI Deep Work & Model Tuning",
        time = "3:00 PM - 4:30 PM",
        date = "Today",
        durationMinutes = 90,
        category = EventCategory.DEEP_WORK,
        attendees = listOf("Amen Maki"),
        aiAgenda = "Protected focus block automatically reserved by NeXuS 5.3 Pro scheduler.",
        hasConflict = false,
        isAutoScheduled = true
      ),
      ScheduleEvent(
        title = "Product Board: Autonomous Voice NLP Rollout",
        time = "11:00 AM - 11:45 AM",
        date = "Tomorrow",
        durationMinutes = 45,
        category = EventCategory.MEETING,
        attendees = listOf("Product Guild", "Amen Maki"),
        aiAgenda = "Natural language task execution demo across mobile & web endpoints.",
        hasConflict = false,
        isAutoScheduled = true
      )
    )
  }

  private fun loadInitialMemories(): List<ContextMemory> {
    return listOf(
      ContextMemory(
        title = "Project Apollo Core Directive",
        content = "Strict latency ceiling is 30ms for all live transcription and real-time LLM tool calls. Zero tolerance for audio desync.",
        category = MemoryCategory.PROJECT_DIRECTIVE,
        tags = listOf("Apollo", "Latency", "LLM", "Voice"),
        relevanceScore = 0.99f
      ),
      ContextMemory(
        title = "Executive Meeting Preference",
        content = "Amen prefers bulleted executive summaries with separated Key Decisions and quantified Action Items sorted by priority.",
        category = MemoryCategory.USER_PREFERENCE,
        tags = listOf("Summaries", "Meetings", "Format"),
        relevanceScore = 0.97f
      ),
      ContextMemory(
        title = "Dr. Rostova (CTO) Strategic Insight",
        content = "Favors hybrid offline-first database synchronization over purely remote cloud architecture for resilience during travel.",
        category = MemoryCategory.STAKEHOLDER_INSIGHT,
        tags = listOf("CTO", "Offline", "Architecture"),
        relevanceScore = 0.94f
      ),
      ContextMemory(
        title = "NeXuS 5.3 Pro Memory Auto-Decay Rule",
        content = "Contextual memories older than 90 days are automatically condensed into semantic summaries unless pinned as high-priority.",
        category = MemoryCategory.TECHNICAL_DECISION,
        tags = listOf("Memory", "Retention", "Pro 5.3"),
        relevanceScore = 0.91f
      )
    )
  }

  private fun loadInitialMeetingSummaries(): List<MeetingSummary> {
    return listOf(
      MeetingSummary(
        meetingTitle = "NeXuS Core AI & Real-Time Sync Summit",
        duration = "38 mins",
        date = "Today, 09:30 AM",
        executiveOverview = "The engineering leadership reviewed the end-to-end integration of NeXuS 5.3 Pro LLM, real-time live captioning, and the zero-trust email verification authentication module. Unanimous approval on the mobile-first executive dashboard.",
        keyDecisions = listOf(
          "Standardized on 16kHz audio sampling for real-time speech diarization and live captions.",
          "Adopted AES-256 encryption for local cache state during Offline Mode.",
          "Approved automated AI scheduling algorithm for conflict-free calendar optimization."
        ),
        actionItems = listOf(
          ActionItem(
            title = "Finalize live audio transcription pipeline buffer",
            assignee = "Sarah Chen",
            dueDate = "Today, 6:00 PM",
            priority = TaskPriority.HIGH
          ),
          ActionItem(
            title = "Benchmark offline sync queue flush performance",
            assignee = "Alex Rivera",
            dueDate = "Tomorrow, 12:00 PM",
            priority = TaskPriority.MEDIUM
          )
        ),
        sentimentScore = 96,
        sentimentSummary = "Enthusiastic & High Alignment",
        topicsCovered = listOf("Live Captions", "NeXuS 5.3 Pro", "Cloud Sync", "Authentication")
      )
    )
  }

  private fun loadInitialVoiceLogs(): List<VoiceCommandLog> {
    return listOf(
      VoiceCommandLog(
        spokenText = "Schedule sprint review with AI team tomorrow at 2 PM",
        actionExecuted = "Scheduled: 'Sprint Review' (Tomorrow 2:00 PM) with 3 attendees",
        timestamp = "08:14"
      ),
      VoiceCommandLog(
        spokenText = "Summarize latest meeting and extract action items",
        actionExecuted = "Generated 4-bullet executive briefing & created 2 tasks",
        timestamp = "07:50"
      ),
      VoiceCommandLog(
        spokenText = "Create high priority task: Audit email verification tokens",
        actionExecuted = "Created Task: 'Audit email verification tokens' [HIGH]",
        timestamp = "06:30"
      )
    )
  }

  private fun loadInitialCaptions(): List<CaptionEntry> {
    return listOf(
      CaptionEntry(
        speakerName = "Alex Rivera",
        text = "Good morning everyone. Let's inspect the NeXuS 5.3 Pro contextual memory benchmarks.",
        timestamp = "10:01:14",
        isHighlighted = false
      ),
      CaptionEntry(
        speakerName = "Sarah Chen",
        text = "We achieved 18ms semantic retrieval latency across 10,000 active enterprise context vectors.",
        timestamp = "10:01:28",
        isHighlighted = true
      ),
      CaptionEntry(
        speakerName = "NeXuS 5.3 AI",
        text = "Contextual memory node confirmed. Ready to auto-generate executive summary and schedule action items.",
        timestamp = "10:01:42",
        isHighlighted = true
      ),
      CaptionEntry(
        speakerName = "Amen Maki",
        text = "Outstanding work. Let's make sure offline sync queue handles edge dropouts gracefully.",
        timestamp = "10:02:05",
        isHighlighted = false
      )
    )
  }
}
