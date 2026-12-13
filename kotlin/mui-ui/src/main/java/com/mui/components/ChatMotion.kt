package com.mui.components

import com.mui.presets.ChatPreset
import com.mui.token.MuiTokens as Tokens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp

internal val LocalChatRowMotion = compositionLocalOf { false }

/** 一行只有一个入场动画。后续的颜色与内容变化不重置位置。 */
@Composable
internal fun Modifier.chatMotion(): Modifier {
    if (LocalChatRowMotion.current) return this
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        progress.animateTo(1f, tween(ChatPreset.motionChatEnter, easing = Tokens.motionSettle))
    }
    return graphicsLayer {
        alpha = progress.value
        translationY = ChatPreset.motionChatRise.dp.toPx() * (1f - progress.value)
    }.animateContentSize(tween(260))
}

@Composable
internal fun chatColor(color: Color): Color =
    animateColorAsState(color, tween(Tokens.motionColor), label = "chatColor").value
