package com.mui.components

import com.mui.presets.ButtonPreset
import com.mui.token.MuiTokens as Tokens
import com.mui.token.MuiTypography

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.mui.glass.ButtonGlass
import androidx.compose.foundation.shape.CircleShape
import com.mui.theme.LocalIsDark
import com.mui.theme.LocalMuiContentColor
import com.mui.theme.LocalMuiPalette
import com.mui.theme.faded
import com.mui.theme.muiFocusRing
import com.mui.theme.rememberMuiInteractionSource
import com.mui.token.MuiRadius

/** 按钮外观档位（button.tsx 的 variant） */
enum class ButtonVariant { Default, Destructive, Outline, Secondary, Ghost, Link }

/** 按钮尺寸档位（button.tsx 的 size；Icon* 为方形图标钮） */
enum class ButtonSize { Default, Xs, Sm, Lg, Icon, IconXs, IconSm, IconLg }

/**
 * 有底色的按钮使用玻璃预设，Ghost 和 Link 保留无底色外观。
 *
 * @param onClick 点击回调
 * @param variant 外观档位（默认 Default）
 * @param size 尺寸档位（默认 Default）
 * @param enabled 可用性（false = 半透明且不可点）
 * @param invalid 校验失败态：聚焦环转 destructive
 * @param interactionSource 交互源（按压/悬停/聚焦状态出口）
 * @param content 按钮内容（Row 作用域；文字用 MuiText，颜色自动取内容色）
 */
@Composable
fun MuiButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: ButtonVariant = ButtonVariant.Default,
    size: ButtonSize = ButtonSize.Default,
    enabled: Boolean = true,
    invalid: Boolean = false,
    interactionSource: MutableInteractionSource = rememberMuiInteractionSource(),
    content: @Composable RowScope.() -> Unit,
) {
    val palette = LocalMuiPalette.current
    val isDark = LocalIsDark.current
    val hovered by interactionSource.collectIsHoveredAsState()
    val pressed by interactionSource.collectIsPressedAsState()

    val textStyle = muiButtonTextStyle(size).copy(
        textDecoration = if (variant == ButtonVariant.Link && (hovered || pressed)) {
            TextDecoration.Underline
        } else {
            null
        },
    )

    val sizeModifier = when (size) {
        ButtonSize.Default -> Modifier.height(ButtonPreset.sizeButton.dp).padding(horizontal = Tokens.spaceLg.dp)
        ButtonSize.Xs -> Modifier.height(ButtonPreset.sizeButtonXs.dp).padding(horizontal = Tokens.spaceSm.dp)
        ButtonSize.Sm -> Modifier.height(Tokens.sizeControl.dp).padding(horizontal = Tokens.spaceMd.dp)
        ButtonSize.Lg -> Modifier.height(ButtonPreset.sizeButtonLg.dp).padding(horizontal = 24.dp)
        ButtonSize.Icon -> Modifier.size(ButtonPreset.sizeButton.dp)
        ButtonSize.IconXs -> Modifier.size(ButtonPreset.sizeButtonXs.dp)
        ButtonSize.IconSm -> Modifier.size(Tokens.sizeControl.dp)
        ButtonSize.IconLg -> Modifier.size(ButtonPreset.sizeButtonLg.dp)
    }

    if (variant != ButtonVariant.Link && variant != ButtonVariant.Ghost) {
        val glassShape = LocalMuiButtonGroupShape.current ?: CircleShape
        ButtonGlass(
            modifier.alpha(if (enabled) 1f else Tokens.stateDisabled).muiFocusRing(interactionSource,glassShape,invalid)
                .clickable(interactionSource = interactionSource, indication = null, enabled = enabled, onClick = onClick),
            shape = glassShape, grouped = LocalMuiButtonGroupShape.current != null, enabled = enabled,
            interactions = interactionSource, hovered = hovered,
            tint = when (variant) {
                ButtonVariant.Default -> palette.primary
                ButtonVariant.Destructive -> palette.destructive
                else -> Color.Unspecified
            },
            preferred = when (variant) {
                ButtonVariant.Default -> palette.primaryForeground
                ButtonVariant.Destructive -> palette.destructiveForeground
                ButtonVariant.Secondary -> palette.secondaryForeground
                else -> Color.Unspecified
            },
            secondary = variant == ButtonVariant.Secondary,
        ) {
            CompositionLocalProvider(LocalMuiTextStyle provides textStyle) {
                Box(sizeModifier,contentAlignment = Alignment.Center) {
                    Row(verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(gapOf(size)),content = content)
                }
            }
        }
        return
    }

    val shape = LocalMuiButtonGroupShape.current ?: RoundedCornerShape(MuiRadius.md)
    val link = variant == ButtonVariant.Link
    val active = hovered || pressed
    val colorSpec = tween<Color>(150, easing = CubicBezierEasing(0.4f, 0f, 0.2f, 1f))
    val background by animateColorAsState(when {
        link -> palette.primary.faded()
        !active -> palette.accent.faded()
        isDark -> palette.accent.copy(alpha = palette.accent.alpha * .5f)
        else -> palette.accent
    }, colorSpec, label = "buttonBackground")
    val foreground by animateColorAsState(when {
        link -> palette.primary
        active -> palette.accentForeground
        else -> palette.foreground
    }, colorSpec, label = "buttonForeground")
    Box(
        modifier = modifier
            .alpha(if (enabled) 1f else Tokens.stateDisabled)
            .muiFocusRing(interactionSource, shape, invalid)
            .clip(shape)
            .background(background)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick,
            )
            .then(sizeModifier),
        contentAlignment = Alignment.Center,
    ) {
        CompositionLocalProvider(
            com.mui.glass.LocalGlassContentMotion provides true,
            LocalMuiContentColor provides foreground,
            LocalMuiTextStyle provides textStyle,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(gapOf(size)),
            ) {
                content()
            }
        }
    }
}

/** 每档的内容间距（web 的 gap-*） */
private fun gapOf(size: ButtonSize) = when (size) {
    ButtonSize.Xs -> Tokens.spaceUnit.dp
    ButtonSize.Sm -> 6.dp
    else -> Tokens.spaceSm.dp
}

/** 按钮文字样式：text-sm（xs 档 text-xs）+ font-medium */
fun muiButtonTextStyle(size: ButtonSize): androidx.compose.ui.text.TextStyle =
    androidx.compose.ui.text.TextStyle(
        fontSize = if (size == ButtonSize.Xs) MuiTypography.caption else MuiTypography.body,
        fontWeight = FontWeight.Medium,
        lineHeight = if (size == ButtonSize.Xs) MuiTypography.captionLine else MuiTypography.line,
    )
