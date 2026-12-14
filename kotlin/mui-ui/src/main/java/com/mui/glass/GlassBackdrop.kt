/** @file 将 Compose 页面背景录制到可由玻璃采样的图层。 */
package com.mui.glass

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.PixelMap
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.IntSize
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.CancellationException
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import com.mui.theme.LocalMuiPageColor
import com.mui.theme.LocalMuiPalette

internal class GlassBackdropLayer(val layer: GraphicsLayer) {
    var colors by mutableStateOf<PixelMap?>(null)
    fun sample(center: Offset): Color? {
        val pixels = colors ?: return null
        val origin = screenOrigin ?: return null
        if (!origin.isSpecified || layer.size.width <= 0 || layer.size.height <= 0) return null
        val point = center - origin
        if (point.x !in 0f..layer.size.width.toFloat() || point.y !in 0f..layer.size.height.toFloat()) return null
        return pixels[(point.x * pixels.width / layer.size.width).toInt().coerceAtMost(pixels.width-1),
            (point.y * pixels.height / layer.size.height).toInt().coerceAtMost(pixels.height-1)]
    }
    var screenOrigin by mutableStateOf<Offset?>(null)
    var origin by mutableStateOf<Offset?>(null)
}

internal val LocalGlassBackdrop = staticCompositionLocalOf<GlassBackdropLayer?> { null }

/** 已知纯色直接录入共享图层，配色读取主题色，无需 GPU 回读。 */
@Composable
internal fun ThemeBackdrop(color: Color, content: @Composable () -> Unit) {
    val layer = rememberGraphicsLayer()
    val source = remember(layer) { GlassBackdropLayer(layer) }
    Box(
        modifier = Modifier
            .onGloballyPositioned {
                source.origin = it.localToRoot(Offset.Zero)
                source.screenOrigin = it.localToScreen(Offset.Zero)
            }
            .drawWithCache {
                // 在尺寸或底色改变时重录，前景动效不会重录背景。
                if (size.width > 0 && size.height > 0) {
                    layer.record { drawRect(color) }
                    onDrawBehind { drawLayer(layer) }
                } else {
                    onDrawBehind {}
                }
            },
        propagateMinConstraints = true,
    ) {
        CompositionLocalProvider(LocalGlassBackdrop provides source, content = content)
    }
}

/**
 * 提供开关、滑杆和分段控件可折射的页面背景。两层内容应位于同一个 Compose 根节点。
 *
 * @param background 随容器铺满的背景内容，例如图片、渐变或滚动内容。
 * @param content 前景内容，由它决定容器尺寸，玻璃会采样其下方的 background。
 */
@Composable
fun GlassBackdrop(
    modifier: Modifier = Modifier,
    background: @Composable BoxScope.() -> Unit,
    content: @Composable BoxScope.() -> Unit,
) {
    val layer = rememberGraphicsLayer()
    val source = remember(layer) { GlassBackdropLayer(layer) }
    // 所有前景共用一张 32×32 颜色图，仅在背景重绘时请求，最高 10 Hz。
    val grid = rememberGraphicsLayer()
    val dirty = remember { Channel<Unit>(Channel.CONFLATED) }
    LaunchedEffect(source) {
        for (event in dirty) {
            try {
                source.colors = grid.toImageBitmap().toPixelMap()
            } catch (e: CancellationException) {
                throw e
            } catch (_: IllegalStateException) {
                source.colors = null
            }
            delay(100)
        }
    }
    Box(modifier) {
        Box(
            Modifier.matchParentSize()
                .onGloballyPositioned {
                    source.origin = it.localToRoot(Offset.Zero)
                    source.screenOrigin = it.localToScreen(Offset.Zero)
                }
                .drawWithContent {
                    layer.record { this@drawWithContent.drawContent() }
                    drawLayer(layer)
                    val area = size
                    if (area.width > 0 && area.height > 0) {
                        grid.record(size = IntSize(32,32)) {
                            scale(32f/area.width,32f/area.height,Offset.Zero) { drawLayer(layer) }
                        }
                        dirty.trySend(Unit)
                    }
                },
            content = background,
        )
        CompositionLocalProvider(LocalGlassBackdrop provides source) {
            content()
        }
    }
}

@Composable
internal fun glassPageColor() = LocalMuiPageColor.current.takeIf { it != Color.Unspecified }
    ?: LocalMuiPalette.current.background
