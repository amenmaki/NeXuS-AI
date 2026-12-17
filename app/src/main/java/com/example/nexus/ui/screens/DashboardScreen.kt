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
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.data.NexusDatabase
import com.example.nexus.model.*
import com.example.nexus.ui.components.*
import com.example.ui.theme.*

@Composable
fun DashboardScreen(
  database: NexusDatabase,
  onNavigateToMeetings: () -> Unit,
  onNavigateToVoice: () -> Unit,
  onNavigateToSchedule: () -> Unit,
  onNavigateToAccount: () -> Unit
) {
  val user by database.currentUser.collectAsState()
  val analytics by database.analytics.collectAsState()
  val isCloudConnected by database.isCloudConnected.collectAsState()
  val isSyncing by database.isSyncing.collectAsState()
  val pendingCount by database.pendingOfflineCount.collectAsState()
  val tasks by database.tasks.collectAsState()
  val scheduleEvents by database.scheduleEvents.collectAsState()
  val summaries by database.meetingSummaries.collectAsState()

  LazyColumn(
    modifier = Modifier
      .fillMaxSize()
      .background(NexusBackground)
      .padding(horizontal = 16.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
    contentPadding = PaddingValues(bottom = 90.dp, top = 8.dp)
  ) {
    // Top Status & Executive Header Bar
    item {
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
              text = user.name,
              fontSize = 17.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
              text = "Pro LLM Access • ${user.role}",
              fontSize = 11.sp,
              color = NexusIndigoLight
            )
            Spacer(modifier = Modifier.height(6.dp))
            Row(
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
              VerificationBadge(status = user.verificationStatus, onClick = onNavigateToAccount)
              Text(text = "•", color = NexusTextMuted, fontSize = 12.sp)
              Text(
                text = "Real-time DB: ${if (isCloudConnected) "${analytics.cloudLatencyMs}ms" else "Offline"}",
                fontSize = 11.sp,
                color = NexusTextSecondary
              )
            }
          }

          // Real-time Cloud Indicator Orb
          Box(
            modifier = Modifier
              .size(42.dp)
              .clip(CircleShape)
              .background(
                if (isCloudConnected) NexusEmerald.copy(alpha = 0.12f) else NexusAmber.copy(alpha = 0.12f)
              )
              .border(
                1.dp,
                if (isCloudConnected) NexusEmerald.copy(alpha = 0.4f) else NexusAmber.copy(alpha = 0.4f),
                CircleShape
              )
              .clickable { database.toggleSyncMode() },
            contentAlignment = Alignment.Center
          ) {
            Icon(
              imageVector = if (isCloudConnected) Icons.Default.CloudDone else Icons.Default.CloudOff,
              contentDescription = null,
              tint = if (isCloudConnected) NexusEmerald else NexusAmber,
              modifier = Modifier.size(20.dp)
            )
          }
        }
      }
    }

    // Sleek Analytical KPI Grid (Contextual Recall, Meetings Today, AI Latency)
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        KpiMetricCard(
          title = "Contextual Recall",
          value = "98.4%",
          subtitle = "NeXuS 5.3 Core",
          icon = Icons.Default.Psychology,
          accentColor = NexusIndigoLight,
          progressPercentage = 0.984f,
          modifier = Modifier.weight(1f)
        )
        KpiMetricCard(
          title = "Meetings Today",
          value = "04",
          subtitle = "Auto-summarized",
          icon = Icons.Default.Videocam,
          accentColor = NexusEmerald,
          progressPercentage = 1.0f,
          modifier = Modifier.weight(1f)
        )
        KpiMetricCard(
          title = "AI Latency",
          value = "${analytics.cloudLatencyMs}ms",
          subtitle = "Edge Synced",
          icon = Icons.Default.Speed,
          accentColor = NexusCyan,
          progressPercentage = 0.84f,
          modifier = Modifier.weight(1f)
        )
      }
    }

    // Signature Sleek NeXuS Voice Interactive Banner (Indigo Hero)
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
          .border(1.dp, NexusIndigo.copy(alpha = 0.4f), RoundedCornerShape(20.dp))
          .clickable { onNavigateToVoice() }
          .padding(20.dp)
      ) {
        Column {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top
          ) {
            Column {
              Text(
                text = "NeXuS Voice",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
              )
              Text(
                text = "Ready for your command...",
                fontSize = 12.sp,
                color = Color.White.copy(alpha = 0.7f)
              )
            }
            Box(
              modifier = Modifier
                .clip(CircleShape)
                .background(Color.White.copy(alpha = 0.15f))
                .padding(8.dp)
            ) {
              Icon(
                imageVector = Icons.Default.AutoAwesome,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(18.dp)
              )
            }
          }

          Spacer(modifier = Modifier.height(16.dp))

          // Central Voice Equalizer & Mic Button
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
          ) {
            // Waveform bars
            Row(
              modifier = Modifier.weight(1f),
              horizontalArrangement = Arrangement.spacedBy(4.dp),
              verticalAlignment = Alignment.Bottom
            ) {
              listOf(14.dp, 24.dp, 36.dp, 20.dp, 28.dp, 32.dp, 16.dp, 22.dp, 30.dp, 18.dp).forEach { h ->
                Box(
                  modifier = Modifier
                    .width(3.dp)
                    .height(h)
                    .clip(RoundedCornerShape(2.dp))
                    .background(Color.White.copy(alpha = 0.8f))
                )
              }
            }

            Spacer(modifier = Modifier.width(16.dp))

            // White Circular Button with Indigo Center
            Box(
              modifier = Modifier
                .size(54.dp)
                .clip(CircleShape)
                .background(Color.White),
              contentAlignment = Alignment.Center
            ) {
              Icon(
                imageVector = Icons.Default.Mic,
                contentDescription = "Voice Assistant",
                tint = NexusIndigoDark,
                modifier = Modifier.size(26.dp)
              )
            }
          }

          Spacer(modifier = Modifier.height(16.dp))

          // NLP Active quote box
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .clip(RoundedCornerShape(12.dp))
              .background(Color(0xFF312E81).copy(alpha = 0.85f))
              .border(1.dp, Color.White.copy(alpha = 0.1f), RoundedCornerShape(12.dp))
              .padding(12.dp)
          ) {
            Column {
              Text(
                text = "NLP PARSER ACTIVE",
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
                color = NexusIndigoLight,
                letterSpacing = 1.sp
              )
              Spacer(modifier = Modifier.height(2.dp))
              Text(
                text = "\"Schedule a follow-up meeting with the data team about real-time sync latency.\"",
                fontSize = 12.sp,
                fontStyle = FontStyle.Italic,
                color = Color.White.copy(alpha = 0.9f)
              )
            }
          }
        }
      }
    }

    // Live Video Meeting & Captions Section
    item {
      NexusCard(
        borderColor = NexusCardBorder,
        onClick = onNavigateToMeetings
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text(
            text = "Live Video Meeting",
            fontSize = 16.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextPrimary
          )
          Box(
            modifier = Modifier
              .clip(RoundedCornerShape(20.dp))
              .background(NexusRose.copy(alpha = 0.1f))
              .border(1.dp, NexusRose.copy(alpha = 0.3f), RoundedCornerShape(20.dp))
              .padding(horizontal = 8.dp, vertical = 3.dp)
          ) {
            Text(
              text = "LIVE CAPTIONING",
              fontSize = 9.sp,
              fontWeight = FontWeight.Bold,
              color = NexusRose,
              letterSpacing = 0.5.sp
            )
          }
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Center quote box matching Sleek Interface theme
        Box(
          modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(NexusSurfaceVariant.copy(alpha = 0.7f))
            .border(1.dp, NexusCardBorderSubtle.copy(alpha = 0.5f), RoundedCornerShape(12.dp))
            .padding(14.dp),
          contentAlignment = Alignment.Center
        ) {
          Text(
            text = "\"The integration of the new NeXuS 5.3 architecture allows for significantly reduced context window fragmentation during long-tail inference...\"",
            fontSize = 12.sp,
            fontStyle = FontStyle.Italic,
            color = NexusTextPrimary,
            lineHeight = 17.sp
          )
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Live Summary with Indigo vertical indicator bar
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically
        ) {
          Box(
            modifier = Modifier
              .width(3.dp)
              .height(34.dp)
              .clip(RoundedCornerShape(2.dp))
              .background(NexusIndigo)
          )
          Spacer(modifier = Modifier.width(10.dp))
          Column {
            Text(
              text = "Live Summary",
              fontSize = 11.sp,
              fontWeight = FontWeight.Medium,
              color = NexusTextMuted
            )
            Text(
              text = "Discussing architectural performance and LLM context management.",
              fontSize = 12.sp,
              color = NexusTextSecondary
            )
          }
        }
      }
    }

    // Executive Productivity Trend Chart
    item {
      NexusCard {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column {
            Text(
              text = "Productivity Velocity",
              fontSize = 15.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Text(
              text = "AI Task Execution & Automated Synthesis",
              fontSize = 11.sp,
              color = NexusTextSecondary
            )
          }
          Box(
            modifier = Modifier
              .clip(RoundedCornerShape(6.dp))
              .background(NexusEmerald.copy(alpha = 0.12f))
              .padding(horizontal = 8.dp, vertical = 3.dp)
          ) {
            Text(
              text = "▲ 24% Gain",
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
              color = NexusEmerald
            )
          }
        }

        AnalyticalTrendChart(
          dataPoints = analytics.weeklyProductivityTrend,
          lineColor = NexusIndigo
        )

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween
        ) {
          listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Today").forEach { day ->
            Text(text = day, fontSize = 11.sp, color = NexusTextMuted)
          }
        }
      }
    }

    // Automated Schedule Insights
    item {
      NexusCard(
        borderColor = NexusCardBorder,
        onClick = onNavigateToSchedule
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text(
            text = "AUTOMATED SCHEDULE INSIGHTS",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = NexusTextMuted,
            letterSpacing = 1.sp
          )
          Text(
            text = "View Calendar",
            fontSize = 11.sp,
            color = NexusIndigoLight,
            fontWeight = FontWeight.SemiBold
          )
        }

        Spacer(modifier = Modifier.height(10.dp))

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          scheduleEvents.take(2).forEach { event ->
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(NexusSurfaceVariant.copy(alpha = 0.4f))
                .padding(10.dp),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f)
              ) {
                Icon(
                  imageVector = Icons.Default.CalendarMonth,
                  contentDescription = null,
                  tint = NexusIndigoLight,
                  modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                  text = event.title,
                  fontSize = 12.sp,
                  color = NexusTextPrimary,
                  maxLines = 1
                )
              }
              Text(
                text = event.time,
                fontSize = 11.sp,
                color = NexusTextMuted
              )
            }
          }
        }
      }
    }

    // High-Priority Tasks
    item {
      NexusCard {
        Text(
          text = "ACTIVE HIGH-PRIORITY TASKS",
          fontSize = 11.sp,
          fontWeight = FontWeight.Bold,
          color = NexusTextMuted,
          letterSpacing = 1.sp
        )
        Spacer(modifier = Modifier.height(10.dp))

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          tasks.take(3).forEach { task ->
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(NexusSurfaceVariant.copy(alpha = 0.4f))
                .padding(8.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.SpaceBetween
            ) {
              Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f)
              ) {
                Checkbox(
                  checked = task.status == TaskStatus.COMPLETED,
                  onCheckedChange = { database.toggleTaskStatus(task.id) },
                  colors = CheckboxDefaults.colors(
                    checkedColor = NexusIndigo,
                    uncheckedColor = NexusCardBorderSubtle
                  )
                )
                Spacer(modifier = Modifier.width(6.dp))
                Column {
                  Text(
                    text = task.title,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (task.status == TaskStatus.COMPLETED) NexusTextMuted else NexusTextPrimary
                  )
                  Text(
                    text = "${task.category} • ${task.dueDate}",
                    fontSize = 10.sp,
                    color = NexusTextSecondary
                  )
                }
              }
              PriorityBadge(priority = task.priority)
            }
          }
        }
      }
    }
  }
}
