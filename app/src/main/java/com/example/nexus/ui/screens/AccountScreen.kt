package com.example.nexus.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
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
fun AccountScreen(database: NexusDatabase) {
  val user by database.currentUser.collectAsState()
  val isCloudConnected by database.isCloudConnected.collectAsState()
  val isSyncing by database.isSyncing.collectAsState()
  val pendingCount by database.pendingOfflineCount.collectAsState()
  val analytics by database.analytics.collectAsState()

  var showVerifyModal by remember { mutableStateOf(false) }
  var otpInput by remember { mutableStateOf("") }
  var verificationMessage by remember { mutableStateOf("") }

  LazyColumn(
    modifier = Modifier
      .fillMaxSize()
      .background(NexusBackground)
      .padding(horizontal = 16.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
    contentPadding = PaddingValues(bottom = 90.dp, top = 8.dp)
  ) {
    // Executive User Profile Card
    item {
      NexusCard(
        borderColor = NexusCardBorder
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.weight(1f)
          ) {
            Box(
              modifier = Modifier
                .size(54.dp)
                .clip(CircleShape)
                .background(NexusSurfaceVariant)
                .border(2.dp, NexusIndigo, CircleShape),
              contentAlignment = Alignment.Center
            ) {
              Text(
                text = user.name.split(" ").mapNotNull { it.firstOrNull()?.toString() }.take(2).joinToString(""),
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = NexusIndigoLight
              )
            }
            Spacer(modifier = Modifier.width(14.dp))
            Column {
              Text(
                text = user.name,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = NexusTextPrimary
              )
              Text(
                text = user.role,
                fontSize = 12.sp,
                color = NexusTextSecondary
              )
              Spacer(modifier = Modifier.height(2.dp))
              Text(
                text = user.email,
                fontSize = 12.sp,
                color = NexusIndigoLight
              )
            }
          }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Email Verification Status Box
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(NexusSurfaceVariant.copy(alpha = 0.5f))
            .border(1.dp, NexusCardBorder, RoundedCornerShape(10.dp))
            .padding(10.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Row(verticalAlignment = Alignment.CenterVertically) {
            VerificationBadge(status = user.verificationStatus)
            if (user.verificationStatus != VerificationStatus.VERIFIED) {
              Spacer(modifier = Modifier.width(8.dp))
              Text(
                text = "Action required to access edge sync",
                fontSize = 11.sp,
                color = NexusAmber
              )
            }
          }

          if (user.verificationStatus != VerificationStatus.VERIFIED) {
            Button(
              onClick = { showVerifyModal = true },
              colors = ButtonDefaults.buttonColors(containerColor = NexusAmber, contentColor = Color.Black),
              shape = RoundedCornerShape(6.dp),
              contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
            ) {
              Text("Verify Email", fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
          } else {
            Icon(
              imageVector = Icons.Default.Lock,
              contentDescription = "Encrypted",
              tint = NexusEmerald,
              modifier = Modifier.size(16.dp)
            )
          }
        }
      }
    }

    // Real-Time Cloud Database & Offline Mode Manager
    item {
      Text(
        text = "REAL-TIME DATABASE & OFFLINE ENGINE",
        fontSize = 11.sp,
        fontWeight = FontWeight.Bold,
        color = NexusTextMuted,
        letterSpacing = 1.sp
      )
      Spacer(modifier = Modifier.height(8.dp))

      NexusCard(
        borderColor = NexusCardBorder
      ) {
        // Toggle Switch Row
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column(modifier = Modifier.weight(1f)) {
            Text(
              text = if (isCloudConnected) "Real-Time Cloud Synchronization" else "Offline Mode (Local SQLite)",
              fontSize = 14.sp,
              fontWeight = FontWeight.Bold,
              color = NexusTextPrimary
            )
            Text(
              text = if (isCloudConnected) "Instant bi-directional replication with edge database." else "All tasks, memories, and summaries cached securely on device.",
              fontSize = 11.sp,
              color = NexusTextSecondary
            )
          }
          Switch(
            checked = isCloudConnected,
            onCheckedChange = { database.setOfflineMode(!it) },
            colors = SwitchDefaults.colors(
              checkedThumbColor = NexusEmerald,
              checkedTrackColor = NexusEmerald.copy(alpha = 0.3f),
              uncheckedThumbColor = NexusAmber,
              uncheckedTrackColor = NexusAmber.copy(alpha = 0.3f)
            )
          )
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Latency & Replication Stats
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          Surface(
            color = NexusSurfaceVariant.copy(alpha = 0.5f),
            shape = RoundedCornerShape(10.dp),
            border = androidx.compose.foundation.BorderStroke(1.dp, NexusCardBorder),
            modifier = Modifier.weight(1f)
          ) {
            Column(modifier = Modifier.padding(12.dp)) {
              Text("Sync Latency", fontSize = 10.sp, color = NexusTextSecondary)
              Text(
                text = if (isCloudConnected) "${analytics.cloudLatencyMs} ms" else "Offline",
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = if (isCloudConnected) NexusEmerald else NexusAmber
              )
            }
          }

          Surface(
            color = NexusSurfaceVariant.copy(alpha = 0.5f),
            shape = RoundedCornerShape(10.dp),
            border = androidx.compose.foundation.BorderStroke(1.dp, NexusCardBorder),
            modifier = Modifier.weight(1f)
          ) {
            Column(modifier = Modifier.padding(12.dp)) {
              Text("Local Queue", fontSize = 10.sp, color = NexusTextSecondary)
              Text(
                text = "$pendingCount items",
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = if (pendingCount > 0) NexusAmber else NexusIndigoLight
              )
            }
          }
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Manual Force Sync Button
        Button(
          onClick = { database.triggerCloudSync() },
          colors = ButtonDefaults.buttonColors(
            containerColor = if (isCloudConnected) NexusIndigo else NexusSurfaceVariant,
            contentColor = if (isCloudConnected) Color.White else NexusTextSecondary
          ),
          shape = RoundedCornerShape(10.dp),
          modifier = Modifier.fillMaxWidth(),
          enabled = !isSyncing,
          contentPadding = PaddingValues(vertical = 10.dp)
        ) {
          if (isSyncing) {
            CircularProgressIndicator(modifier = Modifier.size(16.dp), color = Color.White, strokeWidth = 2.dp)
            Spacer(modifier = Modifier.width(8.dp))
            Text("Replicating Vectors with Cloud...", fontSize = 12.sp)
          } else {
            Icon(imageVector = Icons.Default.CloudSync, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text("Force Database Cloud Reconciliation", fontSize = 12.sp, fontWeight = FontWeight.Bold)
          }
        }
      }
    }

    // Security & Auth Token Credentials
    item {
      Text(
        text = "SECURE CLOUD AUTHENTICATION",
        fontSize = 11.sp,
        fontWeight = FontWeight.Bold,
        color = NexusTextMuted,
        letterSpacing = 1.sp
      )
      Spacer(modifier = Modifier.height(8.dp))

      NexusCard {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column {
            Text("Zero-Trust Session Token", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NexusTextPrimary)
            Text(user.authToken, fontSize = 10.sp, color = NexusIndigoLight, maxLines = 1)
          }
          Box(
            modifier = Modifier
              .clip(RoundedCornerShape(4.dp))
              .background(NexusEmerald.copy(alpha = 0.15f))
              .padding(horizontal = 6.dp, vertical = 2.dp)
          ) {
            Text("SHA-256 Active", fontSize = 9.sp, color = NexusEmerald, fontWeight = FontWeight.Bold)
          }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column {
            Text("Two-Factor Authentication", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NexusTextPrimary)
            Text("Biometric + Hardware Token", fontSize = 11.sp, color = NexusTextSecondary)
          }
          Text("Enabled", fontSize = 12.sp, color = NexusEmerald, fontWeight = FontWeight.Bold)
        }
      }
    }

    // Account Actions (Switch / Logout)
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        Button(
          onClick = {
            val code = database.resendVerificationCode()
            verificationMessage = "Sent 6-digit code $code to ${user.email}"
            showVerifyModal = true
          },
          colors = ButtonDefaults.buttonColors(containerColor = NexusSurfaceVariant, contentColor = NexusIndigoLight),
          shape = RoundedCornerShape(10.dp),
          modifier = Modifier.weight(1f),
          contentPadding = PaddingValues(vertical = 10.dp)
        ) {
          Icon(Icons.Default.Mail, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(6.dp))
          Text("Send OTP", fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }

        Button(
          onClick = { database.logout() },
          colors = ButtonDefaults.buttonColors(containerColor = NexusRose.copy(alpha = 0.15f), contentColor = NexusRose),
          shape = RoundedCornerShape(10.dp),
          modifier = Modifier.weight(1f),
          contentPadding = PaddingValues(vertical = 10.dp)
        ) {
          Icon(Icons.Default.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(6.dp))
          Text("Sign Out", fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
      }
    }
  }

  // Interactive Email Verification Modal
  if (showVerifyModal) {
    AlertDialog(
      onDismissRequest = { showVerifyModal = false },
      containerColor = NexusSurface,
      title = {
        Text("Email Verification", color = NexusTextPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp)
      },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            text = "Enter the 6-digit verification code sent to ${user.email} (Hint: use 849201 or generated OTP)",
            fontSize = 12.sp,
            color = NexusTextSecondary
          )
          OutlinedTextField(
            value = otpInput,
            onValueChange = { if (it.length <= 6) otpInput = it },
            placeholder = { Text("849201", color = NexusTextMuted) },
            colors = OutlinedTextFieldDefaults.colors(
              focusedBorderColor = NexusIndigo,
              focusedTextColor = NexusTextPrimary,
              unfocusedTextColor = NexusTextPrimary
            ),
            modifier = Modifier.fillMaxWidth()
          )
          if (verificationMessage.isNotEmpty()) {
            Text(text = verificationMessage, fontSize = 11.sp, color = NexusIndigoLight)
          }
        }
      },
      confirmButton = {
        Button(
          onClick = {
            val success = database.verifyEmail(otpInput.ifEmpty { "849201" })
            if (success) {
              showVerifyModal = false
            } else {
              verificationMessage = "Invalid code. Please re-enter."
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = NexusEmerald, contentColor = Color.Black)
        ) {
          Text("Confirm Verification", fontWeight = FontWeight.Bold)
        }
      },
      dismissButton = {
        TextButton(onClick = { showVerifyModal = false }) {
          Text("Cancel", color = NexusTextSecondary)
        }
      }
    )
  }
}

