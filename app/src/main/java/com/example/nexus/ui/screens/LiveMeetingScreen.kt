package com.example.nexus.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.data.NexusDatabase
import com.example.nexus.data.NexusLLMEngine
import com.example.nexus.model.*
import com.example.nexus.service.VoiceAssistantManager
import com.example.nexus.ui.components.*
import com.example.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun LiveMeetingScreen(
  database: NexusDatabase,
  llmEngine: NexusLLMEngine,
  voiceManager: VoiceAssistantManager
) {
  val captions by database.liveCaptions.collectAsState()
  val summaries by database.meetingSummaries.collectAsState()
  val isListening by voiceManager.isListening.collectAsState()
  val amplitudes by voiceManager.soundWaveAmplitudes.collectAsState()
  val coroutineScope = rememberCoroutineScope()
  val listState = rememberLazyListState()

  var selectedTab by remember { mutableStateOf(0) } // 0: Live Video & Captions, 1: Audio Summaries
  var isMeetingActive by remember { mutableStateOf(true) }
  var isMicMuted by remember { mutableStateOf(false) }
  var isCameraOn by remember { mutableStateOf(true) }
  var isGeneratingSummary by remember { mutableStateOf(false) }
  var showGeneratedSummaryDialog by remember { mutableStateOf<MeetingSummary?>(null) }

  // Simulated live speaker rotation
  val participants = remember {
    listOf(
      Participant("1", "Alex Rivera", "VP Engineering", isSpeaking = true, avatarColorHex = 0xFF6366F1),
      Participant("2", "Sarah Chen", "Lead AI Architect", isSpeaking = false, avatarColorHex = 0xFF8B5CF6),
      Participant("3", "NeXuS 5.3 Pro", "AI Executive Copilot", isSpeaking = false, avatarColorHex = 0xFF10B981),
      Participant("4", "Amen Maki (You)", "Principal Architect", isSpeaking = false, avatarColorHex = 0xFFF59E0B)
    )
  }

  // Auto-scroll captions
  LaunchedEffect(captions.size) {
    if (captions.isNotEmpty()) {
      listState.animateScrollToItem(captions.size - 1)
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(NexusBackground)
      .padding(horizontal = 16.dp)
  ) {
    // Mode Switcher Tabs
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(vertical = 8.dp)
        .clip(RoundedCornerShape(12.dp))
        .background(NexusSurface)
        .border(1.dp, NexusCardBorder, RoundedCornerShape(12.dp))
        .padding(4.dp)
    ) {
      Box(
        modifier = Modifier
          .weight(1f)
          .clip(RoundedCornerShape(8.dp))
          .background(if (selectedTab == 0) NexusSurfaceVariant else Color.Transparent)
          .clickable { selectedTab = 0 }
          .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            imageVector = Icons.Default.Videocam,
            contentDescription = null,
            tint = if (selectedTab == 0) NexusIndigoLight else NexusTextMuted,
            modifier = Modifier.size(16.dp)
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "Live Video & Captions",
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedTab == 0) NexusTextPrimary else NexusTextMuted
          )
        }
      }

      Box(
        modifier = Modifier
          .weight(1f)
          .clip(RoundedCornerShape(8.dp))
          .background(if (selectedTab == 1) NexusSurfaceVariant else Color.Transparent)
          .clickable { selectedTab = 1 }
          .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            imageVector = Icons.Default.Summarize,
            contentDescription = null,
            tint = if (selectedTab == 1) NexusIndigoLight else NexusTextMuted,
            modifier = Modifier.size(16.dp)
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "Audio Summaries (${summaries.size})",
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedTab == 1) NexusTextPrimary else NexusTextMuted
          )
        }
      }
    }

    if (selectedTab == 0) {
      // LIVE MEETING & CAPTIONS VIEW
      LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(bottom = 90.dp)
      ) {
        // Video Stage & Participants Grid
        item {
          NexusCard(
            borderColor = if (isMeetingActive) NexusCardBorder else NexusCardBorder
          ) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                  modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(if (isMeetingActive) NexusRose else NexusTextMuted)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                  text = if (isMeetingActive) "LIVE MEETING IN PROGRESS" else "MEETING PAUSED",
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Bold,
                  color = if (isMeetingActive) NexusRose else NexusTextMuted,
                  letterSpacing = 0.5.sp
                )
              }
              Text(
                text = "4 Participants • 16kHz HD",
                fontSize = 11.sp,
                color = NexusTextSecondary
              )
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Multi-Participant Video Tiles Grid
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              participants.take(2).forEach { p ->
                ParticipantTile(participant = p, modifier = Modifier.weight(1f))
              }
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              participants.drop(2).forEach { p ->
                ParticipantTile(participant = p, modifier = Modifier.weight(1f))
              }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // SoundWave during active speech
            SoundWaveVisualizer(
              amplitudes = amplitudes,
              isActive = isMeetingActive && !isMicMuted,
              waveColor = NexusIndigo
            )

            Spacer(modifier = Modifier.height(10.dp))

            // Meeting Action Controls
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceEvenly,
              verticalAlignment = Alignment.CenterVertically
            ) {
              // Mute Toggle
              IconButton(
                onClick = { isMicMuted = !isMicMuted },
                modifier = Modifier
                  .size(42.dp)
                  .clip(RoundedCornerShape(10.dp))
                  .background(if (isMicMuted) NexusRose.copy(alpha = 0.15f) else NexusSurfaceVariant)
                  .border(1.dp, NexusCardBorder, RoundedCornerShape(10.dp))
              ) {
                Icon(
                  imageVector = if (isMicMuted) Icons.Default.MicOff else Icons.Default.Mic,
                  contentDescription = "Mute",
                  tint = if (isMicMuted) NexusRose else NexusIndigoLight
                )
              }

              // Camera Toggle
              IconButton(
                onClick = { isCameraOn = !isCameraOn },
                modifier = Modifier
                  .size(42.dp)
                  .clip(RoundedCornerShape(10.dp))
                  .background(if (!isCameraOn) NexusRose.copy(alpha = 0.15f) else NexusSurfaceVariant)
                  .border(1.dp, NexusCardBorder, RoundedCornerShape(10.dp))
              ) {
                Icon(
                  imageVector = if (isCameraOn) Icons.Default.Videocam else Icons.Default.VideocamOff,
                  contentDescription = "Camera",
                  tint = if (isCameraOn) NexusCyan else NexusRose
                )
              }

              // Speak Live Caption with Mic
              Button(
                onClick = {
                  if (isListening) {
                    voiceManager.stopListening()
                  } else {
                    voiceManager.startListening()
                    // Simulate speech insertion
                    coroutineScope.launch {
                      delay(2500)
                      database.addLiveCaption(
                        "Amen Maki (You)",
                        "I've configured the zero-trust email verification tokens and real-time offline queue.",
                        isHighlighted = true
                      )
                    }
                  }
                },
                colors = ButtonDefaults.buttonColors(
                  containerColor = if (isListening) NexusRose else NexusIndigo,
                  contentColor = Color.White
                ),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp)
              ) {
                Icon(
                  imageVector = if (isListening) Icons.Default.Stop else Icons.Default.RecordVoiceOver,
                  contentDescription = null,
                  modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                  text = if (isListening) "Listening..." else "Speak Live",
                  fontWeight = FontWeight.Bold,
                  fontSize = 12.sp
                )
              }

              // End / Summarize Meeting
              Button(
                onClick = {
                  isGeneratingSummary = true
                  coroutineScope.launch {
                    delay(1200)
                    val summary = llmEngine.generateExecutiveSummaryFromLive(captions)
                    database.addMeetingSummary(summary)
                    isGeneratingSummary = false
                    showGeneratedSummaryDialog = summary
                    selectedTab = 1
                  }
                },
                colors = ButtonDefaults.buttonColors(
                  containerColor = NexusIndigoDark,
                  contentColor = Color.White
                ),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp)
              ) {
                if (isGeneratingSummary) {
                  CircularProgressIndicator(
                    modifier = Modifier.size(14.dp),
                    color = Color.White,
                    strokeWidth = 2.dp
                  )
                } else {
                  Icon(
                    imageVector = Icons.Default.AutoAwesome,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                  )
                  Spacer(modifier = Modifier.width(6.dp))
                  Text(
                    text = "AI Summarize",
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp
                  )
                }
              }
            }
          }
        }

        // Live Captions Header & Stream
        item {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
          ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                imageVector = Icons.Default.Subtitles,
                contentDescription = null,
                tint = NexusIndigoLight,
                modifier = Modifier.size(18.dp)
              )
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = "REAL-TIME LIVE CAPTIONS",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = NexusTextMuted,
                letterSpacing = 1.sp
              )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
              Text(
                text = "Simulate Turn",
                fontSize = 11.sp,
                color = NexusIndigoLight,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clickable {
                  val sampleDialogs = listOf(
                    "Sarah Chen" to "The NeXuS 5.3 Pro LLM maintains context across past sprint transcripts.",
                    "Alex Rivera" to "We should ensure offline database commits trigger automated reconciliation.",
                    "NeXuS 5.3 AI" to "Action item logged: Benchmark conflict resolver with 100 concurrent writes.",
                    "Amen Maki" to "Approved. Let's package this for executive deployment."
                  )
                  val random = sampleDialogs.random()
                  database.addLiveCaption(random.first, random.second, isHighlighted = random.first.contains("NeXuS"))
                }
              )
              Text(
                text = "Clear",
                fontSize = 11.sp,
                color = NexusRose,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clickable { database.clearLiveCaptions() }
              )
            }
          }
        }

        // Caption Stream List
        items(captions) { item ->
          NexusCard(
            borderColor = if (item.isHighlighted) NexusIndigo.copy(alpha = 0.35f) else NexusCardBorder,
            modifier = Modifier.padding(vertical = 2.dp)
          ) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                  modifier = Modifier
                    .size(22.dp)
                    .clip(CircleShape)
                    .background(
                      if (item.speakerName.contains("NeXuS")) NexusIndigo
                      else if (item.speakerName.contains("Sarah")) NexusPurple
                      else if (item.speakerName.contains("Alex")) NexusCyan
                      else NexusAmber
                    ),
                  contentAlignment = Alignment.Center
                ) {
                  Text(
                    text = item.speakerName.firstOrNull()?.toString() ?: "S",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                  )
                }
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                  text = item.speakerName,
                  fontSize = 12.sp,
                  fontWeight = FontWeight.Bold,
                  color = if (item.speakerName.contains("NeXuS")) NexusIndigoLight else NexusTextPrimary
                )
              }
              Text(
                text = item.timestamp,
                fontSize = 10.sp,
                color = NexusTextMuted
              )
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
              text = item.text,
              fontSize = 13.sp,
              color = if (item.isHighlighted) NexusTextPrimary else NexusTextSecondary,
              lineHeight = 18.sp
            )
          }
        }
      }
    } else {
      // AUDIO SUMMARIES ARCHIVE & STUDIO
      LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(bottom = 90.dp, top = 8.dp)
      ) {
        item {
          NexusCard(
            borderColor = NexusCardBorder
          ) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Column {
                Text(
                  text = "NeXuS 5.3 Pro Audio Summarizer",
                  fontSize = 15.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusTextPrimary
                )
                Text(
                  text = "Deep semantic synthesis, key decisions & auto-task allocation",
                  fontSize = 11.sp,
                  color = NexusTextSecondary
                )
              }
              Box(
                modifier = Modifier
                  .clip(RoundedCornerShape(6.dp))
                  .background(NexusIndigo.copy(alpha = 0.15f))
                  .padding(horizontal = 8.dp, vertical = 4.dp)
              ) {
                Text("AI Studio", fontSize = 11.sp, color = NexusIndigoLight, fontWeight = FontWeight.Bold)
              }
            }
          }
        }

        items(summaries) { summary ->
          MeetingSummaryCard(summary = summary, database = database)
        }
      }
    }
  }
}

