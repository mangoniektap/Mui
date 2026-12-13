package com.mui.glass

import com.mui.presets.ButtonPreset
import com.mui.token.MuiTokens as Tokens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalGlassPalette
import com.mui.theme.LocalMuiContentColor
import com.mui.theme.muiElevation

/** 颜色与形状来自调用方。材质、按压时间线及视觉外扩不改变点击范围。 */
@Composable
internal fun ButtonGlass(
    modifier: Modifier, shape: Shape, grouped: Boolean, enabled: Boolean,
    interactions: InteractionSource, tint: Color, preferred: Color,
    secondary: Boolean, hovered: Boolean, content: @Composable () -> Unit,
) {
    val motion = remember { GlassPressMotion() }
    AnimateGlassPress(motion)
    LaunchedEffect(interactions,enabled) {
        if (!enabled) motion.cancel()
        else interactions.interactions.collect {
            when (it) {
                is PressInteraction.Press -> motion.press()
                is PressInteraction.Release -> motion.release()
                is PressInteraction.Cancel -> motion.cancel()
            }
        }
    }
    val p = if (enabled) motion.progress else 0f
    var size by remember { mutableStateOf(IntSize.Zero) }
    val density = LocalDensity.current.density
    val w = size.width/density
    val h = size.height/density
    val grow = if (grouped) 0f else minOf(.24f,20f/maxOf(1f,w))*p
    val env = rememberGlassEnvironment(
        if (secondary) ButtonPreset.buttonSecondaryAlpha else if (tint == Color.Unspecified) ButtonPreset.buttonOutlineAlpha else ButtonPreset.buttonAlpha,
        tint, preferred, Offset(size.width*grow/2,size.height*grow/2), !grouped && enabled, secondary,
        lift = if (tint == Color.Unspecified && !secondary) p else 0f,
    )
    val glint = if (env.colors.dark) .32f else 1f
    val glass = LocalGlassPalette.current
    Box(modifier.onSizeChanged { size = it }.then(env.modifier), contentAlignment = Alignment.Center) {
        if (w > 0 && h > 0) {
            Box(Modifier.matchParentSize()
                .graphicsLayer { scaleX = 1f+grow; scaleY = 1f+grow }
                .muiElevation("xs",shape).clip(shape)) {
                if (!grouped && LocalGlassBackdrop.current != null) {
                    GlassLens(
                        samplePage = true, modifier = Modifier.fillMaxSize(),
                        shapes = listOf(LensShape(w/2,h/2,w/2,h/2,minOf(w,h)/2)),
                        lensCompress = ButtonPreset.buttonCompress, shadow = GlassShadowLevel.NONE,
                        optics = GlassOptics(ButtonPreset.buttonArc,ButtonPreset.buttonBand,GlassTokens.lensBend,ButtonPreset.buttonChroma,if (env.colors.dark) ButtonPreset.buttonShadeDark else ButtonPreset.buttonShade,GlassTokens.bodyPeak,
                            glass.rimLight,glass.rimTop,glass.rimBottom,0f),
                    ) {}
                }
                Box(Modifier.fillMaxSize().background(env.colors.tint)
                    .background(Brush.verticalGradient(listOf(
                        Color.White.copy(alpha = (.07f+.08f*p+if (hovered) Tokens.stateHoverLift else 0f)*glint),
                        Color.Transparent, Color.White.copy(alpha = .035f*glint))))
                    .border(.7.dp,Brush.verticalGradient(listOf(Color.White.copy(alpha = if (env.colors.dark) .27f else .38f),
                        Color.Black.copy(alpha = .13f),Color.White.copy(alpha = if (env.colors.dark) .13f else .22f))),shape))
            }
        }
        CompositionLocalProvider(LocalMuiContentColor provides env.colors.ink, LocalGlassContentMotion provides true) {
            Box(Modifier.graphicsLayer { scaleX = 1f+grow; scaleY = 1f+grow }) { content() }
        }
    }
}
