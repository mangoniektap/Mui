package com.mui.glass

import com.mui.presets.SegmentPreset

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalGlassPalette
import com.mui.theme.muiElevation
import kotlin.math.ceil
import kotlin.math.roundToInt

/** 阴影、底条和玻璃采样使用相同的外框。 */
private fun Density.trackBounds(size: Size, progress: Float): RoundRect {
    val scale = 1f + SegmentPreset.segmentGrow * progress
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

/** The moving lens samples the page itself, so only the track tint and rim need repainting. */
internal class SegmentTrack(
    private val source: GlassBackdropLayer?,
    private val fill: Color,
    private val border: Color,
) {
    @Composable
    fun Surface(modifier: Modifier, progress: Float) {
        var pixels by remember { mutableStateOf(IntSize.Zero) }
        val density = LocalDensity.current.density
        val hw = pixels.width / (2f * density)
        val hh = pixels.height / (2f * density)
        Box(modifier) {
            if (hw > 0f && hh > 0f) {
                GlassLens(
                    body = GlassBody.FROSTED, samplePage = true, shadow = GlassShadowLevel.NONE,
                    modifier = Modifier.fillMaxSize().padding(vertical = 2.dp).graphicsLayer {
                        scaleX = 1f + SegmentPreset.segmentGrow * progress
                        scaleY = scaleX
                    },
                    shapes = listOf(LensShape(hw, hh, hw, hh, minOf(hw, hh))),
                ) {}
            }
            Box(Modifier.fillMaxSize().drawWithCache {
                onDrawBehind { paint(this, size, progress) }
            }.padding(vertical = 2.dp).onSizeChanged { pixels = it })
        }
    }

    /** 无采样源时只补缩小的轮廓，避免把下方已有的底色叠加两遍。 */
    fun refract(scope: DrawScope, offset: Offset, bounds: Size, progress: Float) {
        val sampled = source?.origin != null
        if (!sampled && progress == 0f) return
        scope.scale(1f - SegmentCompression * progress, scope.center) {
            translate(offset.x, offset.y) {
                paint(this, bounds, progress, outlineOnly = !sampled)
            }
        }
    }

    private fun paint(
        scope: DrawScope, bounds: Size, progress: Float,
        outlineOnly: Boolean = false,
    ) = with(scope) {
        val stroke = 1.dp.toPx()
        val rect = trackBounds(bounds, progress)
        val radius = minOf(rect.width, rect.height) / 2f
        if (radius <= stroke) return@with
        val start = Offset(rect.left, rect.top)
        if (!outlineOnly) {
            drawRoundRect(fill, start + Offset(stroke, stroke),
                Size(rect.width - 2 * stroke, rect.height - 2 * stroke), CornerRadius(radius - stroke))
        }
        val rim = if (outlineOnly) border.copy(alpha = border.alpha * progress) else border
        drawRoundRect(rim, start + Offset(stroke / 2f, stroke / 2f),
            Size(rect.width - stroke, rect.height - stroke), CornerRadius(radius - stroke / 2f),
            style = Stroke(stroke))
    }
}

/** Web 轨道使用半透明 popover，按压时混入主题高光并加深描边。 */
@Composable
internal fun segmentTrack(progress: Float, colors: GlassColors): SegmentTrack {
    val base = colors.tint
    val light = LocalGlassPalette.current.rimLight
    val weight = (if (colors.dark) SegmentPreset.segmentTrackLightDark else SegmentPreset.segmentTrackLight) * progress
    val alpha = base.alpha * (1f - weight) + light.alpha * weight
    val fill = lerp(base, light, light.alpha * weight / alpha.coerceAtLeast(0.001f)).copy(alpha = alpha)
    return SegmentTrack(LocalGlassBackdrop.current, fill,
        colors.ink.copy(alpha = SegmentPreset.segmentBorderAlpha + SegmentPreset.segmentBorderPress * progress))
}

/** 输入几何使用布局像素，转换为 dp 后按 Web 分段预设计算静止留白和外鼓。 */
@Composable
internal fun SegmentGlass(
    modifier: Modifier,
    motion: SegmentGlassMotion,
    center: Offset,
    segmentSize: Size,
    restTint: Color,
    dark: Boolean,
    backdrop: DrawScope.() -> Unit,
    ink: DrawScope.() -> Unit,
) {
    val density = LocalDensity.current.density
    val height = segmentSize.height / density
    val insetY = (height * 0.06f).roundToInt().toFloat()
    val halfHeight = height / 2f - insetY
    val halfWidth = segmentSize.width / density / 2f - maxOf(0f, insetY - 2f)
    val progress = motion.progress
    val swell = halfHeight * (SegmentPreset.segmentScaleY - 1f) * progress
    val shape = LensShape(
        cx = center.x / density, cy = center.y / density,
        hw = halfWidth * (1f + (SegmentPreset.segmentScaleX - 1f) * progress),
        hh = halfHeight + swell, radius = halfHeight + swell,
    )
    GlassLens(
        modifier = modifier, samplePage = true, shapes = listOf(shape),
        live = true, lens = progress, restBody = GlassBody.GRAY,
        lensCompress = SegmentCompression, lensDecay = SegmentPreset.segmentDecay,
        optics = GlassOptics(
            bend = SegmentPreset.segmentBend, chromaDp = SegmentPreset.segmentChroma, bodyShade = SegmentPreset.segmentShade, bodyPeak = SegmentPreset.segmentPeak,
            rimLight = SegmentPreset.segmentRimLight, rimTop = SegmentPreset.segmentRimTop, rimBottom = SegmentPreset.segmentRimBottom,
            arcSpread = SegmentPreset.segmentArc,
            inkSpread = SegmentPreset.segmentInkSpread,
            inkDispersion = SegmentPreset.segmentDispersion,
            band = SegmentPreset.segmentBand,
            stretch = motion.stretch, restTint = restTint, restAlpha = if (dark) SegmentPreset.segmentGrayDark else SegmentPreset.segmentGray,
        ),
        shadow = GlassShadowLevel.SM, backdrop = backdrop,
        ink = ink,
    )
}

private const val SegmentCompression = SegmentPreset.segmentCompress
