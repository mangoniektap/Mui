package com.mui.glass

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalGlassPalette
import com.mui.theme.LocalMuiPalette
import com.mui.theme.muiElevation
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

/** 底条与透镜共享一份磨砂图层。只模糊轨道附近的页面，外鼓部分由透镜直接采样。 */
internal class SegmentTrack(
    private val source: GlassBackdropLayer?,
    private val blurred: GraphicsLayer,
    private val fill: Color,
    private val border: Color,
) {
    private fun Density.sampleMargin(bounds: Size) =
        ceil(8.dp.toPx() * 3f + bounds.maxDimension * 0.015f).toInt()

    /** 对应 Web 的 backdrop-filter: blur(8px)，在裁成胶囊前保留三倍模糊半径。 */
    fun surface(origin: Offset?, progress: Float): Modifier = Modifier.drawWithCache {
        val radius = 8.dp.toPx()
        val margin = sampleMargin(size)
        val sampleSize = IntSize(size.width.roundToInt() + 2 * margin, size.height.roundToInt() + 2 * margin)
        val bounds = size
        if (source != null) blurred.renderEffect = BlurEffect(radius, radius, TileMode.Clamp)
        onDrawBehind {
            val page = source?.origin
            val offset = if (page != null && origin != null) page - origin else null
            if (source != null && offset != null) {
                blurred.record(sampleSize) {
                    translate(offset.x + margin, offset.y + margin) { drawLayer(source.layer) }
                }
            }
            paint(this, bounds, progress, offset != null, margin)
        }
    }

    /** 无源时底条已在玻璃下方透出，再叠一遍半透明填充会使它变白。 */
    fun refract(scope: DrawScope, offset: Offset, bounds: Size, progress: Float) {
        if (source?.origin == null) return
        val margin = scope.sampleMargin(bounds)
        scope.translate(offset.x, offset.y) { paint(this, bounds, progress, true, margin) }
    }

    private fun paint(scope: DrawScope, bounds: Size, progress: Float, ready: Boolean, margin: Int) = with(scope) {
        val stroke = 1.dp.toPx()
        val rect = trackBounds(bounds, progress)
        val radius = minOf(rect.width, rect.height) / 2f
        if (radius <= stroke) return@with
        val start = Offset(rect.left, rect.top)
        if (ready) {
            clipPath(Path().apply { addRoundRect(rect) }) {
                translate(-margin.toFloat(), -margin.toFloat()) { drawLayer(blurred) }
            }
        }
        drawRoundRect(fill, start + Offset(stroke, stroke),
            Size(rect.width - 2 * stroke, rect.height - 2 * stroke), CornerRadius(radius - stroke))
        drawRoundRect(border, start + Offset(stroke / 2f, stroke / 2f),
            Size(rect.width - stroke, rect.height - stroke), CornerRadius(radius - stroke / 2f),
            style = Stroke(stroke))
    }
}

/** Web 轨道使用半透明 popover，按压时混入主题高光并加深描边。 */
@Composable
internal fun segmentTrack(progress: Float): SegmentTrack {
    val palette = LocalMuiPalette.current
    val light = LocalGlassPalette.current.rimLight
    val base = palette.popover.copy(alpha = palette.popover.alpha * 0.5f)
    val weight = 0.24f * progress
    val alpha = base.alpha * (1f - weight) + light.alpha * weight
    val fill = lerp(base, light, light.alpha * weight / alpha.coerceAtLeast(0.001f)).copy(alpha = alpha)
    return SegmentTrack(LocalGlassBackdrop.current, rememberGraphicsLayer(), fill,
        lerp(palette.border, palette.foreground, 0.05f * progress))
}

/** 输入几何使用布局像素，转换为 dp 后按 Web 分段预设计算静止留白和外鼓。 */
@Composable
internal fun SegmentGlass(
    modifier: Modifier,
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
        modifier = modifier, samplePage = true, shapes = listOf(shape),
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
