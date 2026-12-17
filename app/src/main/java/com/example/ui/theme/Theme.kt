package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
  primary = NexusTeal,
  onPrimary = NexusBackground,
  primaryContainer = NexusSurfaceVariant,
  onPrimaryContainer = NexusTeal,
  secondary = NexusPurple,
  onSecondary = Color.White,
  secondaryContainer = Color(0xFF2E1065),
  onSecondaryContainer = Color(0xFFE9D5FF),
  tertiary = NexusEmerald,
  onTertiary = Color.White,
  background = NexusBackground,
  onBackground = NexusTextPrimary,
  surface = NexusSurface,
  onSurface = NexusTextPrimary,
  surfaceVariant = NexusSurfaceVariant,
  onSurfaceVariant = NexusTextSecondary,
  outline = NexusCardBorder,
  error = NexusRose,
  onError = Color.White
)

private val LightColorScheme = DarkColorScheme // NeXuS defaults to dark executive mode

@Composable
fun MyApplicationTheme(
  darkTheme: Boolean = isSystemInDarkTheme(),
  dynamicColor: Boolean = false,
  content: @Composable () -> Unit,
) {
  MaterialTheme(
    colorScheme = DarkColorScheme,
    typography = Typography,
    content = content
  )
}
