package com.example.nexus.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.nexus.model.*
import com.example.ui.theme.*

@Composable
fun NexusHeader(
  user: UserAccount,
  isCloudConnected: Boolean,
  isSyncing: Boolean,
  pendingOfflineCount: Int,
  onToggleOffline: () -> Unit,
  onSyncClick: () -> Unit,
  onUserClick: () -> Unit
) {
  Surface(
    color = NexusBackground,
    modifier = Modifier.fillMaxWidth()
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .border(1.dp, NexusCardBorder)
        .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        // App Branding
        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.clickable { onUserClick() }
        ) {
          Box(
            modifier = Modifier
              .size(34.dp)
              .clip(RoundedCornerShape(8.dp))
              .background(NexusIndigo)
              .padding(6.dp),
            contentAlignment = Alignment.Center
          ) {
            Box(
              modifier = Modifier
                .size(16.dp)
                .border(2.dp, Color.White, RoundedCornerShape(3.dp))
            )
          }
          Spacer(modifier = Modifier.width(10.dp))
          Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Text(
                text = "NeXuS",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = NexusTextPrimary,
                letterSpacing = (-0.5).sp
              )
              Spacer(modifier = Modifier.width(6.dp))
              Box(
                modifier = Modifier
                  .clip(RoundedCornerShape(4.dp))
                  .background(NexusIndigo.copy(alpha = 0.2f))
                  .border(1.dp, NexusIndigo.copy(alpha = 0.4f), RoundedCornerShape(4.dp))
                  .padding(horizontal = 5.dp, vertical = 1.dp)
              ) {
                Text(
                  text = "5.3 PRO",
                  fontSize = 9.sp,
                  fontWeight = FontWeight.Bold,
                  color = NexusIndigoLight
                )
              }
            }
            Text(
              text = "AI Executive Engine",
              fontSize = 11.sp,
              color = NexusTextSecondary
            )
          }
        }

        // Status Indicators & User Profile
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          // Cloud / Offline Toggle Pill
          Box(
            modifier = Modifier
              .clip(RoundedCornerShape(20.dp))
              .background(NexusSurfaceVariant.copy(alpha = 0.6f))
              .border(
                1.dp,
                if (isCloudConnected) NexusEmerald.copy(alpha = 0.4f) else NexusAmber.copy(alpha = 0.4f),
                RoundedCornerShape(20.dp)
              )
              .clickable { onToggleOffline() }
              .padding(horizontal = 10.dp, vertical = 5.dp)
          ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Box(
                modifier = Modifier
                  .size(7.dp)
                  .clip(CircleShape)
                  .background(if (isCloudConnected) NexusEmerald else NexusAmber)
              )
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = if (isCloudConnected) "Cloud Auth: Verified" else "Offline ($pendingOfflineCount)",
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = if (isCloudConnected) NexusEmerald else NexusAmber
              )
            }
          }

          // Manual Sync Action
          IconButton(
            onClick = onSyncClick,
            modifier = Modifier
              .size(34.dp)
              .clip(RoundedCornerShape(8.dp))
              .background(NexusSurfaceVariant)
              .border(1.dp, NexusCardBorder, RoundedCornerShape(8.dp))
          ) {
            if (isSyncing) {
              CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                color = NexusIndigo,
                strokeWidth = 2.dp
              )
            } else {
              Icon(
                imageVector = Icons.Default.Sync,
                contentDescription = "Sync Cloud",
                tint = NexusIndigoLight,
                modifier = Modifier.size(18.dp)
              )
            }
          }

          // User Profile Quick Avatar with Sleek Gradient Ring
          Box(
            modifier = Modifier
              .size(36.dp)
              .clip(CircleShape)
              .background(
                Brush.linearGradient(
                  colors = listOf(NexusIndigo, NexusCyan)
                )
              )
              .border(2.dp, NexusSurfaceVariant, CircleShape)
              .clickable { onUserClick() },
            contentAlignment = Alignment.Center
          ) {
            Text(
              text = user.name.split(" ").mapNotNull { it.firstOrNull()?.toString() }.take(2).joinToString(""),
              fontSize = 12.sp,
              fontWeight = FontWeight.Bold,
              color = Color.White
            )
          }
        }
      }
    }
  }
}