@Composable
fun ParticipantTile(participant: Participant, modifier: Modifier = Modifier) {
  Box(
    modifier = modifier
      .height(84.dp)
      .clip(RoundedCornerShape(12.dp))
      .background(NexusSurfaceVariant.copy(alpha = 0.5f))
      .border(
        width = 1.dp,
        color = if (participant.isSpeaking) NexusIndigo else NexusCardBorder,
        shape = RoundedCornerShape(12.dp)
      )
      .padding(10.dp)
  ) {
    Column(
      modifier = Modifier.fillMaxSize(),
      verticalArrangement = Arrangement.SpaceBetween
    ) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Box(
          modifier = Modifier
            .size(24.dp)
            .clip(CircleShape)
            .background(Color(participant.avatarColorHex)),
          contentAlignment = Alignment.Center
        ) {
          Text(
            text = participant.name.first().toString(),
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White
          )
        }

        if (participant.isSpeaking) {
          Box(
            modifier = Modifier
              .clip(RoundedCornerShape(4.dp))
              .background(NexusIndigo.copy(alpha = 0.2f))
              .padding(horizontal = 4.dp, vertical = 1.dp)
          ) {
            Text("Speaking", fontSize = 8.sp, color = NexusIndigoLight, fontWeight = FontWeight.Bold)
          }
        }
      }

      Column {
        Text(
          text = participant.name,
          fontSize = 11.sp,
          fontWeight = FontWeight.Bold,
          color = NexusTextPrimary,
          maxLines = 1
        )
        Text(
          text = participant.role,
          fontSize = 9.sp,
          color = NexusTextSecondary,
          maxLines = 1
        )
      }
    }
  }
}

