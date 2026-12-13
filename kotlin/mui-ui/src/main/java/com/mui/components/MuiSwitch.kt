package com.mui.components

import com.mui.token.MuiTokens as Tokens

import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.dp
import com.mui.glass.*
import com.mui.theme.muiElevation
import com.mui.theme.muiFocusRing
import com.mui.theme.rememberMuiInteractionSource
import kotlin.math.abs

/** 三档尺寸：轨道 w×h；thumb 高 = 轨道高 − 2×缝，四边等粗 */
enum class SwitchSize(val trackW: Float, val trackH: Float, val thumbW: Float, val thumbH: Float) {
    Sm(24f, 14f, 16f, 11f),
    Md(32f, 16f, 20f, 13f),
    Lg(40f, 20f, 24f, 17f),
}

/** 拖动判定阈值：位移超过它才算拖动，否则当点击（toggle） */
private const val DRAG_THRESHOLD_DP = 3f

/**
 * 开关：点击切换；按住可沿轨道左右拖动，松手按落点是否过半吸附。
 * 玻璃球走 GlassLens（按住 = 透明档、平时 = 玉白档），背面采样页面并叠加轨道胶囊。
 *
 * @param checked 受控状态（null = 非受控，走 defaultChecked）
 * @param defaultChecked 初始状态（非受控时用）
 * @param onCheckedChange 状态变化回调（拖动提交与点击都会走这里）
 * @param size 三档尺寸（默认 Md）
 * @param disabled 禁用：半透明且不响应
 * @param invalid 校验失败态：聚焦环转 destructive
 * @param interactionSource 交互源（聚焦环出口）
 */
@Composable
fun MuiSwitch(
    checked: Boolean? = null,
    onCheckedChange: ((Boolean) -> Unit)? = null,
    modifier: Modifier = Modifier,
    defaultChecked: Boolean = false,
    size: SwitchSize = SwitchSize.Md,
    disabled: Boolean = false,
    invalid: Boolean = false,
    interactionSource: MutableInteractionSource = rememberMuiInteractionSource(),
) {
    var inner by remember { mutableStateOf(defaultChecked) }
    val isChecked = checked ?: inner

    val motion = remember { GlassPressMotion() }
    AnimateGlassPress(motion)
    var dragging by remember { mutableStateOf(false) }
    var dragY by remember { mutableFloatStateOf(0f) }
    var dragX by remember { mutableFloatStateOf(0f) }
    val trackW = size.trackW.dp
    val trackH = size.trackH.dp
    val travel = size.trackW - size.thumbW - SwitchInset * 2
    val raw = (if (isChecked) travel else 0f) + dragX
    val preview = raw.coerceIn(0f, travel)
    val env = rememberGlassEnvironment(.5f, connect = !disabled)
    val trackColor = switchTrackColor(env.colors.off,preview/travel,dragging)
    // 缺少页面取样时，让透镜一次画完整轨道，避免透出第二条未折射的底色。
    val drawTrackInLens = motion.progress > 0f && LocalGlassBackdrop.current == null
    val trackShape = RoundedCornerShape(trackH / 2)

    // 同 ToggleGroup：pointerInput(disabled) 的手势协程捕获的是启动那次组合的快照，
    // checked / 回调 / 当前态都要走 rememberUpdatedState 读最新值。
    val latestChecked by rememberUpdatedState(checked)
    val latestOnCheckedChange by rememberUpdatedState(onCheckedChange)
    val latestIsChecked by rememberUpdatedState(isChecked)

    fun commit(next: Boolean) {
        if (latestChecked == null) inner = next
        latestOnCheckedChange?.invoke(next)
    }

    Box(
        modifier = modifier
            .size(trackW, trackH)
            .alpha(if (disabled) Tokens.stateDisabled else 1f)
            .then(env.modifier)
            .muiElevation("xs", trackShape)
            .then(if (drawTrackInLens) Modifier else Modifier.background(trackColor, trackShape))
            .muiFocusRing(interactionSource, trackShape, invalid)
            .semantics {
                role = Role.Switch
                toggleableState = if (isChecked) ToggleableState.On else ToggleableState.Off
                if (!disabled) onClick {
                    commit(!latestIsChecked)
                    true
                }
            }
            .onKeyEvent { event ->
                if (disabled || (event.key != Key.Enter && event.key != Key.NumPadEnter && event.key != Key.Spacebar)) {
                    false
                } else {
                    if (event.type == KeyEventType.KeyDown) motion.press()
                    if (event.type == KeyEventType.KeyUp) { motion.release(); commit(!latestIsChecked) }
                    true
                }
            }
            .focusable(enabled = !disabled, interactionSource = interactionSource)
            .pointerInput(disabled, travel) {
                if (disabled) return@pointerInput
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    motion.press()
                    dragging = false
                    dragX = 0f
                    var moved = false
                    var released = false
                    try {
                        while (true) {
                            val event = awaitPointerEvent()
                            val change = event.changes.firstOrNull { it.id == down.id } ?: break
                            if (change.isConsumed) break
                            val dx = (change.position.x - down.position.x).toDp().value
                            dragX = dx
                            dragY = (change.position.y - down.position.y).toDp().value
                            dragging = dragging || dragX != 0f || dragY != 0f
                            if (abs(dx) > DRAG_THRESHOLD_DP) moved = true
                            if (moved) change.consume()
                            if (!change.pressed) {
                                released = true
                                break
                            }
                        }
                    } finally {
                        val endX = ((if (latestIsChecked) travel else 0f) + dragX).coerceIn(0f, travel)
                        if (released) motion.release() else motion.cancel()
                        dragging = false
                        dragX = 0f
                        dragY = 0f
                        if (released) {
                            val next = if (moved) endX > travel / 2f else !latestIsChecked
                            if (next != latestIsChecked) commit(next)
                        }
                    }
                }
            },
        contentAlignment = Alignment.TopStart,
    ) {
        SwitchGlass(size.thumbW,size.thumbH,size.trackW,size.trackH,trackColor,env.colors,preview,dragging,motion,
            excess = raw - preview, dy = dragY, drawTrackInLens = drawTrackInLens)
    }
}
