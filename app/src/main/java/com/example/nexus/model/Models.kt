package com.example.nexus.model

import java.util.UUID

enum class VerificationStatus {
  VERIFIED,
  PENDING,
  UNVERIFIED
}

data class UserAccount(
  val id: String = UUID.randomUUID().toString(),
  val email: String = "amenmaki13@gmail.com",
  val name: String = "Amen Maki",
  val role: String = "Principal AI Architect",
  val avatarUrl: String = "",
  val verificationStatus: VerificationStatus = VerificationStatus.VERIFIED,
  val verificationCode: String = "849201",
  val is2FAEnabled: Boolean = true,
  val authToken: String = "nexus_sec_tok_" + System.currentTimeMillis(),
  val createdAt: Long = System.currentTimeMillis() - 86400000L * 14,
  val lastCloudSync: Long = System.currentTimeMillis()
)

data class Participant(
  val id: String,
  val name: String,
  val role: String,
  val isSpeaking: Boolean = false,
  val isMuted: Boolean = false,
  val isVideoOn: Boolean = true,
  val avatarColorHex: Long = 0xFF00E5FF
)

data class CaptionEntry(
  val id: String = UUID.randomUUID().toString(),
  val speakerName: String,
  val text: String,
  val timestamp: String,
  val confidenceScore: Float = 0.98f,
  val isHighlighted: Boolean = false
)

data class ActionItem(
  val id: String = UUID.randomUUID().toString(),
  val title: String,
  val assignee: String,
  val dueDate: String,
  val isCompleted: Boolean = false,
  val priority: TaskPriority = TaskPriority.HIGH
)

data class MeetingSummary(
  val id: String = UUID.randomUUID().toString(),
  val meetingTitle: String,
  val duration: String,
  val date: String,
  val executiveOverview: String,
  val keyDecisions: List<String>,
  val actionItems: List<ActionItem>,
  val sentimentScore: Int = 94,
  val sentimentSummary: String = "Highly Collaborative & Action-Oriented",
  val topicsCovered: List<String> = emptyList()
)

enum class TaskPriority {
  LOW, MEDIUM, HIGH, CRITICAL
}

enum class TaskStatus {
  TODO, IN_PROGRESS, COMPLETED
}

data class TaskItem(
  val id: String = UUID.randomUUID().toString(),
  val title: String,
  val description: String,
  val priority: TaskPriority = TaskPriority.MEDIUM,
  val status: TaskStatus = TaskStatus.TODO,
  val dueDate: String = "Tomorrow, 5:00 PM",
  val category: String = "Architecture",
  val isSyncedWithCloud: Boolean = true,
  val createdAt: Long = System.currentTimeMillis()
)

enum class EventCategory {
  MEETING, DEEP_WORK, AI_REVIEW, BRIEFING, DEADLINE
}

data class ScheduleEvent(
  val id: String = UUID.randomUUID().toString(),
  val title: String,
  val time: String,
  val date: String,
  val durationMinutes: Int = 45,
  val category: EventCategory = EventCategory.MEETING,
  val attendees: List<String> = emptyList(),
  val aiAgenda: String = "",
  val hasConflict: Boolean = false,
  val isAutoScheduled: Boolean = true,
  val isSyncedWithCloud: Boolean = true
)

enum class MemoryCategory {
  PROJECT_DIRECTIVE, USER_PREFERENCE, STAKEHOLDER_INSIGHT, STRATEGIC_GOAL, TECHNICAL_DECISION
}

data class ContextMemory(
  val id: String = UUID.randomUUID().toString(),
  val title: String,
  val content: String,
  val category: MemoryCategory = MemoryCategory.PROJECT_DIRECTIVE,
  val tags: List<String> = emptyList(),
  val relevanceScore: Float = 0.95f,
  val lastAccessed: String = "Just now",
  val isSyncedWithCloud: Boolean = true
)

data class VoiceCommandLog(
  val id: String = UUID.randomUUID().toString(),
  val spokenText: String,
  val actionExecuted: String,
  val timestamp: String,
  val success: Boolean = true
)

data class WakeVoiceProfile(
  val slotIndex: Int, // 1 to 4
  val speakerName: String,
  val wakePhrase: String,
  val responseStyle: String = "Balanced",
  val enrolledSampleLabel: String = "Not enrolled yet",
  val enabled: Boolean = true
)

data class PermissionStatusItem(
  val key: String,
  val title: String,
  val description: String,
  val granted: Boolean
)

data class AnalyticsInsight(
  val totalMeetingsSummarized: Int = 42,
  val hoursSavedWeekly: Float = 14.8f,
  val speechAccuracyRate: Float = 99.2f,
  val schedulingEfficiency: Float = 96.5f,
  val activeContextMemories: Int = 186,
  val cloudLatencyMs: Int = 22,
  val offlineQueuedChanges: Int = 0,
  val sentimentPositivePct: Int = 88,
  val weeklyProductivityTrend: List<Int> = listOf(68, 75, 82, 91, 88, 95, 98)
)
