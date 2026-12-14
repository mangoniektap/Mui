package com.mui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.Orientation as DragOrientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalMuiPalette

/**
 * 滚动容器：单方向滚动包装（web 的 radix ScrollArea）。
 * 输入方向 + 内容槽；输出可滚动区域。
 * 硬约束：纵向 = verticalScroll、横向 = horizontalScroll；尺寸约束由调用方给。
 *
 * @param modifier 布局修饰（高度/宽度约束由调用方给）
 * @param orientation 滚动方向（默认 Vertical）
 * @param content 滚动内容
 */
@Composable
fun MuiScrollArea(
    modifier: Modifier = Modifier,
    orientation: Orientation = Orientation.Vertical,
    content: @Composable BoxScope.() -> Unit,
) {
    val state = rememberScrollState()
    val vertical = orientation == Orientation.Vertical
    val rtl = !vertical && LocalLayoutDirection.current == LayoutDirection.Rtl
    var pressed by remember { mutableStateOf(false) }
    val overflow = state.maxValue in 1 until Int.MAX_VALUE && state.viewportSize > 0
    val progress by animateFloatAsState(if (pressed) 1f else 0f,
        animationSpec = tween(if (pressed) 160 else 280), label = "scrollbarPress")
    val color = LocalMuiPalette.current.foreground
    val inset = with(LocalDensity.current) { 1.dp.toPx() }
    val minimumThumb = with(LocalDensity.current) { 18.dp.toPx() }
    val scroll = if (vertical) Modifier.verticalScroll(state) else Modifier.horizontalScroll(state)

    Box(modifier) {
        Box(modifier = scroll, content = content)
        if (overflow) {
            val direction = if (rtl) -1f else 1f
            val dragState = rememberDraggableState { delta ->
                val viewport = state.viewportSize.toFloat()
                val track = (viewport - 2 * inset).coerceAtLeast(0f)
                val thumb = scrollThumbSize(track, viewport, state.maxValue, minimumThumb)
                if (track > thumb) {
                    state.dispatchRawDelta(delta * direction * state.maxValue / (track - thumb))
                }
            }
            val barSize = if (vertical) {
                Modifier.align(Alignment.CenterEnd).fillMaxHeight().width(10.dp)
            } else {
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(10.dp)
            }
            Box(barSize.drawBehind {
                val overflowPixels = state.maxValue
                if (overflowPixels !in 1 until Int.MAX_VALUE) return@drawBehind
                val length = if (vertical) size.height else size.width
                val track = (length - 2 * inset).coerceAtLeast(0f)
                val thumb = scrollThumbSize(track, state.viewportSize.toFloat(), overflowPixels, minimumThumb)
                val fraction = state.value.toFloat() / overflowPixels
                val offset = inset + (track - thumb) * if (rtl) 1f - fraction else fraction
                val thickness = (4f + progress * 4f).dp.toPx()
                val edge = ((if (vertical) size.width else size.height) - thickness) / 2
                drawRoundRect(
                    color = color.copy(alpha = 0.18f + 0.37f * progress),
                    topLeft = if (vertical) Offset(edge, offset) else Offset(offset, edge),
                    size = if (vertical) Size(thickness, thumb) else Size(thumb, thickness),
                    cornerRadius = CornerRadius(thickness / 2),
                )
            }.pointerInput(vertical, rtl) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val length = (if (vertical) size.height else size.width) - 2 * inset
                    val thumb = scrollThumbSize(length, state.viewportSize.toFloat(), state.maxValue, minimumThumb)
                    val fraction = state.value.toFloat() / state.maxValue.coerceAtLeast(1)
                    val start = inset + (length - thumb) * if (rtl) 1f - fraction else fraction
                    val at = if (vertical) down.position.y else down.position.x
                    pressed = at in start..(start + thumb)
                    try {
                        while (awaitPointerEvent().changes.any { it.id == down.id && it.pressed }) Unit
                    } finally { pressed = false }
                }
            }.draggable(
                state = dragState,
                orientation = if (vertical) DragOrientation.Vertical else DragOrientation.Horizontal,

            ))
        }
    }
}

private fun scrollThumbSize(track: Float, viewport: Float, overflow: Int, minimum: Float): Float =
    (track * viewport / (viewport + overflow)).coerceIn(minOf(minimum, track), track)

/** 横向滚动区快捷（占满宽） */
@Composable
fun MuiHorizontalScrollArea(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    MuiScrollArea(
        modifier = modifier.fillMaxWidth(),
        orientation = Orientation.Horizontal,
        content = content,
    )
}
