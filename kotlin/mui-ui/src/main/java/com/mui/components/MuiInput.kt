package com.mui.components

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mui.glass.InputGlassCapsule
import com.mui.glass.InputGlass
import com.mui.glass.LocalInputColors
import com.mui.theme.LocalMuiContentColor
import com.mui.theme.LocalMuiPalette
import com.mui.theme.rememberMuiInteractionSource
import com.mui.token.MuiRadius

/**
 * 输入框：液态玻璃底座，按压放大，编辑期间保持微亮。
 * 单行高 36dp，胶囊两端各留 12dp，提示文字使用 muted-foreground。
 *
 * @param value 受控文本
 * @param onValueChange 文本变化回调
 * @param enabled 可用性（false = 半透明不可输入）
 * @param invalid 校验失败态：边框转 destructive
 * @param placeholder 占位文本（null = 无）
 * @param visualTransformation 文本变换（密码等，默认原样）
 * @param singleLine 是否单行（默认 true）
 * @param keyboardOptions 键盘类型/输入法动作（数字键盘等；web 侧对应 inputMode / type）
 * @param interactionSource 交互源
 * @param content 输入区右侧附加内容槽位（图标等，紧跟文本）
 */
@Composable
fun MuiInput(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    invalid: Boolean = false,
    placeholder: String? = null,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    singleLine: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    interactionSource: MutableInteractionSource = rememberMuiInteractionSource(),
    content: @Composable () -> Unit = {},
) {
    val palette = LocalMuiPalette.current
    val shape = if (singleLine) InputGlassCapsule else RoundedCornerShape(MuiRadius.md)
    val isInvalid = invalid || LocalMuiFormFieldInvalid.current
    val submit = LocalMuiFormSubmit.current

    InputGlass(modifier.height(36.dp).alpha(if (enabled) 1f else 0.5f), interactionSource, enabled, isInvalid, shape = shape) {
        val colors = LocalInputColors.current
        val inputStyle = muiInputTextStyle(colors?.ink ?: palette.foreground)
        Box(
            modifier = Modifier
                .padding(horizontal = 12.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                modifier = Modifier.fillMaxWidth(),
                enabled = enabled,
                singleLine = singleLine,
                keyboardOptions = keyboardOptions,
                keyboardActions = if (submit == null) KeyboardActions.Default else KeyboardActions(onDone = { submit() }),
                textStyle = inputStyle,
                cursorBrush = SolidColor(colors?.accent ?: palette.primary),
                visualTransformation = visualTransformation,
                interactionSource = interactionSource,
                decorationBox = { inner ->
                    CompositionLocalProvider(
                        LocalMuiContentColor provides (colors?.muted ?: palette.mutedForeground),
                        LocalMuiTextStyle provides inputStyle,
                    ) {
                        androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                if (value.isEmpty() && placeholder != null) {
                                    MuiText(text = placeholder, color = colors?.muted ?: palette.mutedForeground)
                                }
                                inner()
                            }
                            if (value.isNotEmpty()) content()
                        }
                    }
                },
            )
        }
    }
}

/** 输入正文和占位文字共用 Web 的移动端与宽屏字号。 */
@Composable
internal fun muiInputTextStyle(color: androidx.compose.ui.graphics.Color): TextStyle =
    if (LocalConfiguration.current.screenWidthDp >= 768) {
        TextStyle(color = color, fontSize = 14.sp, lineHeight = 20.sp, lineHeightStyle = MuiLineHeightStyle)
    } else {
        TextStyle(color = color, fontSize = 16.sp, lineHeight = 24.sp, lineHeightStyle = MuiLineHeightStyle)
    }
