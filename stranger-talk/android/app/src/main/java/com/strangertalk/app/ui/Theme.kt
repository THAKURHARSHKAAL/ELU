package com.strangertalk.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.strangertalk.app.R

val Coral = Color(0xFFFF8A65)
val Mint = Color(0xFF9ED9C3)
private val Night = Color(0xFF10201E)
private val Ink = Color(0xFF10201E)
private val Cream = Color(0xFFF3EFE4)

private val colors = darkColorScheme(
    primary = Coral, onPrimary = Ink,
    primaryContainer = Color(0xFF5A3226), onPrimaryContainer = Color(0xFFFFDCCF),
    secondary = Mint, onSecondary = Ink,
    secondaryContainer = Color(0xFF2B4D46), onSecondaryContainer = Color(0xFFD5F2E7),
    background = Night, onBackground = Cream,
    surface = Night, onSurface = Cream, onSurfaceVariant = Color(0xFFABC0B9),
    surfaceContainerLowest = Night, surfaceContainerLow = Color(0xFF172A27),
    surfaceContainer = Color(0xFF1B312D), surfaceContainerHigh = Color(0xFF223B36),
    surfaceContainerHighest = Color(0xFF2A4640),
    outline = Color(0xFF7C958D), outlineVariant = Color(0xFF35514A),
    error = Color(0xFFFF7B72), onError = Ink,
)

@OptIn(ExperimentalTextApi::class)
private fun bricolage(weight: FontWeight) =
    Font(R.font.bricolage, weight, variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)))

private val Display = FontFamily(bricolage(FontWeight.SemiBold), bricolage(FontWeight.Bold))

private val type = Typography().run {
    fun TextStyle.display(weight: FontWeight, size: Int, line: Int) = copy(
        fontFamily = Display, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp, letterSpacing = (-0.3).sp,
    )
    copy(
        displaySmall = displaySmall.display(FontWeight.Bold, 38, 42),
        headlineMedium = headlineMedium.display(FontWeight.Bold, 28, 34),
        titleLarge = titleLarge.display(FontWeight.SemiBold, 21, 27),
        bodyLarge = bodyLarge.copy(letterSpacing = 0.sp),
    )
}

@Composable
fun TalkTheme(content: @Composable () -> Unit) = MaterialTheme(colors, typography = type, content = content)

private val discs = listOf(0xFF7E57C2, 0xFFE0A93B, 0xFF4FA3D1, 0xFFD96C8A, 0xFF5DAE7E, 0xFFE07B4C).map(::Color)

/** A person's emoji on a colour that follows from their name. */
@Composable
fun Avatar(emoji: String, name: String, size: Dp, modifier: Modifier = Modifier) {
    val color = discs[Math.floorMod(name.hashCode(), discs.size)]
    Box(modifier.size(size).clip(CircleShape).background(color), Alignment.Center) {
        // Sized to the disc, so it ignores the phone's font scale.
        val emojiSize = with(LocalDensity.current) { (size * 0.54f).toSp() }
        Text(emoji, fontSize = emojiSize, lineHeight = emojiSize * 1.2f, modifier = Modifier.clearAndSetSemantics { })
    }
}
