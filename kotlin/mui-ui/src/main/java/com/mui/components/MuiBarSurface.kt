package com.mui.components

import com.mui.glass.GlassTokens
import com.mui.glass.scrollBarGlass
import androidx.compose.foundation.gestures.ScrollableState
import com.mui.presets.BarPreset
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.absolutePadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.mui.glass.BarGlass
import com.mui.glass.GlassBackdrop
import com.mui.theme.LocalMuiPalette

/**
 * 将玻璃栏覆盖在视口容器边缘。用 [GlassBackdrop] 提供能被折射的实际页面内容。
 *
 * @param bottom true 时贴底，透明侧在上。false 时贴顶，透明侧在下。
 * @param blurRadius 磨砂档的背景模糊半径，0 仅关闭柔化。
 * @param wideBottomInset 宽视口中底栏为左侧栏留出的距离。
 * @param contained 填满父容器，由父容器决定栏的位置和尺寸。
 * @param tint 玻璃着色，对应 Web 的 `--bar-glass-tint`。
 * @param content 玻璃层上方的内容。栏本身可以为空。
 */
@Composable
fun BoxScope.MuiBarSurface(
    modifier: Modifier = Modifier,
    bottom: Boolean = false,
    blurRadius: Dp = GlassTokens.frostBlurDp.dp,
    wideBottomInset: Dp = 240.dp,
    contained: Boolean = false,
    tint: Color = LocalMuiPalette.current.muted.copy(alpha = BarPreset.barAlpha),
    content: @Composable BoxScope.() -> Unit = {},
) {

    val placement = if (contained) Modifier.matchParentSize() else {
        Modifier.align(if (bottom) Alignment.BottomCenter else Alignment.TopCenter).zIndex(30f)
    }
    val dimensions = if (contained) Modifier else Modifier.fillMaxWidth().height(56.dp)
    BoxWithConstraints(placement.then(modifier).then(dimensions)) {
        val leftInset = if (!contained && bottom && maxWidth >= 768.dp) wideBottomInset else 0.dp
        Box(Modifier.absolutePadding(left = leftInset).fillMaxSize()) {
            BarGlass(Modifier.matchParentSize(), bottom, tint, blurRadius)
            content()
        }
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
    return scrollBarGlass(canScrollBackward, canScrollForward, surfaceColor, edgeHeight)
}
