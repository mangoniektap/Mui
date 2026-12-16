package com.mui.glass

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import androidx.compose.ui.graphics.asComposeRenderEffect
import com.mui.theme.LocalGlassPalette
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.CompositingStrategy
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.roundToInt

private const val FROST_DECAY = 3f
private const val FROST_STOPS = 24

@Composable
internal fun Modifier.scrollBarGlass(
    canScrollBackward: () -> Boolean,
    canScrollForward: () -> Boolean,
    surfaceColor: Color,
    edgeHeight: Dp,
): Modifier {
    val contentLayer = rememberGraphicsLayer()
    val topBlur = rememberGraphicsLayer()
    val palette = LocalGlassPalette.current
    val topShader = remember { GlassShaderSource.compile() }
    val bottomShader = remember { GlassShaderSource.compile() }
    val topLens = rememberGraphicsLayer()
    val bottomLens = rememberGraphicsLayer()
    val topMask = rememberGraphicsLayer()
    val bottomBlur = rememberGraphicsLayer()
    val bottomMask = rememberGraphicsLayer()

    return drawWithCache {
        val viewport = rasterSize()
        val height = minOf(edgeHeight.roundToPx(), viewport.height / 2)
        if (viewport.width <= 0 || height <= 0) return@drawWithCache onDrawWithContent { drawContent() }

        val band = IntSize(viewport.width, height)
        val radius = GlassTokens.frostBlurDp.dp.toPx()
        val top = BarFrost(topShader, topLens, palette, density, topBlur, topMask, band, radius, false, edgeTint(surfaceColor, height.toFloat(), false))
        val bottom = BarFrost(bottomShader, bottomLens, palette, density, bottomBlur, bottomMask, band, radius, true, edgeTint(surfaceColor, height.toFloat(), true))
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
    shader: RuntimeShader,
    private val lens: GraphicsLayer,
    palette: GlassPalette,
    density: Float,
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
        blurred.renderEffect = frostEffect(radius)
        val hw = band.width / (2f * density)
        val hh = band.height / (2f * density)
        configureLens(shader, band.width, band.height, density, listOf(LensShape(hw,hh,hw,hh,0f)),
            palette, GlassBody.FROSTED, band.height)
        lens.renderEffect = RenderEffect.createRuntimeShaderEffect(shader, "uTex").asComposeRenderEffect()
        masked.compositingStrategy = CompositingStrategy.Offscreen
    }

    /** 将外扩采样带模糊后，按栏的原始尺寸应用着色和遮罩。 */
    fun draw(scope: DrawScope, source: GraphicsLayer, offset: Offset, background: Color) = with(scope) {
        if (band.width <= 0 || band.height <= 0) return@with
        blurred.record(IntSize(band.width, band.height + margin)) {
            drawRect(background)
            translate(offset.x, offset.y - sampleTop) { drawLayer(source) }
        }
        lens.record(IntSize(band.width, band.height * 2)) {
            clipRect(bottom = band.height.toFloat()) {
                drawRect(background)
                translate(offset.x, offset.y) { drawLayer(source) }
            }
            clipRect(top = band.height.toFloat()) {
                translate(top = band.height + sampleTop) { drawLayer(blurred) }
            }
        }
        masked.record(band) {
            clipRect {
                drawLayer(lens)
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
