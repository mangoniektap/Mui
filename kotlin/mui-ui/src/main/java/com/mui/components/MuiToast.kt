package com.mui.components

import com.mui.presets.ToastPreset
import com.mui.token.MuiTokens as Tokens

import com.mui.glass.InputGlassSurface
import com.mui.glass.LocalInputColors
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.util.lerp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import androidx.compose.ui.window.PopupPositionProvider
import com.mui.icon.MuiIcons
import com.mui.theme.LocalMuiContentColor
import com.mui.theme.LocalMuiPalette
import com.mui.theme.muiElevation
import com.mui.theme.rememberMuiInteractionSource
import com.mui.token.MuiRadius
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/** 弹出位置（宿主顶/底） */
enum class ToastSide { Top, Bottom }

enum class MuiToastType { Default, Success, Info, Warning, Error, Loading }

/** 进出场时长 */
private const val TOAST_ANIM_MS = 400
private const val VISIBLE_TOASTS = 3
private val ToastGap = 14.dp

/** 单条 toast 的内部条目（id 用于稳定复用与精确移除） */
internal class ToastItem(val id: Long, val message: String, val type: MuiToastType, val durationMillis: Long) {
    var dismissed by mutableStateOf(false)
}

/**
 * Toast 状态：收集待显示条目；show 压入一条，自动或点击关闭。
 */
@Stable
class MuiToastState internal constructor() {
    internal val items = mutableStateListOf<ToastItem>()
    private var nextId = 0L

    /** 普通提示，默认显示 4 秒。 */
    fun show(message: String, durationMillis: Long = 4000) {
        show(message, MuiToastType.Default, durationMillis)
    }

    /** 返回提示 id。Loading 在显式关闭前保持显示。 */
    fun show(message: String, type: MuiToastType, durationMillis: Long = 4000): Long {
        val id = nextId++
        items += ToastItem(id, message, type, durationMillis.coerceAtLeast(0))
        return id
    }

    fun dismiss(id: Long) {
        items.firstOrNull { it.id == id }?.dismissed = true
    }

    internal fun remove(id: Long) {
        items.removeAll { it.id == id }
    }
}

/** 创建 Toast 状态（触发方与宿主共用一个实例） */
@Composable
fun rememberMuiToastState(): MuiToastState = remember { MuiToastState() }

/**
 * 最新提示靠近屏幕边缘，后两条折叠。触摸展开或鼠标悬停时暂停倒计时，
 * 展开后点击单条关闭，点击外部或短暂闲置后收起。单条提示可直接点击关闭。
 *
 * @param state toast 状态（rememberMuiToastState）
 * @param side 弹出位置（默认 Bottom）
 * @param modifier 宿主布局修饰（应用于 Popup 内的列表）
 */
@Composable
fun MuiToastHost(
    state: MuiToastState,
    modifier: Modifier = Modifier,
    side: ToastSide = ToastSide.Bottom,
) {
    val density = LocalDensity.current
    val wideOffset = with(density) { 24.dp.roundToPx() }
    val mobileOffset = with(density) { 16.dp.roundToPx() }
    val mobileWidth = with(density) { 600.dp.roundToPx() }
    val position = remember(side, wideOffset, mobileOffset, mobileWidth) {
        object : PopupPositionProvider {
            override fun calculatePosition(
                anchorBounds: IntRect,
                windowSize: IntSize,
                layoutDirection: LayoutDirection,
                popupContentSize: IntSize,
            ): IntOffset {
                val inset = if (windowSize.width <= mobileWidth) mobileOffset else wideOffset
                val x = (windowSize.width - popupContentSize.width - inset).coerceAtLeast(0)
                val y = if (side == ToastSide.Top) inset else (windowSize.height - popupContentSize.height - inset).coerceAtLeast(0)
                return IntOffset(x, y)
            }
        }
    }
    if (state.items.isEmpty()) return
    val shown = state.items.takeLast(VISIBLE_TOASTS).asReversed()
    val hover = rememberMuiInteractionSource()
    val clicks = rememberMuiInteractionSource()
    val hovered by hover.collectIsHoveredAsState()
    val pressed by clicks.collectIsPressedAsState()
    var opened by remember(state) { mutableStateOf(false) }
    val expanded = shown.size > 1 && (opened || hovered)
    LaunchedEffect(opened, pressed, shown.size) {
        if (shown.size <= 1) opened = false
        else if (opened && !pressed) {
            delay(3000)
            opened = false
        }
    }

    // 倒计时按条目管理，移出前三条的消息仍按时清理，展开后延续剩余时间。
    for (item in state.items) {
        key(item) { ToastLifetime(state, item, expanded || hovered || pressed) }
    }
    Popup(
        popupPositionProvider = position,
        onDismissRequest = { opened = false },
        properties = PopupProperties(focusable = false),
    ) {
        val progress by animateFloatAsState(
            if (expanded) 1f else 0f, tween(TOAST_ANIM_MS), label = "toast expansion",
        )
        val depths = shown.mapIndexed { index, item ->
            key(item) { animateFloatAsState(index.toFloat(), tween(TOAST_ANIM_MS), label = "toast depth") }
        }
        Layout(
            modifier = modifier.widthIn(max = 356.dp).hoverable(hover),
            content = {
                shown.forEachIndexed { index, item ->
                    key(item) {
                        val openStack = shown.size > 1 && !expanded
                        val semantics = if (index > 0 && !expanded) Modifier.clearAndSetSemantics { }
                            else Modifier
                        ToastCard(
                            item = item,
                            side = side,
                            action = semantics.clickable(
                                interactionSource = clicks,
                                indication = null,
                                onClickLabel = if (openStack) "展开提示" else "关闭提示",
                            ) {
                                if (openStack) opened = true else state.dismiss(item.id)
                            },
                            contentAlpha = { 1f - depths[index].value.coerceIn(0f, 1f) * (1f - progress) },
                        )
                    }
                }
            },
        ) { children, constraints ->
            val gap = ToastGap.roundToPx()
            val loose = constraints.copy(minWidth = 0, minHeight = 0)
            val front = children.first().measure(loose)
            // 折叠时以第一条的完整尺寸为基准，展开时恢复每条消息的自然宽高。
            val cards = listOf(front) + children.drop(1).map { child ->
                val bounds = when (progress) {
                    0f -> Constraints.fixed(front.width, front.height)
                    1f -> loose
                    else -> {
                        val w = child.maxIntrinsicWidth(Constraints.Infinity).coerceAtMost(loose.maxWidth)
                        val h = child.minIntrinsicHeight(w).coerceAtMost(loose.maxHeight)
                        Constraints.fixed(lerp(front.width, w, progress), lerp(front.height, h, progress))
                    }
                }
                child.measure(bounds)
            }
            val width = constraints.constrainWidth(cards.maxOf { it.width })
            var distance = 0
            val offsets = cards.mapIndexed { index, card ->
                val offset = lerp((depths[index].value * gap).roundToInt(), distance, progress)
                distance += card.height + gap
                offset
            }
            val height = constraints.constrainHeight(cards.indices.maxOf { offsets[it] + cards[it].height })
            layout(width, height) {
                for (i in cards.indices.reversed()) {
                    val card = cards[i]
                    val y = if (side == ToastSide.Top) offsets[i] else height - offsets[i] - card.height
                    card.placeWithLayer(width - card.width, y) {
                        val scale = 1f - .05f * depths[i].value * (1f - progress)
                        scaleX = scale
                        scaleY = scale
                    }
                }
            }
        }
    }
}

