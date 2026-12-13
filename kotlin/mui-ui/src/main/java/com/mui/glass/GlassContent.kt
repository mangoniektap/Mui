package com.mui.glass

import com.mui.token.MuiTokens as Tokens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp

internal val LocalGlassContentMotion = staticCompositionLocalOf { false }

/** 原位替换静态文字和图标。value 为内容标识，避免用每帧变化的对象作标识。 */
@Composable
fun <T> GlassContent(value: T, content: @Composable (T) -> Unit) {
    var shown by remember { mutableStateOf(value) }
    val progress = remember { Animatable(0f) }
    LaunchedEffect(value) {
        if (shown != value) {
            progress.animateTo(1f, tween(Tokens.motionContentOut, easing = FastOutLinearInEasing))
            shown = value
        }
        if (progress.value > 0f) progress.animateTo(0f, tween(Tokens.motionContentIn, easing = LinearOutSlowInEasing))
    }
    Box(Modifier.graphicsLayer {
        val radius = Tokens.motionContentBlur.dp.toPx() * progress.value
        alpha = 1f-progress.value
        renderEffect = if (radius > .1f) BlurEffect(radius,radius,TileMode.Decal) else null
    }) { content(shown) }
}
