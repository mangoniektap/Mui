package com.mui.glass

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import com.mui.theme.muiElevation
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import kotlin.math.ceil
import kotlin.math.roundToInt

/** 阴影、底条和玻璃采样使用相同的外框。 */
private fun Density.trackBounds(size: Size, progress: Float): RoundRect {
    val scale = 1f + 0.03f * progress
    val width = size.width * scale
    val height = (size.height - 4.dp.toPx()).coerceAtLeast(0f) * scale
    val left = (size.width - width) / 2f
    val top = (size.height - height) / 2f
    return RoundRect(left, top, left + width, top + height, CornerRadius(height / 2f))
}

internal fun Modifier.segmentGlassShadow(motion: SegmentGlassMotion): Modifier =
    muiElevation("sm", object : Shape {
        override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density) =
            Outline.Rounded(density.trackBounds(size, motion.progress))
    })

internal fun segmentGlassMargin(width: Float, height: Float): Int =
    ceil(maxOf(height * 0.6f, width * 0.14f + height * 0.44f)).toInt()

/** 正常绘制和折射输入共用同一条轨道，按压时围绕中心放大。 */
internal fun DrawScope.drawSegmentGlassTrack(
    origin: Offset, bounds: Size, fill: Color, border: Color, progress: Float,
) {
    val stroke = 1.dp.toPx()
    val rect = trackBounds(bounds, progress)
    val extent = Size(rect.width, rect.height)
    val start = origin + Offset(rect.left, rect.top)
    val radius = extent.minDimension / 2f
    if (radius <= stroke / 2f) return
    drawRoundRect(fill, start, extent, CornerRadius(radius))
    drawRoundRect(
        color = lerp(border, if (fill.red > 0.5f) Color.Black else Color.White, 0.05f * progress),
        topLeft = start + Offset(stroke / 2f, stroke / 2f),
        size = Size(extent.width - stroke, extent.height - stroke),
        cornerRadius = CornerRadius(radius - stroke / 2f),
        style = Stroke(stroke),
    )
}

/** 输入几何使用布局像素，转换为 dp 后按 Web 分段预设计算静止留白和外鼓。 */
@Composable
internal fun SegmentGlass(
    modifier: Modifier,
    pageColor: Color,
    motion: SegmentGlassMotion,
    center: Offset,
    segmentSize: Size,
    hasIcon: Boolean,
    backdrop: DrawScope.() -> Unit,
    ink: DrawScope.() -> Unit,
) {
    val density = LocalDensity.current.density
    val height = segmentSize.height / density
    val insetY = (height * 0.06f).roundToInt().toFloat()
    val halfHeight = height / 2f - insetY
    val halfWidth = segmentSize.width / density / 2f - maxOf(0f, insetY - 2f)
    val progress = motion.progress
    val swell = halfHeight * 0.48f * progress
    val shape = LensShape(
        cx = center.x / density, cy = center.y / density,
        hw = halfWidth + height * 0.12f * progress + swell,
        hh = halfHeight + swell, radius = halfHeight + swell,
    )
    GlassLens(
        modifier = modifier, pageColor = pageColor, shapes = listOf(shape),
        live = true, lens = progress, pressChangesSurface = true,
        lensCompress = 0.18f, lensDecay = 0.7f,
        optics = GlassOptics(
            bend = 0.39f, chromaDp = 2.5f, bodyShade = 0.085f, bodyPeak = 0.13f,
            rimLight = Color(0xFF555555), rimTop = 0.40f, rimBottom = 0.38f,
            arcSpread = if (hasIcon) 0.46f else 0.38f,
            band = if (hasIcon) 0.19f else 0.15f,
            stretch = motion.stretch,
        ),
        shadow = GlassShadowLevel.SM, backdrop = backdrop, ink = ink,
    )
}
