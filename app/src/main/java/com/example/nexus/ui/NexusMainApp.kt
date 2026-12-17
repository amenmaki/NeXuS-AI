package com.example.nexus.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.data.NexusDatabase
import com.example.nexus.data.NexusLLMEngine
import com.example.nexus.service.VoiceAssistantManager
import com.example.nexus.ui.components.NexusHeader
import com.example.nexus.ui.components.SyncNotificationBanner
import com.example.nexus.ui.screens.*
import com.example.ui.theme.*

enum class NexusNavTab(val title: String, val icon: ImageVector) {
  DASHBOARD("Insights", Icons.Default.Insights),
  MEETINGS("Meetings", Icons.Default.Videocam),
  VOICE("Voice AI", Icons.Default.GraphicEq),
  SCHEDULE("Schedule", Icons.Default.CalendarMonth),
  ACCOUNT("Account", Icons.Default.Security)
}

@Composable
fun NexusMainApp(
  database: NexusDatabase,
  llmEngine: NexusLLMEngine,
  voiceManager: VoiceAssistantManager
) {
  val user by database.currentUser.collectAsState()
  val isCloudConnected by database.isCloudConnected.collectAsState()
  val isSyncing by database.isSyncing.collectAsState()
  val pendingOfflineCount by database.pendingOfflineCount.collectAsState()

  var currentTab by remember { mutableStateOf(NexusNavTab.DASHBOARD) }

  Scaffold(
    containerColor = NexusBackground,
    topBar = {
      Column {
        NexusHeader(
          user = user,
          isCloudConnected = isCloudConnected,
          isSyncing = isSyncing,
          pendingOfflineCount = pendingOfflineCount,
          onToggleOffline = { database.toggleSyncMode() },
          onSyncClick = { database.triggerCloudSync() },
          onUserClick = { currentTab = NexusNavTab.ACCOUNT }
        )
        SyncNotificationBanner(
          isCloudConnected = isCloudConnected,
          pendingCount = pendingOfflineCount,
          isSyncing = isSyncing,
          onSyncNow = { database.triggerCloudSync() }
        )
      }
    },
    bottomBar = {
      Surface(
        color = NexusSurface,
        border = androidx.compose.foundation.BorderStroke(1.dp, NexusCardBorder),
        modifier = Modifier.fillMaxWidth()
      ) {
        NavigationBar(
          containerColor = NexusSurface,
          contentColor = NexusTextPrimary,
          tonalElevation = 0.dp,
          modifier = Modifier.height(68.dp)
        ) {
          NexusNavTab.values().forEach { tab ->
            val isSelected = currentTab == tab
            NavigationBarItem(
              selected = isSelected,
              onClick = { currentTab = tab },
              icon = {
                Icon(
                  imageVector = tab.icon,
                  contentDescription = tab.title,
                  modifier = Modifier.size(if (isSelected) 22.dp else 20.dp),
                  tint = if (isSelected) NexusIndigoLight else NexusTextMuted
                )
              },
              label = {
                Text(
                  text = tab.title,
                  fontSize = 10.sp,
                  fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                  color = if (isSelected) NexusIndigoLight else NexusTextMuted
                )
              },
              colors = NavigationBarItemDefaults.colors(
                selectedIconColor = NexusIndigoLight,
                selectedTextColor = NexusIndigoLight,
                unselectedIconColor = NexusTextMuted,
                unselectedTextColor = NexusTextMuted,
                indicatorColor = NexusIndigo.copy(alpha = 0.15f)
              )
            )
          }
        }
      }
    },
    floatingActionButton = {
      if (currentTab != NexusNavTab.VOICE) {
        FloatingActionButton(
          onClick = { currentTab = NexusNavTab.VOICE },
          containerColor = NexusIndigo,
          contentColor = Color.White,
          shape = CircleShape,
          modifier = Modifier
            .size(52.dp)
            .border(2.dp, NexusIndigoLight.copy(alpha = 0.3f), CircleShape)
        ) {
          Icon(
            imageVector = Icons.Default.Mic,
            contentDescription = "Quick Voice Assistant",
            modifier = Modifier.size(24.dp)
          )
        }
      }
    }
  ) { paddingValues ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(paddingValues)
    ) {
      when (currentTab) {
        NexusNavTab.DASHBOARD -> DashboardScreen(
          database = database,
          onNavigateToMeetings = { currentTab = NexusNavTab.MEETINGS },
          onNavigateToVoice = { currentTab = NexusNavTab.VOICE },
          onNavigateToSchedule = { currentTab = NexusNavTab.SCHEDULE },
          onNavigateToAccount = { currentTab = NexusNavTab.ACCOUNT }
        )
        NexusNavTab.MEETINGS -> LiveMeetingScreen(
          database = database,
          llmEngine = llmEngine,
          voiceManager = voiceManager
        )
        NexusNavTab.VOICE -> VoiceAssistantScreen(
          database = database,
          llmEngine = llmEngine,
          voiceManager = voiceManager
        )
        NexusNavTab.SCHEDULE -> ScheduleScreen(
          database = database
        )
        NexusNavTab.ACCOUNT -> AccountScreen(
          database = database
        )
      }
    }
  }
}

