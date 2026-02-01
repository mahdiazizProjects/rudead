package com.rudead.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkScheme = darkColorScheme(
    primary = Color(0xFF4F46E5),
    secondary = Color(0xFF06B6D4),
    tertiary = Color(0xFFF97316),
    background = Color(0xFF0B1020),
    surface = Color(0xFF111827),
    onPrimary = Color(0xFFFFFFFF),
    onSurface = Color(0xFFF8FAFC),
    outline = Color(0xFF334155)
)

@Composable
fun RudeadTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkScheme,
        content = content
    )
}




