package com.mui.glass

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import com.mui.presets.InputPreset
import androidx.compose.ui.unit.dp

internal fun selectGlassHighlight(ink: Color, selected: Boolean, highlighted: Boolean) = when {
    selected -> ink.copy(alpha = InputPreset.inputSelectionAlpha)
    highlighted -> ink.copy(alpha = InputPreset.inputHighlightAlpha)
    else -> Color.Transparent
}

/** 从原文字所在行向上下揭开面板。只动裁剪边界，不缩放字形和坐标系。 */
@Composable
internal fun selectGlassReveal(centerPx: Float): Modifier {
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        progress.animateTo(1f, tween(235, easing = CubicBezierEasing(.25f, .45f, .22f, 1f)))
    }
    return Modifier
        .drawWithContent {
            val p = progress.value
            if (p >= 1f) {
                drawContent()
                return@drawWithContent
            }
            val remaining = 1f - minOf(1f, p / .82f)
            val margin = 16.dp.toPx() * ((p-.82f)/.18f).coerceIn(0f,1f)
            val top = (centerPx - 18.dp.toPx()).coerceAtLeast(0f) * remaining - margin
            val bottom = size.height - (size.height-centerPx-18.dp.toPx()).coerceAtLeast(0f) * remaining + margin
            val radius = (10f+8f*remaining).dp.toPx()
            val mask = Path().apply {
                addRoundRect(RoundRect(-margin,top,size.width+margin,bottom,CornerRadius(radius)))
            }
            clipPath(mask) { this@drawWithContent.drawContent() }
        }
}
