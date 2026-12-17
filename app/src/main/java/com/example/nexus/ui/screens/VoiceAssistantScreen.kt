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
  voiceManager: VoiceAssistantManager
) {
  val isListening by voiceManager.isListening.collectAsState()
  val isSpeaking by voiceManager.isSpeaking.collectAsState()
  val spokenText by voiceManager.spokenText.collectAsState()
  val assistantResponse by voiceManager.assistantResponse.collectAsState()
  val amplitudes by voiceManager.soundWaveAmplitudes.collectAsState()
  val memories by database.contextMemories.collectAsState()
  val voiceLogs by database.voiceLogs.collectAsState()
  val coroutineScope = rememberCoroutineScope()

  var selectedSubTab by remember { mutableStateOf(0) } // 0: Voice Orb & NLP Terminal, 1: NeXuS 5.3 Memory Bank
  var textPromptInput by remember { mutableStateOf("") }
  var isProcessing by remember { mutableStateOf(false) }
  var lastResult by remember { mutableStateOf<VoiceCommandResult?>(null) }
  var memorySearchQuery by remember { mutableStateOf("") }
  var showAddMemoryDialog by remember { mutableStateOf(false) }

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
            modifier = Modifier.size(16.dp)
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "NeXuS Voice Assistant",
            fontSize = 12.sp,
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
            modifier = Modifier.size(16.dp)
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "Context Memory (${memories.size})",
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = if (selectedSubTab == 1) NexusTextPrimary else NexusTextMuted
          )
        }
      }
    }

    if (selectedSubTab == 0) {
      // VOICE ASSISTANT ORB & NLP COMMAND TERMINAL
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
                      .background(if (isSpeaking) NexusEmerald else if (isListening) NexusRose else Color.White)
                  )
                  Spacer(modifier = Modifier.width(6.dp))
                  Text(
                    text = if (isSpeaking) "NEXUS SPEAKING" else if (isListening) "LISTENING TO VOICE..." else "NEXUS 5.3 PRO ACTIVE",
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
                    if (isListening) NexusRose else Color.White.copy(alpha = 0.8f),
                    CircleShape
                  )
                  .clickable {
                    if (isListening) {
                      voiceManager.stopListening()
                    } else {
                      voiceManager.startListening()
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

              Spacer(modifier = Modifier.height(16.dp))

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

        // Quick Voice Prompts Carousel
        item {
          Text(
            text = "QUICK NLP COMMAND TEMPLATES",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextMuted,
            letterSpacing = 1.sp
          )
          Spacer(modifier = Modifier.height(8.dp))

          val samplePrompts = listOf(
            "Schedule sprint review tomorrow at 2 PM",
            "Summarize latest meeting and extract action items",
            "Add high priority task: Calibrate speech model",
            "Query memory about Project Apollo latency",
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
              text = "Execute Natural Language Command",
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
              value = textPromptInput,
              onValueChange = { textPromptInput = it },
              placeholder = { Text("e.g. Schedule AI sync with Sarah Chen at 4 PM", fontSize = 12.sp, color = NexusTextMuted) },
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
                      isProcessing = true
                      coroutineScope.launch {
                        val res = llmEngine.processVoiceCommand(textPromptInput)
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

