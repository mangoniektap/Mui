package com.mui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import com.mui.glass.GlassContent
import com.mui.glass.LocalGlassContentMotion
import com.mui.theme.LocalMuiContentColor
import com.mui.theme.LocalMuiPalette
import com.mui.token.MuiTokens

/** 继承容器前景色与内容动效。与文字并列的装饰图标无需额外朗读。 */
@Composable
fun MuiIcon(
    icon: ImageVector,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
    tint: Color = Color.Unspecified,
    size: Dp = MuiTokens.sizeIcon.dp,
) {
    val inherited = LocalMuiContentColor.current
    val color = when {
        tint != Color.Unspecified -> tint
        inherited != Color.Unspecified -> inherited
        else -> LocalMuiPalette.current.foreground
    }
    val render: @Composable (ImageVector) -> Unit = { displayed ->
        Image(
            painter = rememberVectorPainter(displayed),
            contentDescription = contentDescription,
            modifier = modifier.size(size),
            colorFilter = ColorFilter.tint(color),
        )
    }
    if (LocalGlassContentMotion.current) GlassContent(icon, render) else render(icon)
}

/** 单图标操作。描述放在按钮上，内部图标不重复朗读。 */
@Composable
fun MuiIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: ButtonVariant = ButtonVariant.Secondary,
    size: ButtonSize = ButtonSize.Icon,
    enabled: Boolean = true,
    iconSize: Dp = MuiTokens.sizeIcon.dp,
    diameter: Dp = Dp.Unspecified,
    tint: Color = Color.Unspecified,
) {
    // 自定义直径只改变按钮的布局约束，预设仍按实测尺寸处理按压和折射。
    val bounds = if (diameter.isSpecified) modifier.size(diameter) else modifier
    MuiButton(
        onClick = onClick,
        modifier = bounds.semantics { this.contentDescription = contentDescription },
        variant = variant,
        size = size,
        enabled = enabled,
    ) {
        MuiIcon(icon, size = iconSize, tint = tint)
    }
}