@Composable
fun SyncNotificationBanner(
  isCloudConnected: Boolean,
  pendingCount: Int,
  isSyncing: Boolean,
  onSyncNow: () -> Unit
) {
  if (!isCloudConnected || pendingCount > 0) {
    Surface(
      color = if (!isCloudConnected) NexusAmber.copy(alpha = 0.12f) else NexusIndigo.copy(alpha = 0.12f),
      modifier = Modifier.fillMaxWidth()
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .border(1.dp, if (!isCloudConnected) NexusAmber.copy(alpha = 0.25f) else NexusIndigo.copy(alpha = 0.25f))
          .padding(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.weight(1f)
        ) {
          Icon(
            imageVector = if (!isCloudConnected) Icons.Default.CloudOff else Icons.Default.CloudQueue,
            contentDescription = null,
            tint = if (!isCloudConnected) NexusAmber else NexusIndigoLight,
            modifier = Modifier.size(16.dp)
          )
          Spacer(modifier = Modifier.width(8.dp))
          Text(
            text = if (!isCloudConnected) "Offline Mode Active • Local SQLite Queue ($pendingCount pending)"
            else "Syncing $pendingCount changes with Real-time Cloud DB...",
            fontSize = 11.sp,
            color = NexusTextPrimary,
            maxLines = 1
          )
        }
        if (isCloudConnected && pendingCount > 0) {
          TextButton(
            onClick = onSyncNow,
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
          ) {
            Text("Sync Now", fontSize = 11.sp, color = NexusIndigoLight, fontWeight = FontWeight.Bold)
          }
        }
      }
    }
  }
}

@Composable
fun NexusCard(
  modifier: Modifier = Modifier,
  borderColor: Color = NexusCardBorder,
  onClick: (() -> Unit)? = null,
  content: @Composable ColumnScope.() -> Unit
) {
  val baseModifier = modifier
    .fillMaxWidth()
    .clip(RoundedCornerShape(16.dp))
    .background(NexusSurface)
    .border(1.dp, borderColor, RoundedCornerShape(16.dp))
    .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)
    .padding(18.dp)

  Column(modifier = baseModifier, content = content)
}

@Composable
fun KpiMetricCard(
  title: String,
  value: String,
  subtitle: String,
  icon: ImageVector,
  accentColor: Color,
  progressPercentage: Float = 0.85f,
  modifier: Modifier = Modifier
) {
  NexusCard(
    modifier = modifier,
    borderColor = NexusCardBorder
  ) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.Top
    ) {
      Text(
        text = title,
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        color = NexusTextMuted
      )
      Box(
        modifier = Modifier
          .size(24.dp)
          .clip(RoundedCornerShape(6.dp))
          .background(accentColor.copy(alpha = 0.12f)),
        contentAlignment = Alignment.Center
      ) {
        Icon(
          imageVector = icon,
          contentDescription = null,
          tint = accentColor,
          modifier = Modifier.size(14.dp)
        )
      }
    }
    Spacer(modifier = Modifier.height(8.dp))
    Text(
      text = value,
      fontSize = 24.sp,
      fontWeight = FontWeight.Bold,
      color = NexusTextPrimary
    )
    Spacer(modifier = Modifier.height(4.dp))
    // Sleek progress bar
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .height(4.dp)
        .clip(RoundedCornerShape(2.dp))
        .background(NexusSurfaceVariant)
    ) {
      Box(
        modifier = Modifier
          .fillMaxWidth(progressPercentage.coerceIn(0.1f, 1.0f))
          .fillMaxHeight()
          .background(accentColor)
      )
    }
    Spacer(modifier = Modifier.height(6.dp))
    Text(
      text = subtitle,
      fontSize = 10.sp,
      color = accentColor,
      fontWeight = FontWeight.Medium
    )
  }
}

@Composable
fun SoundWaveVisualizer(
  amplitudes: List<Float>,
  isActive: Boolean,
  waveColor: Color = NexusIndigo,
  modifier: Modifier = Modifier
) {
  val infiniteTransition = rememberInfiniteTransition(label = "wave")
  val pulse by infiniteTransition.animateFloat(
    initialValue = 0.35f,
    targetValue = 1.0f,
    animationSpec = infiniteRepeatable(
      animation = tween(600, easing = LinearEasing),
      repeatMode = RepeatMode.Reverse
    ),
    label = "pulse"
  )

  Row(
    modifier = modifier
      .fillMaxWidth()
      .height(36.dp),
    horizontalArrangement = Arrangement.SpaceEvenly,
    verticalAlignment = Alignment.CenterVertically
  ) {
    amplitudes.forEachIndexed { index, amp ->
      val animatedHeight = if (isActive) {
        (amp * pulse * 32.dp.value).coerceIn(4f, 32f).dp
      } else {
        4.dp
      }
      Box(
        modifier = Modifier
          .width(3.dp)
          .height(animatedHeight)
          .clip(RoundedCornerShape(2.dp))
          .background(
            if (isActive) waveColor else NexusCardBorder
          )
      )
    }
  }
}

