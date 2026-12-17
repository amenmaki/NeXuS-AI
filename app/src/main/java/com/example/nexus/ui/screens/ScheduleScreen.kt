package com.example.nexus.ui.screens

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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.data.NexusDatabase
import com.example.nexus.model.*
import com.example.nexus.ui.components.*
import com.example.ui.theme.*

@Composable
fun ScheduleScreen(database: NexusDatabase) {
  val events by database.scheduleEvents.collectAsState()
  var showNewEventDialog by remember { mutableStateOf(false) }
  var filterDate by remember { mutableStateOf("All") }

  LazyColumn(
    modifier = Modifier
      .fillMaxSize()
      .background(NexusBackground)
      .padding(horizontal = 16.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
    contentPadding = PaddingValues(bottom = 90.dp, top = 8.dp)
  ) {
    // Header & AI Conflict Resolver Status
    item {
      val hasConflicts = events.any { it.hasConflict }
      NexusCard(
        borderColor = if (hasConflicts) NexusRose.copy(alpha = 0.5f) else NexusCardBorder
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                imageVector = if (hasConflicts) Icons.Default.Warning else Icons.Default.CheckCircle,
                contentDescription = null,
                tint = if (hasConflicts) NexusRose else NexusEmerald,
                modifier = Modifier.size(18.dp)
              )
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = if (hasConflicts) "1 Schedule Conflict Detected" else "Calendar 100% Optimized",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = if (hasConflicts) NexusRose else NexusEmerald
              )
            }
            Spacer(modifier = Modifier.height(2.dp))
            Text(
              text = "NeXuS 5.3 Pro monitors calendar overlaps and protects deep work buffers.",
              fontSize = 11.sp,
              color = NexusTextSecondary
            )
          }

          if (hasConflicts) {
            Button(
              onClick = {
                events.filter { it.hasConflict }.forEach {
                  database.resolveConflict(it.id)
                }
              },
              colors = ButtonDefaults.buttonColors(containerColor = NexusRose, contentColor = Color.White),
              shape = RoundedCornerShape(8.dp),
              contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
            ) {
              Text("Auto-Resolve", fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
          }
        }
      }
    }

    // Filter Chips & Quick Add Action
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          listOf("All", "Today", "Tomorrow").forEach { tab ->
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(20.dp))
                .background(if (filterDate == tab) NexusIndigo.copy(alpha = 0.2f) else NexusSurface)
                .border(
                  1.dp,
                  if (filterDate == tab) NexusIndigo else NexusCardBorder,
                  RoundedCornerShape(20.dp)
                )
                .clickable { filterDate = tab }
                .padding(horizontal = 14.dp, vertical = 6.dp)
            ) {
              Text(
                text = tab,
                fontSize = 12.sp,
                fontWeight = if (filterDate == tab) FontWeight.Bold else FontWeight.Normal,
                color = if (filterDate == tab) NexusIndigoLight else NexusTextMuted
              )
            }
          }
        }

        IconButton(
          onClick = { showNewEventDialog = true },
          modifier = Modifier
            .size(36.dp)
            .clip(CircleShape)
            .background(NexusIndigo)
        ) {
          Icon(
            imageVector = Icons.Default.Add,
            contentDescription = "Add Event",
            tint = Color.White,
            modifier = Modifier.size(20.dp)
          )
        }
      }
    }

    // Schedule Timeline Cards
    val filteredEvents = events.filter {
      if (filterDate == "All") true else it.date.equals(filterDate, ignoreCase = true)
    }

    items(filteredEvents) { event ->
      ScheduleEventItem(event = event, onResolve = { database.resolveConflict(event.id) })
    }
  }

  // New Event Modal Dialog
  if (showNewEventDialog) {
    var title by remember { mutableStateOf("") }
    var time by remember { mutableStateOf("2:00 PM - 2:45 PM") }
    var date by remember { mutableStateOf("Today") }
    var agenda by remember { mutableStateOf("") }

    AlertDialog(
      onDismissRequest = { showNewEventDialog = false },
      containerColor = NexusSurface,
      title = {
        Text("Schedule AI Event", color = NexusTextPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp)
      },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Event Title", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
          OutlinedTextField(
            value = time,
            onValueChange = { time = it },
            label = { Text("Time Slot", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
          OutlinedTextField(
            value = agenda,
            onValueChange = { agenda = it },
            label = { Text("AI Agenda & Objectives", color = NexusTextSecondary) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = NexusIndigo, focusedTextColor = NexusTextPrimary, unfocusedTextColor = NexusTextPrimary)
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (title.isNotBlank()) {
              database.addScheduleEvent(
                ScheduleEvent(
                  title = title,
                  time = time,
                  date = date,
                  category = EventCategory.MEETING,
                  attendees = listOf("Amen Maki", "NeXuS 5.3 AI"),
                  aiAgenda = agenda.ifEmpty { "Objective: Review project milestones and sync with NeXuS 5.3 Pro." },
                  isAutoScheduled = true
                )
              )
              showNewEventDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = NexusIndigo, contentColor = Color.White)
        ) {
          Text("Add to Schedule", fontWeight = FontWeight.Bold)
        }
      },
      dismissButton = {
        TextButton(onClick = { showNewEventDialog = false }) {
          Text("Cancel", color = NexusTextSecondary)
        }
      }
    )
  }
}

@Composable
fun ScheduleEventItem(event: ScheduleEvent, onResolve: () -> Unit) {
  val categoryColor = when (event.category) {
    EventCategory.MEETING -> NexusIndigoLight
    EventCategory.DEEP_WORK -> NexusPurple
    EventCategory.AI_REVIEW -> NexusIndigo
    EventCategory.BRIEFING -> NexusAmber
    EventCategory.DEADLINE -> NexusRose
  }

  NexusCard(
    borderColor = if (event.hasConflict) NexusRose.copy(alpha = 0.6f) else NexusCardBorder
  ) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.Top
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Text(
            text = event.title,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextPrimary
          )
          if (event.hasConflict) {
            Spacer(modifier = Modifier.width(6.dp))
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(4.dp))
                .background(NexusRose.copy(alpha = 0.15f))
                .padding(horizontal = 5.dp, vertical = 1.dp)
            ) {
              Text("Overlap Conflict", fontSize = 9.sp, color = NexusRose, fontWeight = FontWeight.Bold)
            }
          }
        }
        Spacer(modifier = Modifier.height(2.dp))
        Text(
          text = "${event.date} • ${event.time} (${event.durationMinutes}m)",
          fontSize = 12.sp,
          color = NexusTextSecondary
        )
      }

      Box(
        modifier = Modifier
          .clip(RoundedCornerShape(6.dp))
          .background(categoryColor.copy(alpha = 0.15f))
          .padding(horizontal = 6.dp, vertical = 2.dp)
      ) {
        Text(
          text = event.category.name.replace("_", " "),
          fontSize = 10.sp,
          fontWeight = FontWeight.Bold,
          color = categoryColor
        )
      }
    }

    if (event.aiAgenda.isNotEmpty()) {
      Spacer(modifier = Modifier.height(8.dp))
      Surface(
        color = NexusSurfaceVariant.copy(alpha = 0.5f),
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.fillMaxWidth()
      ) {
        Column(modifier = Modifier.padding(10.dp)) {
          Text(
            text = "NeXuS 5.3 AI Agenda",
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            color = NexusIndigoLight
          )
          Spacer(modifier = Modifier.height(2.dp))
          Text(
            text = event.aiAgenda,
            fontSize = 11.sp,
            color = NexusTextSecondary,
            lineHeight = 15.sp
          )
        }
      }
    }

    if (event.hasConflict) {
      Spacer(modifier = Modifier.height(8.dp))
      Button(
        onClick = onResolve,
        colors = ButtonDefaults.buttonColors(containerColor = NexusRose.copy(alpha = 0.15f), contentColor = NexusRose),
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(vertical = 6.dp)
      ) {
        Icon(Icons.Default.AutoFixHigh, contentDescription = null, modifier = Modifier.size(14.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Auto-Shift by 30 mins (Conflict Free)", fontSize = 11.sp, fontWeight = FontWeight.Bold)
      }
    }
  }
}

