package com.rudead.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object K {
    val Night = Color(0xFF0B1020)
    val Surface = Color(0xFF141B2E)
    val Line = Color(0xFF222B45)
    val Amber = Color(0xFFFFB547)
    val Coral = Color(0xFFFF8A6B)
    val Flame = Color(0xFFFFF1CF)
    val Sage = Color(0xFF7FD6A4)
    val Text = Color(0xFFF6F1E7)
    val Muted = Color(0xFFB7C0D2)
    val Quiet = Color(0xFF9AA6BD)
    val Brass = Color(0xFFC88B35)
    val Iron = Color(0xFF6C7898)
    val Cap = Color(0xFF232C48)
    val OnAmber = Color(0xFF1A1206)
}

private val scheme = darkColorScheme(
    primary = K.Amber,
    onPrimary = K.OnAmber,
    background = K.Night,
    onBackground = K.Text,
    surface = K.Surface,
    onSurface = K.Text,
    onSurfaceVariant = K.Muted,
    outline = K.Line,
    error = K.Coral,
)

private val type = Typography(
    displaySmall = TextStyle(fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp, lineHeight = 36.sp),
    headlineSmall = TextStyle(fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 30.sp),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
)

@Composable
fun KeeperTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = scheme, typography = type, content = content)