@Composable
fun AnalyticalTrendChart(
  dataPoints: List<Int>,
  lineColor: Color = NexusIndigo,
  modifier: Modifier = Modifier
) {
  Canvas(
    modifier = modifier
      .fillMaxWidth()
      .height(130.dp)
      .padding(vertical = 8.dp)
  ) {
    if (dataPoints.isEmpty()) return@Canvas
    val maxVal = (dataPoints.maxOrNull() ?: 100).toFloat().coerceAtLeast(100f)
    val minVal = (dataPoints.minOrNull() ?: 0).toFloat().coerceAtMost(50f)
    val range = (maxVal - minVal).coerceAtLeast(1f)

    val stepX = size.width / (dataPoints.size - 1).coerceAtLeast(1)
    val path = Path()
    val fillPath = Path()

    dataPoints.forEachIndexed { i, value ->
      val x = i * stepX
      val normalized = (value - minVal) / range
      val y = size.height - (normalized * (size.height - 20f)) - 10f

      if (i == 0) {
        path.moveTo(x, y)
        fillPath.moveTo(x, size.height)
        fillPath.lineTo(x, y)
      } else {
        val prevX = (i - 1) * stepX
        val prevNormalized = (dataPoints[i - 1] - minVal) / range
        val prevY = size.height - (prevNormalized * (size.height - 20f)) - 10f
        val controlX1 = prevX + (x - prevX) / 2
        path.cubicTo(controlX1, prevY, controlX1, y, x, y)
        fillPath.cubicTo(controlX1, prevY, controlX1, y, x, y)
      }
    }

    fillPath.lineTo(size.width, size.height)
    fillPath.close()

    // Draw gradient fill
    drawPath(
      path = fillPath,
      brush = Brush.verticalGradient(
        colors = listOf(lineColor.copy(alpha = 0.35f), Color.Transparent),
        startY = 0f,
        endY = size.height
      )
    )

    // Draw main trend curve
    drawPath(
      path = path,
      color = lineColor,
      style = Stroke(width = 3.dp.toPx())
    )

    // Draw data points
    dataPoints.forEachIndexed { i, value ->
      val x = i * stepX
      val normalized = (value - minVal) / range
      val y = size.height - (normalized * (size.height - 20f)) - 10f
      drawCircle(
        color = NexusBackground,
        radius = 5.dp.toPx(),
        center = Offset(x, y)
      )
      drawCircle(
        color = lineColor,
        radius = 3.dp.toPx(),
        center = Offset(x, y)
      )
    }
  }
}

@Composable
fun PriorityBadge(priority: TaskPriority) {
  val (color, text) = when (priority) {
    TaskPriority.CRITICAL -> NexusRose to "CRITICAL"
    TaskPriority.HIGH -> NexusAmber to "HIGH"
    TaskPriority.MEDIUM -> NexusIndigoLight to "MEDIUM"
    TaskPriority.LOW -> NexusEmerald to "LOW"
  }

  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(6.dp))
      .background(color.copy(alpha = 0.12f))
      .border(1.dp, color.copy(alpha = 0.3f), RoundedCornerShape(6.dp))
      .padding(horizontal = 7.dp, vertical = 3.dp)
  ) {
    Text(
      text = text,
      fontSize = 10.sp,
      fontWeight = FontWeight.Bold,
      color = color
    )
  }
}

@Composable
fun VerificationBadge(status: VerificationStatus, onClick: (() -> Unit)? = null) {
  val (color, icon, text) = when (status) {
    VerificationStatus.VERIFIED -> Triple(NexusEmerald, Icons.Default.Verified, "Cloud Auth: Verified")
    VerificationStatus.PENDING -> Triple(NexusAmber, Icons.Default.HourglassTop, "Verification Pending")
    VerificationStatus.UNVERIFIED -> Triple(NexusRose, Icons.Default.GppBad, "Unverified")
  }

  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(20.dp))
      .background(color.copy(alpha = 0.12f))
      .border(1.dp, color.copy(alpha = 0.3f), RoundedCornerShape(20.dp))
      .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)
      .padding(horizontal = 9.dp, vertical = 3.dp)
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Box(
        modifier = Modifier
          .size(6.dp)
          .clip(CircleShape)
          .background(color)
      )
      Spacer(modifier = Modifier.width(6.dp))
      Text(
        text = text,
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        color = color
      )
    }
  }
}