@Composable
private fun ToastCard(item: ToastItem, side: ToastSide, action: Modifier, contentAlpha: () -> Float) {
    val visibility = remember { Animatable(0f) }
    LaunchedEffect(item.dismissed) {
        visibility.animateTo(if (item.dismissed) 0f else 1f, tween(TOAST_ANIM_MS))
    }
    val shape = RoundedCornerShape(MuiRadius.lg)
    val card = Modifier.graphicsLayer {
        alpha = visibility.value
        val direction = if (side == ToastSide.Top) -1 else 1
        translationY = direction * size.height * (1f - visibility.value)
    }.muiElevation("lg", shape)
    InputGlassSurface(card, shape, tintAlpha = ToastPreset.toastAlpha) {
        val ink = LocalInputColors.current?.ink ?: LocalMuiPalette.current.popoverForeground
        Row(
            modifier = action.graphicsLayer { alpha = contentAlpha() }
                .padding(horizontal = Tokens.spaceMd.dp, vertical = Tokens.spaceSm.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Tokens.spaceSm.dp),
        ) {
            CompositionLocalProvider(LocalMuiContentColor provides ink) {
                MuiToastIcon(item.type, ink)
                MuiText(text = item.message, fontSize = Tokens.typeBody.sp, lineHeight = Tokens.typeLine.sp)
            }
        }
    }
}

@Composable
private fun ToastLifetime(state: MuiToastState, item: ToastItem, paused: Boolean) {
    var remaining by remember { mutableLongStateOf(item.durationMillis) }
    if (item.dismissed) {
        LaunchedEffect(item) {
            delay(TOAST_ANIM_MS.toLong())
            state.remove(item.id)
        }
    } else if (item.type != MuiToastType.Loading && !paused) {
        LaunchedEffect(item) {
            val start = SystemClock.elapsedRealtime()
            try {
                delay(remaining)
                state.dismiss(item.id)
            } finally {
                remaining = (remaining - (SystemClock.elapsedRealtime() - start)).coerceAtLeast(0L)
            }
        }
    }
}

/** 提示图标沿用库内图标和同一前景色。 */
@Composable
private fun MuiToastIcon(type: MuiToastType, color: Color) {
    when (type) {
        MuiToastType.Default -> Unit
        MuiToastType.Loading -> MuiSpinner()
        MuiToastType.Success, MuiToastType.Info -> {
            val icon = if (type == MuiToastType.Success) MuiIcons.CircleCheck else MuiIcons.Info
            MuiIcon(icon)
        }
        MuiToastType.Warning, MuiToastType.Error -> Canvas(Modifier.size(16.dp)) {
            val stroke = 1.5.dp.toPx()
            val scale = size.minDimension
            if (type == MuiToastType.Warning) {
                val path = Path().apply {
                    moveTo(scale * 0.5f, scale * 0.1f)
                    lineTo(scale * 0.92f, scale * 0.85f)
                    lineTo(scale * 0.08f, scale * 0.85f)
                    close()
                }
                drawPath(path, color, style = Stroke(stroke))
                drawLine(color, Offset(scale * 0.5f, scale * 0.35f), Offset(scale * 0.5f, scale * 0.58f), stroke)
                drawCircle(color, stroke / 2, Offset(scale * 0.5f, scale * 0.72f))
            } else {
                drawCircle(color, radius = scale * 0.42f, style = Stroke(stroke))
                drawLine(color, Offset(scale * 0.34f, scale * 0.34f), Offset(scale * 0.66f, scale * 0.66f), stroke)
                drawLine(color, Offset(scale * 0.34f, scale * 0.66f), Offset(scale * 0.66f, scale * 0.34f), stroke)
            }
        }
    }
}
