package com.mui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalMuiPalette
import com.mui.theme.LocalMuiContentColor

/**
 * 加载圈采用 LoaderCircle 的 24 单位图框与一秒匀速旋转。
 *
 * @param size 圈的边长（默认 16dp = size-4）
 * @param strokeWidth 圈线粗（Unspecified 时随图标尺寸缩放）。
 */
@Composable
fun MuiSpinner(modifier: Modifier = Modifier, size: Dp = 16.dp, strokeWidth: Dp = Dp.Unspecified) {
    val palette = LocalMuiPalette.current
    val color = LocalMuiContentColor.current.takeOrDefault(palette.foreground)
    val transition = rememberInfiniteTransition(label = "spinner")
    val angle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(1000, easing = LinearEasing)),
        label = "spinnerRotation",
    )
    Canvas(modifier = modifier.size(size).semantics { progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate }) {
        val dimension = this.size.minDimension
        val stroke = if (strokeWidth == Dp.Unspecified) dimension / 12f else strokeWidth.toPx().coerceAtMost(dimension)
        if (stroke <= 0f) return@Canvas
        val diameter = minOf(dimension * 0.75f, dimension - stroke).coerceAtLeast(0f)
        if (diameter == 0f) return@Canvas
        val offset = Offset((this.size.width - diameter) / 2f, (this.size.height - diameter) / 2f)
        rotate(degrees = angle) {
            drawArc(
                color = color,
                startAngle = 0f,
                sweepAngle = 288f,
                useCenter = false,
                topLeft = offset,
                size = Size(diameter, diameter),
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
        }
    }
}
