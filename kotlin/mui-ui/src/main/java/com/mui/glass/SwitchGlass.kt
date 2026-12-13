package com.mui.glass

import com.mui.presets.SwitchPreset
import com.mui.token.MuiTokens as Tokens

import androidx.compose.animation.animateColorAsState
import com.mui.theme.LocalMuiPalette
import androidx.compose.animation.core.*
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

internal const val SwitchInset = SwitchPreset.switchInset
private data class SwitchGlassGeo(
    val originX: Float,
    val originY: Float,
    val cx: Float,
    val cy: Float,
    val marginPx: Int,
)


@Composable
internal fun switchTrackColor(off: Color, position: Float, dragging: Boolean): Color {
    val target = lerp(off, LocalMuiPalette.current.primary, position.coerceIn(0f,1f))
    return animateColorAsState(target, if (dragging) snap() else tween(Tokens.motionColor), label="switchTrack").value
}

@Composable
internal fun SwitchGlass(
    width: Float, height: Float, trackWidth: Float, trackHeight: Float, trackColor: Color, colors: GlassColors,
    x: Float, dragging: Boolean, motion: GlassPressMotion,
    excess: Float, dy: Float, drawTrackInLens: Boolean,
) {
    val density = LocalDensity.current
    val progress = motion.progress
    val palette = LocalMuiPalette.current
    val fraction = (x / (trackWidth - width - 2 * SwitchInset)).coerceIn(0f, 1f)
    val thumbColor by animateColorAsState(
        lerp(if (colors.dark) colors.ink else colors.tint, palette.primaryForeground, fraction),
        if (dragging) snap() else tween(Tokens.motionColor), label = "switchThumbColor",
    )
    val inset = SwitchInset.dp
    val limit = SwitchPreset.switchOverdrag
    val pullX = limit * kotlin.math.tanh(excess / (2f * limit))
    val pullY = limit * kotlin.math.tanh(dy / (2f * limit))
    val margin = maxOf(14f, trackWidth - width + limit).dp
    val trackW = trackWidth.dp
    val trackH = trackHeight.dp
    val thumbW = width.dp
    val thumbH = height.dp
    val slide = if (dragging) snap<Float>() else tween(Tokens.motionPress, easing = SwitchPreset.motionSwitch)
    val clampedX by animateFloatAsState(x + pullX, slide, label="switchThumb")
    val offsetY by animateFloatAsState(pullY, slide, label="switchThumbY")
    val top = inset + offsetY.dp
    // 视觉偏移独立于选中位置和轨道颜色。
    Box(
        modifier = Modifier
            .offset { IntOffset((inset + clampedX.dp).roundToPx(), top.roundToPx()) }
            .size(thumbW, thumbH),
    ) {
        // 球心与背面轨道的画布坐标。摆放层只能落在整数像素（offset/layout 的 roundToPx），
        // dp→px 的余数会在那里被吃掉 —— 按「取整后的实际画布原点」反推球心与轨道位置，
        // 把余数补回浮点 uniform，亚像素居中才成立（web 全程浮点，没有这一层损失）。
        val d = density.density
        val geo = with(density) {
            val boxX = (inset + clampedX.dp).roundToPx()
            val boxY = top.roundToPx()
            // 外扩量只取整**一次**，记账与摆放共用同一个 px 值。
            // 之前记账用 margin.roundToPx()=+14、摆放用 (-margin).roundToPx()=-13
            // （负数 roundToPx 向零舍），球心因此比轨道中心低 1px。
            val m = margin.toPx().roundToInt()
            val originX = boxX - m
            val originY = boxY - m
            // 球心取**未取整**的理想位置（inset = 1.5dp）：盒子被 offset 夹到整像素，
            // 但轨道（背面）是按浮点画的 —— 球必须跟轨道对齐，不能跟自己被夹过的盒子对齐。
            SwitchGlassGeo(
                originX = originX.toFloat(),
                originY = originY.toFloat(),
                cx = (inset + clampedX.dp).toPx() + width * d / 2f - originX,
                cy = top.toPx() + height * d / 2f - originY,
                marginPx = m,
            )
        }
        GlassLens(
            samplePage = true, fillOutside = drawTrackInLens,
            restBody = GlassBody.JADE, jadeColor = thumbColor.copy(alpha = 1f),
            modifier = Modifier
                // 画布余量覆盖边缘拖动时的完整轨道：glassCanvas 显式摆放，
                // 不吃父对齐也不被父约束夹（requiredSize/offset/绘制位移三条路都叠过错偏移）。
                .glassCanvasPx(
                    widthPx = (thumbW.value * d).roundToInt() + geo.marginPx * 2,
                    heightPx = (thumbH.value * d).roundToInt() + geo.marginPx * 2,
                    offsetXPx = -geo.marginPx,
                    offsetYPx = -geo.marginPx,
                ),
            shapes = listOf(
                LensShape(
                    cx = geo.cx / d,
                    cy = geo.cy / d,
                    hw = width / 2f + height*SwitchPreset.switchGrow*progress,
                    hh = height / 2f,
                    radius = height / 2f,
                    swell = 1f,
                )
            ),
            live = true,
            motion = 5,
            lens = progress, motionPosition = Offset(clampedX*d,offsetY*d),
            lensCompress = SwitchPreset.switchCompress,
            optics = GlassOptics(0f,SwitchPreset.switchBand,SwitchPreset.switchBend,SwitchPreset.switchChroma,SwitchPreset.switchShade,.22f,Color(0xffc7c7ca),.85f,.7f,null),
            // 斜面衰减变慢：顶 / 底仍留一点折射，球的上下边缘不至于完全没有玻璃感
            lensDecay = SwitchPreset.switchDecay,
            shadow = GlassShadowLevel.SM,
        ) {
            // 轨道在画布里的位置 = 画布原点取整后的负值（与球心同一套账，见上方 geo）
            val trackX = -geo.originX / d
            val trackY = -geo.originY / d
            drawRoundRect(
                color = trackColor,
                topLeft = Offset(trackX * d, trackY * d),
                size = Size(trackW.toPx(), trackH.toPx()),
                cornerRadius = CornerRadius(trackH.toPx() / 2f),
            )
        }
    }
}
