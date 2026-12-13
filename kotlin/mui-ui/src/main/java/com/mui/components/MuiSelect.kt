package com.mui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import com.mui.glass.LocalInputColors
import com.mui.glass.selectGlassHighlight
import com.mui.glass.selectGlassReveal
import com.mui.glass.mixGlass
import com.mui.glass.InputGlassCapsule
import com.mui.glass.InputGlass
import com.mui.glass.InputGlassSurface
import com.mui.icon.MuiIcons
import com.mui.theme.LocalMuiPalette
import com.mui.theme.muiElevation
import com.mui.theme.rememberMuiInteractionSource
import com.mui.token.MuiRadius
import kotlin.math.roundToInt

/** 一个选项：值 / 文字 / 分组标题（变化时插入一行组标签）/ 禁用 */
data class SelectOption(
    /** 选中时随回调传出的值 */
    val value: String,
    /** 显示文字 */
    val label: String,
    /** 分组标题（null = 不分组；相邻同名组只显示一次标题行） */
    val group: String? = null,
    /** 禁用：不可选、弱化前景色 */
    val disabled: Boolean = false,
)

/**
 * 下拉选择：液态玻璃触发表面（h-9/h-8 描边）+ 浮层列表（bg-popover + md 阴影），
 * 选中项右侧画 ✓；键盘导航未移植。
 *
 * @param options 选项清单
 * @param value 受控选中值（null = 非受控）
 * @param defaultValue 初始选中值（非受控用，默认第一项）
 * @param onValueChange 选中回调
 * @param placeholder 未选中时的占位文字（null = 显示第一项）
 * @param triggerSize 触发器档位：default = h-9 / sm = h-8
 * @param expanded 展开状态受控（null = 内部自持）
 * @param onExpandedChange 展开/收起回调
 * @param invalid 校验失败态：触发器转 destructive
 * @param disabled 禁用：使用弱化的前景色且不可展开
 * @param interactionSource 触发器交互源
 */
