package com.mui.glass

import com.mui.presets.BarPreset
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.Dp

@Composable
internal fun BarGlass(modifier: Modifier, bottom: Boolean, tint: Color, blurRadius: Dp) {
    var pixels by remember { mutableStateOf(IntSize.Zero) }
    val density = LocalDensity.current.density
    val hw = pixels.width / (2f * density)
    val hh = pixels.height / (2f * density)
    Box(modifier.onSizeChanged { pixels = it }) {
        if (hw > 0f && hh > 0f) {
            GlassLens(
                body = GlassBody.FROSTED, frostBlur = blurRadius, samplePage = true, shadow = GlassShadowLevel.NONE,
                shapes = listOf(LensShape(hw, hh, hw, hh, 0f)),
                modifier = Modifier.fillMaxSize()
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithCache {
                        val stops = listOf(Color.Black, Color.Black.copy(alpha = BarPreset.barMidpoint), Color.Transparent)
                        val mask = Brush.verticalGradient(if (bottom) stops.reversed() else stops)
                        onDrawWithContent {
                            drawContent()
                            drawRect(tint)
                            drawRect(mask, blendMode = BlendMode.DstIn)
                        }
                    },
            ) {}
        }
    }
}
