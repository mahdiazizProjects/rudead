package com.rudead.app.ui

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import com.rudead.app.ui.theme.K

/**
 * The lantern. `burn` is 1 when freshly lit and falls towards 0 as quiet time uses up the
 * person's window. The glow shrinks, the flame lowers and turns from amber to coral.
 */
@Composable
fun Lantern(burn: Float, modifier: Modifier = Modifier) {
    val b = burn.coerceIn(0f, 1f)
    val t = rememberInfiniteTransition(label = "lantern")
    val flicker by t.animateFloat(0.94f, 1.06f, infiniteRepeatable(tween(1400, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "flicker")
    val sway by t.animateFloat(-1.5f, 1.5f, infiniteRepeatable(tween(3000, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "sway")
    val flame = lerp(K.Coral, K.Amber, b)

    Canvas(modifier) {
        val u = size.minDimension / 210f // drawing units: 140 x 210 lantern
        val cx = size.width / 2f
        val top = (size.height - 210f * u) / 2f
        fun p(x: Float, y: Float) = Offset(cx + (x - 70f) * u, top + y * u)

        // Glow behind the glass
        drawCircle(
            Brush.radialGradient(listOf(flame.copy(alpha = 0.55f * (0.25f + 0.75f * b)), Color.Transparent), center = p(70f, 100f), radius = 120f * u * (0.6f + 0.4f * b)),
            radius = 120f * u, center = p(70f, 100f),
        )
        rotate(sway, pivot = p(70f, 0f)) {
            drawCircle(K.Iron, radius = 9f * u, center = p(70f, 12f), style = Stroke(3f * u))
            drawPath(Path().apply { moveTo(p(44f, 42f).x, p(44f, 42f).y); lineTo(p(96f, 42f).x, p(96f, 42f).y); lineTo(p(88f, 24f).x, p(88f, 24f).y); lineTo(p(52f, 24f).x, p(52f, 24f).y); close() }, K.Cap)
            drawRoundRect(flame.copy(alpha = 0.08f + 0.14f * b), topLeft = p(36f, 42f), size = Size(68f * u, 118f * u), cornerRadius = CornerRadius(16f * u))
            drawRoundRect(K.Brass, topLeft = p(36f, 42f), size = Size(68f * u, 118f * u), cornerRadius = CornerRadius(16f * u), style = Stroke(3f * u))

            // Flame: its tip drops as the lantern burns down
            val tip = 74f + 26f * (1f - b)
            val h = (134f - tip) * flicker
            val base = 134f
            val flamePath = Path().apply {
                moveTo(p(70f, base - h).x, p(70f, base - h).y)
                cubicTo(p(86f, base - h * 0.6f).x, p(86f, base - h * 0.6f).y, p(92f, base - h * 0.33f).x, p(92f, base - h * 0.33f).y, p(82f, base - 4f).x, p(82f, base - 4f).y)
                cubicTo(p(77f, base + 4f).x, p(77f, base + 4f).y, p(63f, base + 4f).x, p(63f, base + 4f).y, p(58f, base - 4f).x, p(58f, base - 4f).y)
                cubicTo(p(48f, base - h * 0.33f).x, p(48f, base - h * 0.33f).y, p(54f, base - h * 0.6f).x, p(54f, base - h * 0.6f).y, p(70f, base - h).x, p(70f, base - h).y)
                close()
            }
            drawPath(flamePath, flame)
            drawCircle(K.Flame, radius = 6f * u * (0.5f + 0.5f * b), center = p(70f, base - 8f))
            drawRoundRect(K.Cap, topLeft = p(30f, 160f), size = Size(80f * u, 16f * u), cornerRadius = CornerRadius(6f * u))
        }
    }
}