@Composable
fun MuiSelect(
    options: List<SelectOption>,
    modifier: Modifier = Modifier,
    value: String? = null,
    defaultValue: String? = null,
    onValueChange: ((String) -> Unit)? = null,
    placeholder: String? = null,
    triggerSize: SelectTriggerSize = SelectTriggerSize.Default,
    expanded: Boolean? = null,
    onExpandedChange: ((Boolean) -> Unit)? = null,
    invalid: Boolean = false,
    disabled: Boolean = false,
    interactionSource: MutableInteractionSource = rememberMuiInteractionSource(),
) {
    val palette = LocalMuiPalette.current
    var innerValue by remember { mutableStateOf(defaultValue) }
    var innerOpen by remember { mutableStateOf(false) }

    val selectedValue = value ?: innerValue
    val isOpen = !disabled && (expanded ?: innerOpen)
    val shape = InputGlassCapsule

    fun setOpen(next: Boolean) {
        if (expanded == null) innerOpen = next
        onExpandedChange?.invoke(next)
    }

    fun pick(option: SelectOption) {
        if (option.disabled) return
        if (value == null) innerValue = option.value
        onValueChange?.invoke(option.value)
        setOpen(false)
    }

    val current = options.firstOrNull { it.value == selectedValue }
    val h = if (triggerSize == SelectTriggerSize.Sm) 32.dp else 36.dp
    val triggerShape = LocalMuiButtonGroupShape.current ?: shape
    val isInvalid = invalid || LocalMuiFormFieldInvalid.current
    var triggerWidthPx by remember { mutableStateOf(0) }
    /** 触发器在窗口里的矩形（px）：item-aligned 定位与上下反转都按它算 */
    var triggerWinRect by remember { mutableStateOf(IntRect.Zero) }

    Box(modifier = modifier) {
        // 触发器
        InputGlass(
            Modifier
                .height(h)
                .alpha(if (isOpen) 0f else 1f)
                .onSizeChanged {
                    triggerWidthPx = it.width
                }
                .onGloballyPositioned { triggerWinRect = it.boundsInWindow().toLegacyIntRect() },
            interactionSource, !disabled, isInvalid, expanded = isOpen, shape = triggerShape,
        ) {
            Box(
                Modifier
                    .clickable(
                        interactionSource = interactionSource,
                        indication = null,
                        enabled = !disabled,
                    ) { setOpen(!isOpen) }
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                // web：`flex w-fit items-center justify-between gap-2` —— 触发器宽度跟着内容走。
                // 这里**不能**给 fillMaxWidth：Row 一旦撑满，外层的 max 约束（调用点的 widthIn）
                // 就成了触发器宽度，下拉框会横向占满整行。
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val label = current?.label ?: placeholder
                    val colors = LocalInputColors.current
                    MuiText(
                        text = label ?: "—",
                        fontSize = 14.sp,
                        lineHeight = 20.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        color = if (disabled || current == null) colors?.muted ?: palette.mutedForeground
                            else colors?.ink ?: palette.foreground,
                    )
                    // 下箭头：lucide ChevronDown（size-4 opacity-50），与 web 同一张图
                    androidx.compose.foundation.Image(
                        painter = androidx.compose.ui.graphics.vector.rememberVectorPainter(MuiIcons.ChevronDown),
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        colorFilter = androidx.compose.ui.graphics.ColorFilter.tint(
                            (colors?.muted ?: palette.mutedForeground).copy(alpha = if (disabled) .78f else .5f),
                        ),
                    )
                }
            }
        }

        if (isOpen && triggerWidthPx > 0) {
            val popupShape = RoundedCornerShape(14.dp)
            val density = LocalDensity.current
            val view = LocalView.current
            val winH = view.rootView.height
            val insets = view.rootWindowInsets?.getInsets(android.view.WindowInsets.Type.systemBars() or
                android.view.WindowInsets.Type.displayCutout() or android.view.WindowInsets.Type.ime())

            // 等高行（与 web select-item 的 py-1.5 + text-sm/lineHeight-20 等价）：
            // 固定行高后，选中项在浮层内的中心偏移可精确累加，item-aligned 才算得准。
            val itemHDp = ITEM_H_DP
            val groupHDp = GROUP_H_DP
            val padHDp = 4 // Column 的 padding(4.dp)：行偏移要加上外层留白

            // 选中项中心相对浮层内容顶的偏移（px）——按行高累计，分组标题行也算一行。
            data class RowKind(val group: Boolean, val option: SelectOption?)
            val rows = ArrayList<RowKind>()
            var lastGroup: String? = null
            options.forEach { o ->
                if (o.group != null && o.group != lastGroup) { rows.add(RowKind(true, null)); lastGroup = o.group }
                else if (o.group == null) { lastGroup = null }
                rows.add(RowKind(false, o))
            }
            val selectedIndex = rows.indexOfFirst { it.option != null && it.option.value == selectedValue }
                .takeIf { it >= 0 } ?: rows.indexOfFirst { it.option?.disabled == false }.coerceAtLeast(0)
            // 与 Column 一样逐项取整，避免长列表累积像素误差。
            val paddingPx = with(density) { padHDp.dp.roundToPx() }
            val heights = rows.map { with(density) { (if (it.group) groupHDp else itemHDp).dp.roundToPx() } }
            val rowTops = heights.runningFold(0, Int::plus)
            val selectedCenter = paddingPx + rowTops[selectedIndex] +
                (heights.getOrNull(selectedIndex) ?: 0) / 2f
            val margin = with(density) { 10.dp.roundToPx() }
            val topLimit = margin + (insets?.top ?: 0)
            val bottomLimit = winH - margin - (insets?.bottom ?: 0)
            val centerY = triggerWinRect.top + triggerWinRect.height / 2f
            // 从锚定行向两端加入整行，避免首次打开在视口边缘露出半行文字。
            val minHeight = with(density) { 36.dp.roundToPx() }
            val limit = minOf(with(density) { 320.dp.roundToPx() }, bottomLimit - topLimit)
            var first = selectedIndex
            var end = minOf(selectedIndex + 1, rows.size)
            fun fits(start: Int, stop: Int) = rowTops[stop] - rowTops[start] + 2 * paddingPx <= limit
            while (true) {
                val above = first > 0 && selectedCenter - rowTops[first - 1] <= centerY - topLimit &&
                    fits(first - 1, end)
                val below = end < rows.size && rowTops[end + 1] + 2 * paddingPx - selectedCenter <= bottomLimit - centerY &&
                    fits(first, end + 1)
                if (!above && !below) break
                if (above && (!below || selectedIndex - first < end - selectedIndex)) first-- else end++
            }
            val initialScroll = rowTops[first]
            val maxHpx = maxOf(minHeight, rowTops[end] - initialScroll + 2 * paddingPx)
            val scrollState = remember(initialScroll) { ScrollState(initialScroll) }
            val visibleCenter = selectedCenter - initialScroll

            Popup(
                popupPositionProvider = SelectItemAlignedPosition(triggerWinRect, visibleCenter, topLimit, bottomLimit),
                onDismissRequest = { setOpen(false) },
                properties = PopupProperties(focusable = true, dismissOnBackPress = true, dismissOnClickOutside = true),
            ) {
                val minW = with(density) { maxOf(128.dp, triggerWidthPx.toDp()) }
                InputGlassSurface(
                    selectGlassReveal(visibleCenter)
                        .width(IntrinsicSize.Max)
                        .widthIn(min = minW)
                        .heightIn(
                            min = 36.dp,
                            max = with(density) { maxHpx.toDp() },
                        )
                        .muiElevation("md", popupShape),
                    shape = popupShape, tintAlpha = .82f,
                ) {
                    val colors = LocalInputColors.current
                    val ink = colors?.ink ?: palette.popoverForeground
                    val muted = colors?.muted ?: palette.mutedForeground
                    val startInset = with(density) { (12.dp.roundToPx() - paddingPx).toDp() }
                    Column(Modifier.clip(popupShape).padding(padHDp.dp).verticalScroll(scrollState)) {
                        var lastGroup: String? = null
                        options.forEach { option ->
                            if (option.group != null && option.group != lastGroup) {
                                MuiText(
                                    text = option.group,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(groupHDp.dp)
                                        .padding(horizontal = 8.dp),
                                    fontSize = 12.sp,
                                    color = muted,
                                )
                                lastGroup = option.group
                            } else if (option.group == null) {
                                lastGroup = null
                            }
                            val itemInteraction = remember { MutableInteractionSource() }
                            val pressed by itemInteraction.collectIsPressedAsState()
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .height(itemHDp.dp)
                                    .clip(RoundedCornerShape(MuiRadius.sm))
                                    // web 只有 focus/hover 才铺 accent 底，选中态只靠右侧 ✓ 表达
                                    .background(
                                        if (pressed) selectGlassHighlight(ink) else androidx.compose.ui.graphics.Color.Transparent,
                                        RoundedCornerShape(MuiRadius.sm),
                                    )
                                    .clickable(
                                        interactionSource = itemInteraction,
                                        indication = null,
                                        enabled = !option.disabled,
                                    ) { pick(option) }
                                    .padding(start = startInset, end = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                // web 的 ✓ 是 absolute right-2：贴着条目右缘，与文字长短无关
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                MuiText(text = option.label, fontSize = 14.sp, lineHeight = 20.sp,
                                    modifier = Modifier.weight(1f).padding(end = 8.dp), maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    color = if (option.disabled) mixGlass(colors?.tint ?: palette.popover,ink,.48f) else ink)
                                if (option.value == selectedValue) {
                                    // 选中 ✓：lucide Check（size-4），右缘 pr-8 的位置由 padding 给出
                                    androidx.compose.foundation.Image(
                                        painter = androidx.compose.ui.graphics.vector.rememberVectorPainter(MuiIcons.Check),
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp),
                                        colorFilter = ColorFilter.tint(if (option.disabled) muted else ink),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** 触发器档位：default = h-9 / sm = h-8 */
enum class SelectTriggerSize { Default, Sm }

/** 选项行高（dp）：= web select-item 的 py-1.5(6*2) + text-sm/lineHeight-20。固定行高才能
 *  精确累加「选中项中心」偏移，复现 Radix `position="item-aligned"` 的对齐基准。 */
private const val ITEM_H_DP = 32
/** 分组标题行高（dp）：= web select-label 的 py-1.5 + text-xs。 */
private const val GROUP_H_DP = 28

/** 选中行的视口中心已经扣除了初始滚动量，后续用户滚动不带动弹层。 */
private class SelectItemAlignedPosition(
    private val triggerRect: IntRect,
    private val visibleCenter: Float,
    private val topLimit: Int,
    private val bottomLimit: Int,
) : PopupPositionProvider {
    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize,
    ): IntOffset {
        val x = if (layoutDirection == LayoutDirection.Ltr) triggerRect.left
            else triggerRect.right - popupContentSize.width
        val y = (triggerRect.top + triggerRect.height / 2f - visibleCenter).roundToInt()
        return IntOffset(
            x.coerceIn(0, maxOf(0, windowSize.width - popupContentSize.width)),
            y.coerceIn(topLimit, maxOf(topLimit, bottomLimit - popupContentSize.height)),
        )
    }
}

/** boundsInWindow 返回新版 Rect，转成本文件用的 legacy IntRect（避免再引一个 Rect 类型）。 */
private fun androidx.compose.ui.geometry.Rect.toLegacyIntRect(): IntRect =
    IntRect(
        left = left.roundToInt(),
        top = top.roundToInt(),
        right = right.roundToInt(),
        bottom = bottom.roundToInt(),
    )