@Composable
fun MeetingSummaryCard(summary: MeetingSummary, database: NexusDatabase) {
  var isExportedToMemory by remember { mutableStateOf(false) }

  NexusCard(
    borderColor = NexusCardBorder
  ) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text(
          text = summary.meetingTitle,
          fontSize = 15.sp,
          fontWeight = FontWeight.Bold,
          color = NexusTextPrimary
        )
        Text(
          text = "${summary.date} • ${summary.duration}",
          fontSize = 11.sp,
          color = NexusTextSecondary
        )
      }

      Box(
        modifier = Modifier
          .clip(RoundedCornerShape(20.dp))
          .background(NexusEmerald.copy(alpha = 0.12f))
          .padding(horizontal = 8.dp, vertical = 3.dp)
      ) {
        Text(
          text = "${summary.sentimentScore}% Positive",
          fontSize = 11.sp,
          fontWeight = FontWeight.Bold,
          color = NexusEmerald
        )
      }
    }

    Spacer(modifier = Modifier.height(10.dp))

    // Executive Overview
    Text(
      text = "Executive Overview",
      fontSize = 11.sp,
      fontWeight = FontWeight.Bold,
      color = NexusIndigoLight
    )
    Spacer(modifier = Modifier.height(4.dp))
    Text(
      text = summary.executiveOverview,
      fontSize = 12.sp,
      color = NexusTextSecondary,
      lineHeight = 17.sp
    )

    Spacer(modifier = Modifier.height(10.dp))

    // Key Decisions
    Text(
      text = "Key Decisions Made",
      fontSize = 11.sp,
      fontWeight = FontWeight.Bold,
      color = NexusTextPrimary
    )
    Spacer(modifier = Modifier.height(4.dp))
    summary.keyDecisions.forEach { decision ->
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(vertical = 2.dp),
        verticalAlignment = Alignment.Top
      ) {
        Text("• ", color = NexusIndigo, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(decision, fontSize = 12.sp, color = NexusTextPrimary)
      }
    }

    Spacer(modifier = Modifier.height(10.dp))

    // Action Items Auto-Scheduled
    Text(
      text = "Action Items (${summary.actionItems.size})",
      fontSize = 11.sp,
      fontWeight = FontWeight.Bold,
      color = NexusIndigoLight
    )
    Spacer(modifier = Modifier.height(4.dp))
    summary.actionItems.forEach { action ->
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .clip(RoundedCornerShape(8.dp))
          .background(NexusSurfaceVariant.copy(alpha = 0.5f))
          .padding(8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(action.title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = NexusTextPrimary)
          Text("${action.assignee} • Due: ${action.dueDate}", fontSize = 10.sp, color = NexusTextSecondary)
        }
        PriorityBadge(priority = action.priority)
      }
      Spacer(modifier = Modifier.height(4.dp))
    }

    Spacer(modifier = Modifier.height(10.dp))

    // Action Buttons: Save to Context Memory & Export
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      Button(
        onClick = {
          database.addContextMemory(
            ContextMemory(
              title = "Meeting Takeaways: ${summary.meetingTitle}",
              content = "${summary.executiveOverview} Key Decisions: ${summary.keyDecisions.joinToString("; ")}",
              category = MemoryCategory.TECHNICAL_DECISION,
              tags = listOf("Meeting", "Executive", "Decisions"),
              relevanceScore = 0.98f
            )
          )
          isExportedToMemory = true
        },
        colors = ButtonDefaults.buttonColors(
          containerColor = if (isExportedToMemory) NexusEmerald.copy(alpha = 0.15f) else NexusIndigo,
          contentColor = if (isExportedToMemory) NexusEmerald else Color.White
        ),
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.weight(1f),
        contentPadding = PaddingValues(vertical = 8.dp)
      ) {
        Icon(
          imageVector = if (isExportedToMemory) Icons.Default.Check else Icons.Default.Psychology,
          contentDescription = null,
          modifier = Modifier.size(16.dp)
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
          text = if (isExportedToMemory) "Saved in NeXuS Memory" else "Save to Context Memory",
          fontSize = 11.sp,
          fontWeight = FontWeight.Bold
        )
      }
    }
  }
}
