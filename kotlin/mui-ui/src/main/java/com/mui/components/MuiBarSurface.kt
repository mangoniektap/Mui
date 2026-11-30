/** @file 视口边缘的渐变磨砂表面。 */
package com.mui.components

import androidx.compose.foundation.gestures.ScrollableState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.absolutePadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.CompositingStrategy
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.mui.glass.GlassBackdrop
import com.mui.glass.LocalGlassBackdrop
import com.mui.glass.glassPageColor
import com.mui.theme.LocalMuiPalette
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.roundToInt

private const val FROST_DECAY = 3f
private const val FROST_STOPS = 24

/**
 * 将磨砂栏覆盖在视口容器边缘。用 [GlassBackdrop] 提供能被模糊的实际页面内容。
 *
 * @param bottom true 时贴底，透明侧在上。false 时贴顶，透明侧在下。
 * @param blurRadius 磨砂的模糊半径，对应 Web 的 `--bar-frost-blur`。
 * @param wideBottomInset 宽视口中底栏为左侧栏留出的距离。
 * @param contained 填满父容器，由父容器决定栏的位置和尺寸。
 * @param tint 磨砂着色，对应 Web 的 `--bar-frost-tint`。
 * @param content 磨砂层上方的内容。栏本身可以为空。
 */
@Composable
fun BoxScope.MuiBarSurface(
    modifier: Modifier = Modifier,
    bottom: Boolean = false,
    blurRadius: Dp = 12.dp,
    wideBottomInset: Dp = 240.dp,
    contained: Boolean = false,
    tint: Color = LocalMuiPalette.current.muted.copy(alpha = 0.8f),
    content: @Composable BoxScope.() -> Unit = {},
) {
    val source = LocalGlassBackdrop.current
    val pageColor = glassPageColor()
    var origin by remember { mutableStateOf<Offset?>(null) }
    val blurred = rememberGraphicsLayer()
    val masked = rememberGraphicsLayer()

    val placement = if (contained) Modifier.matchParentSize() else {
        Modifier.align(if (bottom) Alignment.BottomCenter else Alignment.TopCenter).zIndex(30f)
    }
    val dimensions = if (contained) Modifier else Modifier.fillMaxWidth().height(56.dp)
    BoxWithConstraints(placement.then(modifier).then(dimensions)) {
        val leftInset = if (!contained && bottom && maxWidth >= 768.dp) wideBottomInset else 0.dp
        Box(
            Modifier.absolutePadding(left = leftInset)
                .fillMaxSize()
                .onGloballyPositioned { origin = it.localToRoot(Offset.Zero) }
                .drawWithCache {
                    val frost = BarFrost(blurred, masked, rasterSize(), blurRadius.toPx(), bottom, SolidColor(tint))
                    onDrawBehind {
                        val backgroundOrigin = source?.origin
                        val barOrigin = origin
                        if (source != null && backgroundOrigin != null && barOrigin != null) {
                            frost.draw(this, source.layer, backgroundOrigin - barOrigin, pageColor)
                        }
                    }
                },
            content = content,
        )
    }
}

/** 用同一磨砂表面遮盖滚动视口仍有内容溢出的纵向边缘。 */
@Composable
fun Modifier.muiScrollBarFrost(state: ScrollableState, edgeHeight: Dp = 32.dp): Modifier =
    muiScrollBarFrost({ state.canScrollBackward }, { state.canScrollForward }, edgeHeight = edgeHeight)

/**
 * 在自定义滚动视口（如 AndroidView）中绘制顶底磨砂。
 *
 * @param canScrollBackward 顶边是否有内容溢出。
 * @param canScrollForward 底边是否有内容溢出。
 * @param surfaceColor 视口表面色，用于将裁切边缘过渡到周围背景。
 * @param edgeHeight 磨砂带高度。
 */
