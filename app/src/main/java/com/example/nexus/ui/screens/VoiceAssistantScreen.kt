package com.example.nexus.ui.screens

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.data.NexusDatabase
import com.example.nexus.data.NexusLLMEngine
import com.example.nexus.data.VoiceCommandResult
import com.example.nexus.model.*
import com.example.nexus.service.VoiceAssistantManager
import com.example.nexus.ui.components.*
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun VoiceAssistantScreen(
  database: NexusDatabase,
  llmEngine: NexusLLMEngine,
  voiceManager: VoiceAssistantManager,
  onRequestAllPermissions: () -> Unit = {},
  onToggleWakeService: (Boolean) -> Unit = {},
  onReadPermissionStates: () -> List<PermissionStatusItem> = { emptyList() },
  onOpenSystemSpecialSetting: (String) -> Unit = {}
) {
  val isListening by voiceManager.isListening.collectAsState()
  val isWakeArmed by voiceManager.isWakeArmed.collectAsState()
  val lastMatchedVoice by voiceManager.lastMatchedVoiceSlot.collectAsState()
  val isSpeaking by voiceManager.isSpeaking.collectAsState()
  val spokenText by voiceManager.spokenText.collectAsState()
  val assistantResponse by voiceManager.assistantResponse.collectAsState()
  val amplitudes by voiceManager.soundWaveAmplitudes.collectAsState()
  val memories by database.contextMemories.collectAsState()
  val voiceLogs by database.voiceLogs.collectAsState()
  val activeWakeCount by database.activeWakeVoiceCount.collectAsState()
  val wakeProfiles by database.wakeVoiceProfiles.collectAsState()
  val coroutineScope = rememberCoroutineScope()

  var selectedSubTab by remember { mutableStateOf(0) } // 0: Voice Helper, 1: Memory Bank, 2: Wake (1-4) & Permissions
  var textPromptInput by remember { mutableStateOf("") }
  var isProcessing by remember { mutableStateOf(false) }
  var lastResult by remember { mutableStateOf<VoiceCommandResult?>(null) }
  var memorySearchQuery by remember { mutableStateOf("") }
  var showAddMemoryDialog by remember { mutableStateOf(false) }
  var permissionStates by remember { mutableStateOf(onReadPermissionStates()) }

  LaunchedEffect(selectedSubTab) {
    permissionStates = onReadPermissionStates()
  }

  // Pulsing animation for the Voice Orb
  val infiniteTransition = rememberInfiniteTransition(label = "orb")
  val orbPulse by infiniteTransition.animateFloat(
    initialValue = 0.94f,
    targetValue = 1.06f,
    animationSpec = infiniteRepeatable(
      animation = tween(1200, easing = FastOutSlowInEasing),
      repeatMode = RepeatMode.Reverse
    ),
    label = "orb_pulse"
  )

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(NexusBackground)
      .padding(horizontal = 16.dp)
  ) {
    // Mode Switcher Tabs (Voice Helper | Memory | Wake 1-4 & Perms)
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
          .background(if (selectedSubTab == 0) NexusSurfaceVariant else Color.Transparent)
          .clickable { selectedSubTab = 0 }
          .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            imageVector = Icons.Default.GraphicEq,
            contentDescription = null,
            tint = if (selectedSubTab == 0) NexusIndigoLight else NexusTextMuted,
            modifier = Modifier.size(15.dp)
          )
          Spacer(modifier = Modifier.width(4.dp))
          Text(
            text = "Helper",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedSubTab == 0) NexusTextPrimary else NexusTextMuted
          )
        }
      }

      Box(
        modifier = Modifier
          .weight(1f)
          .clip(RoundedCornerShape(8.dp))
          .background(if (selectedSubTab == 1) NexusSurfaceVariant else Color.Transparent)
          .clickable { selectedSubTab = 1 }
          .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            imageVector = Icons.Default.Psychology,
            contentDescription = null,
            tint = if (selectedSubTab == 1) NexusIndigoLight else NexusTextMuted,
            modifier = Modifier.size(15.dp)
          )
          Spacer(modifier = Modifier.width(4.dp))
          Text(
            text = "Memory (${memories.size})",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedSubTab == 1) NexusTextPrimary else NexusTextMuted
          )
        }
      }

      Box(
        modifier = Modifier
          .weight(1.1f)
          .clip(RoundedCornerShape(8.dp))
          .background(if (selectedSubTab == 2) NexusSurfaceVariant else Color.Transparent)
          .clickable {
            selectedSubTab = 2
            permissionStates = onReadPermissionStates()
          }
          .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            imageVector = Icons.Default.Security,
            contentDescription = null,
            tint = if (selectedSubTab == 2) NexusEmerald else NexusTextMuted,
            modifier = Modifier.size(15.dp)
          )
          Spacer(modifier = Modifier.width(4.dp))
          Text(
            text = "Wake ($activeWakeCount) & Perms",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedSubTab == 2) NexusTextPrimary else NexusTextMuted
          )
        }
      }
    }

    if (selectedSubTab == 0) {
      // VOICE ASSISTANT ORB & BIXBY SYSTEM COMMAND TERMINAL
      LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(bottom = 90.dp)
      ) {
        // Futuristic Interactive Voice Orb Hero Card
        item {
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .clip(RoundedCornerShape(20.dp))
              .background(
                Brush.verticalGradient(
                  colors = listOf(NexusIndigoDark, NexusIndigoDeep)
                )
              )
              .border(1.dp, NexusIndigo.copy(alpha = 0.35f), RoundedCornerShape(20.dp))
              .padding(20.dp)
          ) {
            Column(
              modifier = Modifier.fillMaxWidth(),
              horizontalAlignment = Alignment.CenterHorizontally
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
                      .background(if (isSpeaking) NexusEmerald else if (isListening) NexusRose else if (isWakeArmed) NexusCyan else Color.White)
                  )
                  Spacer(modifier = Modifier.width(6.dp))
                  Text(
                    text = if (isSpeaking) "NEXUS SPEAKING"
                    else if (isListening) "LISTENING TO VOICE..."
                    else if (isWakeArmed) "WAKE ARMED ($activeWakeCount VOICES)"
                    else "NEXUS BIXBY HELPER READY",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    letterSpacing = 0.5.sp
                  )
                }

                if (isSpeaking) {
                  Text(
                    text = "Mute TTS",
                    fontSize = 11.sp,
                    color = NexusRose,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { voiceManager.stopSpeaking() }
                  )
                } else if (lastMatchedVoice != null) {
                  Text(
                    text = lastMatchedVoice?.speakerName ?: "",
                    fontSize = 11.sp,
                    color = NexusCyan,
                    fontWeight = FontWeight.Bold
                  )
                }
              }

              Spacer(modifier = Modifier.height(18.dp))

              // White glowing circular Voice Orb with Indigo Icon
              Box(
                modifier = Modifier
                  .size(90.dp)
                  .scale(if (isListening || isSpeaking) orbPulse else 1.0f)
                  .clip(CircleShape)
                  .background(Color.White)
                  .border(
                    3.dp,
                    if (isListening) NexusRose else if (isWakeArmed) NexusCyan else Color.White.copy(alpha = 0.8f),
                    CircleShape
                  )
                  .clickable {
                    if (isListening) {
                      voiceManager.stopListening()
                    } else {
                      voiceManager.startListening { spoken ->
                        isProcessing = true
                        coroutineScope.launch {
                          val res = llmEngine.processVoiceCommand(spoken)
                          lastResult = res
                          isProcessing = false
                          voiceManager.speak(res.speechResponse)
                        }
                      }
                    }
                  },
                contentAlignment = Alignment.Center
              ) {
                Icon(
                  imageVector = if (isListening) Icons.Default.GraphicEq else Icons.Default.Mic,
                  contentDescription = "Voice Orb",
                  tint = NexusIndigoDark,
                  modifier = Modifier.size(38.dp)
                )
              }

              Spacer(modifier = Modifier.height(12.dp))

              // Always-on Wake Switch Pill inside hero
              Row(
                modifier = Modifier
                  .clip(RoundedCornerShape(20.dp))
                  .background(Color.White.copy(alpha = 0.12f))
                  .clickable {
                    val next = !isWakeArmed
                    voiceManager.setWakeListeningEnabled(next)
                    onToggleWakeService(next)
                  }
                  .padding(horizontal = 14.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
              ) {
                Icon(
                  imageVector = if (isWakeArmed) Icons.Default.NotificationsActive else Icons.Default.Hearing,
                  contentDescription = null,
                  tint = if (isWakeArmed) NexusCyan else Color.White,
                  modifier = Modifier.size(15.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                  text = if (isWakeArmed) "Wake Listening Active ($activeWakeCount Voices)" else "Enable Hands-Free Wake ($activeWakeCount Voices)",
                  fontSize = 11.sp,
                  fontWeight = FontWeight.SemiBold,
                  color = Color.White
                )
              }

              Spacer(modifier = Modifier.height(14.dp))

              // SoundWave equalizer
              SoundWaveVisualizer(
                amplitudes = amplitudes,
                isActive = isListening || isSpeaking || isProcessing,
                waveColor = Color.White
              )

              Spacer(modifier = Modifier.height(14.dp))

              // Spoken / Response Box
              if (spokenText.isNotEmpty() || assistantResponse.isNotEmpty()) {
                Surface(
                  color = Color(0xFF312E81).copy(alpha = 0.9f),
                  shape = RoundedCornerShape(12.dp),
                  modifier = Modifier.fillMaxWidth()
                ) {
                  Column(modifier = Modifier.padding(14.dp)) {
                    if (spokenText.isNotEmpty()) {
                      Text(
                        text = "You: \"$spokenText\"",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = NexusIndigoLight
                      )
                    }
                    if (assistantResponse.isNotEmpty()) {
                      Spacer(modifier = Modifier.height(4.dp))
                      Text(
                        text = "NeXuS: $assistantResponse",
                        fontSize = 13.sp,
                        color = Color.White,
                        lineHeight = 18.sp
                      )
                    }
                  }
                }
              }
            }
          }
        }

        // Quick Bixby-Style Device & Assistant Command Templates
        item {
          Text(
            text = "BIXBY SYSTEM & NLP COMMANDS",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextMuted,
            letterSpacing = 1.sp
          )
          Spacer(modifier = Modifier.height(8.dp))

          val samplePrompts = listOf(
            "Open Settings",
            "Open Camera",
            "Open YouTube",
            "Wi-Fi Settings",
            "Set Default Assistant",
            "Schedule sprint review tomorrow at 2 PM",
            "Summarize latest meeting and extract action items",
            "Toggle offline mode database sync"
          )

          Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            samplePrompts.forEach { prompt ->
              Box(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RoundedCornerShape(10.dp))
                  .background(NexusSurface)
                  .border(1.dp, NexusCardBorder, RoundedCornerShape(10.dp))
                  .clickable {
                    textPromptInput = prompt
                    voiceManager.simulatePresetVoiceCommand(prompt)
                    isProcessing = true
                    coroutineScope.launch {
                      val res = llmEngine.processVoiceCommand(prompt)
                      lastResult = res
                      isProcessing = false
                      voiceManager.speak(res.speechResponse)
                    }
                  }
                  .padding(horizontal = 14.dp, vertical = 10.dp)
              ) {
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.CenterVertically
                ) {
                  Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(
                      imageVector = Icons.Default.PlayArrow,
                      contentDescription = null,
                      tint = NexusIndigoLight,
                      modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                      text = prompt,
                      fontSize = 12.sp,
                      color = NexusTextPrimary,
                      maxLines = 1
                    )
                  }
                  Icon(
                    imageVector = Icons.Default.ArrowForward,
                    contentDescription = null,
                    tint = NexusTextMuted,
                    modifier = Modifier.size(14.dp)
                  )
                }
              }
            }
          }
        }

        // Manual Text Command Input Field
        item {
          NexusCard {
            Text(
              text = "Execute System or Natural Language Command",
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
              value = textPromptInput,
              onValueChange = { textPromptInput = it },
              placeholder = { Text("e.g. Open Telegram, Wi-Fi settings, or Schedule AI sync", fontSize = 12.sp, color = NexusTextMuted) },
              modifier = Modifier.fillMaxWidth(),
              colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = NexusIndigo,
                unfocusedBorderColor = NexusCardBorderSubtle,
                focusedTextColor = NexusTextPrimary,
                unfocusedTextColor = NexusTextPrimary
              ),
              shape = RoundedCornerShape(10.dp),
              trailingIcon = {
                IconButton(
                  onClick = {
                    if (textPromptInput.isNotBlank()) {
                      val cmd = textPromptInput
                      isProcessing = true
                      coroutineScope.launch {
                        val res = llmEngine.processVoiceCommand(cmd)
                        lastResult = res
                        isProcessing = false
                        voiceManager.speak(res.speechResponse)
                        textPromptInput = ""
                      }
                    }
                  }
                ) {
                  if (isProcessing) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), color = NexusIndigo, strokeWidth = 2.dp)
                  } else {
                    Icon(imageVector = Icons.Default.Send, contentDescription = "Execute", tint = NexusIndigoLight)
                  }
                }
              }
            )
          }
        }

        // Voice Command Audit Logs
        item {
          Text(
            text = "COMMAND EXECUTION AUDIT TRAIL",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextMuted,
            letterSpacing = 1.sp
          )
          Spacer(modifier = Modifier.height(8.dp))

          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            voiceLogs.take(5).forEach { log ->
              NexusCard {
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.Top
                ) {
                  Column(modifier = Modifier.weight(1f)) {
                    Text(
                      text = "\"${log.spokenText}\"",
                      fontSize = 13.sp,
                      fontWeight = FontWeight.SemiBold,
                      color = NexusTextPrimary
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                      text = log.actionExecuted,
                      fontSize = 11.sp,
                      color = NexusIndigoLight
                    )
                  }
                  Text(
                    text = log.timestamp,
                    fontSize = 10.sp,
                    color = NexusTextMuted
                  )
                }
              }
            }
          }
        }
      }
    } else if (selectedSubTab == 2) {
      // 1-TO-4 WAKE VOICES & ALL-PERMISSIONS CENTER
      LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(bottom = 90.dp, top = 8.dp)
      ) {
        item {
          NexusCard(borderColor = NexusIndigo.copy(alpha = 0.45f)) {
            Text(
              text = "Wake-Up Voices (1 to 4 Slots)",
              fontSize = 15.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
              text = "Choose how many wake voices NeXuS Helper responds to (1 to 4 authorized voices/phrases).",
              fontSize = 11.sp,
              color = NexusTextSecondary
            )
            Spacer(modifier = Modifier.height(10.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              (1..4).forEach { count ->
                val selected = activeWakeCount == count
                Box(
                  modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (selected) NexusIndigo else NexusSurfaceVariant)
                    .border(
                      1.dp,
                      if (selected) NexusIndigoLight else NexusCardBorder,
                      RoundedCornerShape(10.dp)
                    )
                    .clickable { database.setWakeVoiceCount(count) }
                    .padding(vertical = 10.dp),
                  contentAlignment = Alignment.Center
                ) {
                  Text(
                    text = "$count ${if (count == 1) "Voice" else "Voices"}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (selected) Color.White else NexusTextSecondary
                  )
                }
              }
            }
          }
        }

        items(wakeProfiles.filter { it.slotIndex <= activeWakeCount }) { slot ->
          var speakerEdit by remember(slot.slotIndex, slot.speakerName) { mutableStateOf(slot.speakerName) }
          var phraseEdit by remember(slot.slotIndex, slot.wakePhrase) { mutableStateOf(slot.wakePhrase) }

          NexusCard(borderColor = NexusCardBorder) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Text(
                text = "Voice Slot ${slot.slotIndex}",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = NexusIndigoLight
              )
              Text(
                text = slot.enrolledSampleLabel,
                fontSize = 10.sp,
                color = NexusEmerald,
                fontWeight = FontWeight.SemiBold
              )
            }
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
              value = speakerEdit,
              onValueChange = { speakerEdit = it },
              label = { Text("Speaker / Profile Name", fontSize = 11.sp) },
              modifier = Modifier.fillMaxWidth(),
              singleLine = true,
              colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = NexusIndigo,
                unfocusedBorderColor = NexusCardBorderSubtle,
                focusedTextColor = NexusTextPrimary,
                unfocusedTextColor = NexusTextPrimary
              )
            )
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
              value = phraseEdit,
              onValueChange = { phraseEdit = it },
              label = { Text("Wake Phrase", fontSize = 11.sp) },
              modifier = Modifier.fillMaxWidth(),
              singleLine = true,
              colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = NexusIndigo,
                unfocusedBorderColor = NexusCardBorderSubtle,
                focusedTextColor = NexusTextPrimary,
                unfocusedTextColor = NexusTextPrimary
              )
            )
            Spacer(modifier = Modifier.height(10.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              OutlinedButton(
                onClick = {
                  voiceManager.startListening { heard ->
                    val stamped = if (heard.isNotBlank()) "Enrolled (\"${heard.take(18)}\")" else "Enrolled Audio"
                    database.updateWakeVoiceSlot(slot.slotIndex, speakerEdit, phraseEdit, stamped)
                  }
                },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(8.dp)
              ) {
                Icon(Icons.Default.Mic, contentDescription = null, modifier = Modifier.size(14.dp), tint = NexusCyan)
                Spacer(modifier = Modifier.width(4.dp))
                Text("Enroll Voice", fontSize = 11.sp, color = NexusCyan)
              }
              Button(
                onClick = {
                  database.updateWakeVoiceSlot(slot.slotIndex, speakerEdit, phraseEdit, null)
                },
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = NexusIndigo, contentColor = Color.White),
                shape = RoundedCornerShape(8.dp)
              ) {
                Text("Save Slot", fontSize = 11.sp, fontWeight = FontWeight.Bold)
              }
            }
          }
        }

        item {
          NexusCard(borderColor = NexusEmerald.copy(alpha = 0.4f)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Column(modifier = Modifier.weight(1f)) {
                Text(
                  text = "System Permissions (Bixby Mode)",
                  fontSize = 14.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusTextPrimary
                )
                Text(
                  text = "Grant mic, calls, SMS, camera, overlay & accessibility control.",
                  fontSize = 11.sp,
                  color = NexusTextSecondary
                )
              }
              IconButton(onClick = { permissionStates = onReadPermissionStates() }) {
                Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = NexusIndigoLight)
              }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Button(
              onClick = {
                onRequestAllPermissions()
                permissionStates = onReadPermissionStates()
              },
              modifier = Modifier.fillMaxWidth(),
              colors = ButtonDefaults.buttonColors(containerColor = NexusEmerald, contentColor = Color.Black),
              shape = RoundedCornerShape(10.dp)
            ) {
              Icon(Icons.Default.VerifiedUser, contentDescription = null, modifier = Modifier.size(16.dp))
              Spacer(modifier = Modifier.width(6.dp))
              Text("Grant All Runtime Permissions", fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              OutlinedButton(
                onClick = { onOpenSystemSpecialSetting("assistant") },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(8.dp)
              ) {
                Text("Default Assistant", fontSize = 11.sp, color = NexusTextPrimary)
              }
              OutlinedButton(
                onClick = { onOpenSystemSpecialSetting("accessibility") },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(8.dp)
              ) {
                Text("Accessibility", fontSize = 11.sp, color = NexusTextPrimary)
              }
            }
            Spacer(modifier = Modifier.height(6.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              OutlinedButton(
                onClick = { onOpenSystemSpecialSetting("overlay") },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(8.dp)
              ) {
                Text("Screen Overlay", fontSize = 11.sp, color = NexusTextPrimary)
              }
              OutlinedButton(
                onClick = { onOpenSystemSpecialSetting("write_settings") },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(8.dp)
              ) {
                Text("System Settings", fontSize = 11.sp, color = NexusTextPrimary)
              }
            }
          }
        }

        items(permissionStates) { item ->
          NexusCard(borderColor = if (item.granted) NexusEmerald.copy(alpha = 0.35f) else NexusAmber.copy(alpha = 0.35f)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Column(modifier = Modifier.weight(1f)) {
                Text(item.title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NexusTextPrimary)
                Text(item.description, fontSize = 10.sp, color = NexusTextSecondary)
              }
              Text(
                text = if (item.granted) "GRANTED" else "TAP GRANT",
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = if (item.granted) NexusEmerald else NexusAmber,
                modifier = Modifier.clickable {
                  when (item.key) {
                    "overlay", "accessibility", "write_settings" -> onOpenSystemSpecialSetting(item.key)
                    else -> {
                      onRequestAllPermissions()
                      permissionStates = onReadPermissionStates()
                    }
                  }
                }
              )
            }
          }
        }
      }
    } else {
      // NEXUS 5.3 PRO CONTEXTUAL MEMORY BANK
      LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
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
                  text = "NeXuS 5.3 Pro Contextual Memory",
                  fontSize = 15.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusTextPrimary
                )
                Text(
                  text = "Long-term semantic retrieval across enterprise projects",
                  fontSize = 11.sp,
                  color = NexusTextSecondary
                )
              }
              Button(
                onClick = { showAddMemoryDialog = true },
                colors = ButtonDefaults.buttonColors(containerColor = NexusIndigo, contentColor = Color.White),
                shape = RoundedCornerShape(8.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
              ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Add Memory", fontSize = 11.sp, fontWeight = FontWeight.Bold)
              }
            }
          }
        }

        // Memory Search
        item {
          OutlinedTextField(
            value = memorySearchQuery,
            onValueChange = { memorySearchQuery = it },
            placeholder = { Text("Search context vectors or tags...", fontSize = 12.sp, color = NexusTextMuted) },
            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = NexusIndigoLight) },
            modifier = Modifier.fillMaxWidth(),
            colors = OutlinedTextFieldDefaults.colors(
              focusedBorderColor = NexusIndigo,
              unfocusedBorderColor = NexusCardBorderSubtle,
              focusedTextColor = NexusTextPrimary,
              unfocusedTextColor = NexusTextPrimary
            ),
            shape = RoundedCornerShape(10.dp)
          )
        }

        val filteredMemories = memories.filter {
          it.title.contains(memorySearchQuery, ignoreCase = true) ||
          it.content.contains(memorySearchQuery, ignoreCase = true) ||
          it.tags.any { tag -> tag.contains(memorySearchQuery, ignoreCase = true) }
        }

        items(filteredMemories) { memory ->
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
                  text = memory.title,
                  fontSize = 14.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusTextPrimary
                )
                Text(
                  text = memory.category.name.replace("_", " "),
                  fontSize = 10.sp,
                  color = NexusIndigoLight,
                  fontWeight = FontWeight.SemiBold
                )
              }
              Box(
                modifier = Modifier
                  .clip(RoundedCornerShape(6.dp))
                  .background(NexusEmerald.copy(alpha = 0.12f))
                  .padding(horizontal = 6.dp, vertical = 2.dp)
              ) {
                Text(
                  text = "${(memory.relevanceScore * 100).toInt()}% Match",
                  fontSize = 10.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusEmerald
                )
              }
            }

            Spacer(modifier = Modifier.height(8.dp))
            Text(
              text = memory.content,
              fontSize = 12.sp,
              color = NexusTextSecondary,
              lineHeight = 17.sp
            )

            Spacer(modifier = Modifier.height(8.dp))
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                memory.tags.forEach { tag ->
                  Box(
                    modifier = Modifier
                      .clip(RoundedCornerShape(4.dp))
                      .background(NexusSurfaceVariant)
                      .padding(horizontal = 6.dp, vertical = 2.dp)
                  ) {
                    Text("#$tag", fontSize = 10.sp, color = NexusTextMuted)
                  }
                }
              }
              IconButton(
                onClick = { database.deleteContextMemory(memory.id) },
                modifier = Modifier.size(24.dp)
              ) {
                Icon(Icons.Default.Delete, contentDescription = "Delete", tint = NexusRose, modifier = Modifier.size(16.dp))
              }
            }
          }
        }
      }
    }
  }

  // Add Memory Modal Dialog
  if (showAddMemoryDialog) {
    var newTitle by remember { mutableStateOf("") }
    var newContent by remember { mutableStateOf("") }
    var newTags by remember { mutableStateOf("") }

    AlertDialog(
      onDismissRequest = { showAddMemoryDialog = false },
      containerColor = NexusSurface,
      title = {
        Text("Add to NeXuS 5.3 Memory Bank", color = NexusTextPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp)
      },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          OutlinedTextField(
            value = newTitle,
            onValueChange = { newTitle = it },
            label = { Text("Memory Title", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
          OutlinedTextField(
            value = newContent,
            onValueChange = { newContent = it },
            label = { Text("Directive / Context Content", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
          OutlinedTextField(
            value = newTags,
            onValueChange = { newTags = it },
            label = { Text("Tags (comma separated)", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (newTitle.isNotBlank() && newContent.isNotBlank()) {
              database.addContextMemory(
                ContextMemory(
                  title = newTitle,
                  content = newContent,
                  category = MemoryCategory.PROJECT_DIRECTIVE,
                  tags = newTags.split(",").map { it.trim() }.filter { it.isNotEmpty() },
                  relevanceScore = 0.98f
                )
              )
              showAddMemoryDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = NexusIndigo, contentColor = Color.White)
        ) {
          Text("Commit Vector", fontWeight = FontWeight.Bold)
        }
      },
      dismissButton = {
        TextButton(onClick = { showAddMemoryDialog = false }) {
          Text("Cancel", color = NexusTextSecondary)
        }
      }
    )
  }
}

