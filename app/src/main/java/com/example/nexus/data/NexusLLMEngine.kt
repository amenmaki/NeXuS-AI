package com.example.nexus.data

import android.content.Context
import com.example.nexus.model.*
import com.example.nexus.service.NexusDeviceController
import kotlinx.coroutines.delay
import java.util.Locale

class NexusLLMEngine(
  private val database: NexusDatabase,
  private val appContext: Context? = null
) {

  suspend fun processVoiceCommand(input: String): VoiceCommandResult {
    delay(250)
    val query = input.trim().lowercase(Locale.getDefault())

    // 1. Bixby-Style Device & App System Commands when running on Android
    if (appContext != null) {
      val (handled, deviceMsg) = NexusDeviceController.executeSystemCommand(appContext, input)
      if (handled) {
        database.logVoiceCommand(input, deviceMsg, true)
        return VoiceCommandResult(
          speechResponse = deviceMsg,
          actionDetails = deviceMsg,
          category = "DEVICE_CONTROL",
          success = true
        )
      }
      if (deviceMsg.isNotBlank() && (query.startsWith("open ") || query.startsWith("launch ") || query.contains("go back") || query.contains("recent") || query.contains("notification"))) {
        database.logVoiceCommand(input, deviceMsg, false)
        return VoiceCommandResult(
          speechResponse = deviceMsg,
          actionDetails = deviceMsg,
          category = "DEVICE_CONTROL",
          success = false
        )
      }
    }

    return when {
      query.contains("schedule") || query.contains("meeting") || query.contains("calendar") || query.contains("book") -> {
        val title = when {
          query.contains("sprint") -> "Sprint Planning & Alignment"
          query.contains("architecture") -> "NeXuS 5.3 Pro Architecture Review"
          query.contains("review") -> "Milestone & Architecture Review"
          query.contains("ai") -> "NeXuS AI Guild Sync"
          else -> "AI Strategy Session"
        }
        val time = if (query.contains("tomorrow")) "Tomorrow, 2:00 PM - 2:45 PM" else "Today, 4:00 PM - 4:45 PM"
        val event = ScheduleEvent(
          title = title,
          time = time,
          date = if (query.contains("tomorrow")) "Tomorrow" else "Today",
          durationMinutes = 45,
          category = EventCategory.MEETING,
          attendees = listOf("Amen Maki", "Engineering Team", "NeXuS 5.3 AI"),
          aiAgenda = "Auto-generated agenda based on active context memories and recent action items.",
          isAutoScheduled = true
        )
        database.addScheduleEvent(event)
        val msg = "Scheduled '$title' for $time with AI auto-agenda attached."
        database.logVoiceCommand(input, msg, true)
        VoiceCommandResult(
          speechResponse = "Done. I have scheduled $title for $time.",
          actionDetails = msg,
          category = "SCHEDULE",
          success = true
        )
      }

      query.contains("task") || query.contains("todo") || query.contains("remind") || query.contains("add") -> {
        val taskTitle = input.replace(Regex("(?i)(create task|add task|remind me to|add todo|new task|task)"), "").trim().ifEmpty {
          "Review NeXuS 5.3 telemetry"
        }
        val priority = if (query.contains("critical") || query.contains("urgent")) TaskPriority.CRITICAL
        else if (query.contains("high")) TaskPriority.HIGH
        else TaskPriority.MEDIUM

        val task = TaskItem(
          title = taskTitle.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.getDefault()) else it.toString() },
          description = "Created via NeXuS Voice Helper command.",
          priority = priority,
          dueDate = "Tomorrow, 5:00 PM",
          category = "Voice Created"
        )
        database.addTask(task)
        val msg = "Added ${priority.name} priority task: '${task.title}'"
        database.logVoiceCommand(input, msg, true)
        VoiceCommandResult(
          speechResponse = "Task created. Added ${task.title} to your active queue.",
          actionDetails = msg,
          category = "TASK",
          success = true
        )
      }

      query.contains("summarize") || query.contains("summary") || query.contains("meeting notes") -> {
        val summary = generateExecutiveSummaryFromLive(database.liveCaptions.value)
        database.addMeetingSummary(summary)
        val msg = "Generated Executive Summary for '${summary.meetingTitle}' with ${summary.actionItems.size} action items."
        database.logVoiceCommand(input, msg, true)
        VoiceCommandResult(
          speechResponse = "Summary generated. I have synthesized key decisions, sentiment, and auto-allocated action items.",
          actionDetails = msg,
          category = "SUMMARY",
          success = true
        )
      }

      query.contains("memory") || query.contains("context") || query.contains("remember") || query.contains("apollo") -> {
        val searchTag = if (query.contains("apollo")) "Apollo" else "Directive"
        val memories = database.contextMemories.value.filter { it.content.contains(searchTag, ignoreCase = true) || it.title.contains(searchTag, ignoreCase = true) }
        val top = memories.firstOrNull() ?: database.contextMemories.value.first()
        val speech = "Retrieved from NeXuS 5.3 Context Memory: ${top.title}. ${top.content}"
        database.logVoiceCommand(input, "Memory Query: Found ${top.title} (${(top.relevanceScore * 100).toInt()}% relevance)", true)
        VoiceCommandResult(
          speechResponse = speech,
          actionDetails = "Context match: ${top.title} - Score: ${(top.relevanceScore * 100).toInt()}%",
          category = "MEMORY",
          success = true
        )
      }

      query.contains("offline") || query.contains("sync") || query.contains("cloud") -> {
        val offline = query.contains("offline") || query.contains("disconnect")
        database.setOfflineMode(offline)
        val stateText = if (offline) "Offline Mode (Local Cache Active)" else "Live Cloud Sync Connected"
        val speech = "System updated to $stateText."
        database.logVoiceCommand(input, "Toggled sync mode to $stateText", true)
        VoiceCommandResult(
          speechResponse = speech,
          actionDetails = "Database State: $stateText",
          category = "SYNC",
          success = true
        )
      }

      else -> {
        val answer = "NeXuS Helper ready: Processed '${input.trim()}' across ${database.contextMemories.value.size} context memories."
        database.logVoiceCommand(input, "NeXuS Helper Command Handled", true)
        VoiceCommandResult(
          speechResponse = answer,
          actionDetails = "Processed by NeXuS Bixby Helper",
          category = "NLP_QUERY",
          success = true
        )
      }
    }
  }

  fun generateExecutiveSummaryFromLive(captions: List<CaptionEntry>): MeetingSummary {
    val title = "NeXuS Executive Video Conference"
    val duration = "${(24..45).random()} mins"
    val date = "Today, " + java.text.SimpleDateFormat("hh:mm a", Locale.getDefault()).format(java.util.Date())

    val overview = if (captions.isNotEmpty()) {
      "The meeting evaluated real-time caption diarization, NeXuS 5.3 Pro LLM contextual memory density, and multi-tier database replication. Team verified <20ms latency benchmarks and approved deployment to edge clusters."
    } else {
      "Comprehensive AI architecture sync focusing on zero-latency live captions, contextual memory bank synthesis, and offline-first queue resilience."
    }

    val decisions = listOf(
      "Approved 16kHz audio sampling rate for low-latency live speech recognition.",
      "Synchronized offline queue with local SQLite cache prior to cloud commit.",
      "Enabled auto-scheduling for high-priority tasks derived from live transcripts."
    )

    val actionItems = listOf(
      ActionItem(
        title = "Optimize audio stream buffer for live caption visualizer",
        assignee = "Sarah Chen",
        dueDate = "Tomorrow, 3:00 PM",
        priority = TaskPriority.HIGH
      ),
      ActionItem(
        title = "Conduct stress test on offline-to-cloud conflict resolution",
        assignee = "Alex Rivera",
        dueDate = "Thursday, 5:00 PM",
        priority = TaskPriority.MEDIUM
      ),
      ActionItem(
        title = "Review encrypted email verification token audit logs",
        assignee = "Amen Maki",
        dueDate = "Friday, 11:00 AM",
        priority = TaskPriority.CRITICAL
      )
    )

    return MeetingSummary(
      meetingTitle = title,
      duration = duration,
      date = date,
      executiveOverview = overview,
      keyDecisions = decisions,
      actionItems = actionItems,
      sentimentScore = (92..98).random(),
      sentimentSummary = "Highly Aligned, Collaborative & Productive",
      topicsCovered = listOf("Live Captions", "NeXuS 5.3 Pro", "Offline Database", "Email Auth", "Smart Scheduling")
    )
  }
}

data class VoiceCommandResult(
  val speechResponse: String,
  val actionDetails: String,
  val category: String,
  val success: Boolean
)