@Composable
fun Modifier.muiScrollBarFrost(
    canScrollBackward: () -> Boolean,
    canScrollForward: () -> Boolean,
    surfaceColor: Color = LocalMuiPalette.current.background,
    edgeHeight: Dp = 32.dp,
): Modifier {
    val contentLayer = rememberGraphicsLayer()
    val topBlur = rememberGraphicsLayer()
    val topMask = rememberGraphicsLayer()
    val bottomBlur = rememberGraphicsLayer()
    val bottomMask = rememberGraphicsLayer()

    return drawWithCache {
        val viewport = rasterSize()
        val height = minOf(edgeHeight.roundToPx(), viewport.height / 2)
        if (viewport.width <= 0 || height <= 0) return@drawWithCache onDrawWithContent { drawContent() }

        val band = IntSize(viewport.width, height)
        val radius = 12.dp.toPx()
        val top = BarFrost(topBlur, topMask, band, radius, false, edgeTint(surfaceColor, height.toFloat(), false))
        val bottom = BarFrost(bottomBlur, bottomMask, band, radius, true, edgeTint(surfaceColor, height.toFloat(), true))
        val bottomOffset = (viewport.height - height).toFloat()
        onDrawWithContent {
            val showTop = canScrollBackward()
            val showBottom = canScrollForward()
            if (!showTop && !showBottom) {
                drawContent()
                return@onDrawWithContent
            }

            contentLayer.record { this@onDrawWithContent.drawContent() }
            drawLayer(contentLayer)
            if (showTop) top.draw(this, contentLayer, Offset.Zero, surfaceColor)
            if (showBottom) {
                translate(top = bottomOffset) {
                    bottom.draw(this, contentLayer, Offset(0f, -bottomOffset), surfaceColor)
                }
            }
        }
    }
}

private class BarFrost(
    private val blurred: GraphicsLayer,
    private val masked: GraphicsLayer,
    private val band: IntSize,
    radius: Float,
    bottom: Boolean,
    private val tint: Brush,
) {
    private val margin = ceil(radius.coerceAtLeast(0f) * 3f).toInt()
    private val sampleTop = if (bottom) -margin.toFloat() else 0f
    private val mask = frostMask(band.height.toFloat(), bottom)

    init {
        blurred.renderEffect = if (radius > 0f) BlurEffect(radius, radius, TileMode.Clamp) else null
        masked.compositingStrategy = CompositingStrategy.Offscreen
    }

    /** 将外扩采样带模糊后，按栏的原始尺寸应用着色和遮罩。 */
    fun draw(scope: DrawScope, source: GraphicsLayer, offset: Offset, background: Color) = with(scope) {
        if (band.width <= 0 || band.height <= 0) return@with
        blurred.record(IntSize(band.width, band.height + margin)) {
            drawRect(background)
            translate(offset.x, offset.y - sampleTop) { drawLayer(source) }
        }
        masked.record(band) {
            clipRect {
                translate(top = sampleTop) { drawLayer(blurred) }
                drawRect(tint)
                drawRect(mask, blendMode = BlendMode.DstIn)
            }
        }
        drawLayer(masked)
    }
}

private fun androidx.compose.ui.draw.CacheDrawScope.rasterSize(): IntSize =
    IntSize(size.width.roundToInt(), size.height.roundToInt())

private fun frostMask(height: Float, bottom: Boolean): Brush {
    val tail = exp(-FROST_DECAY)
    val colors = List(FROST_STOPS + 1) { index ->
        val position = index.toFloat() / FROST_STOPS
        val distanceFromInner = if (bottom) position else 1f - position
        val opacity = 1f - (exp(-FROST_DECAY * distanceFromInner) - tail) / (1f - tail)
        Color.Black.copy(alpha = opacity)
    }
    return Brush.verticalGradient(colors, startY = 0f, endY = height)
}

private fun edgeTint(color: Color, height: Float, bottom: Boolean): Brush = Brush.verticalGradient(
    0f to color,
    0.65f to color.copy(alpha = color.alpha * 0.1f),
    1f to color.copy(alpha = 0f),
    startY = if (bottom) height else 0f,
    endY = if (bottom) 0f else height,
)
