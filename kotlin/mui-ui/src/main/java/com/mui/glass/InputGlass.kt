package com.mui.glass

import com.mui.presets.InputPreset
import com.mui.token.MuiTokens as Tokens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalMuiPalette
import com.mui.theme.LocalGlassPalette
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.platform.LocalLayoutDirection
import com.mui.token.MuiRadius

internal val LocalInputColors = staticCompositionLocalOf<GlassColors?> { null }
internal val InputGlassCapsule = RoundedCornerShape(percent = 50)

/** One optical surface per field or contiguous group. Content keeps its original geometry. */
@Composable
internal fun InputGlass(
    modifier: Modifier,
    interactionSource: MutableInteractionSource,
    enabled: Boolean = true,
    invalid: Boolean = false,
    expanded: Boolean = false,
    shape: Shape = RoundedCornerShape(MuiRadius.md),
    focusOverride: Boolean? = null,
    content: @Composable () -> Unit,
) {
    val motion = remember { GlassPressMotion() }
    AnimateGlassPress(motion)
    val fieldFocused by interactionSource.collectIsFocusedAsState()
    val focused = enabled && (focusOverride ?: fieldFocused)
    val focusLight by animateFloatAsState(if (focused || expanded) 1f else 0f, tween(100))
    InputGlassSurface(
        modifier.pointerInput(enabled) {
            if (!enabled) return@pointerInput
            try {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    motion.press()
                    if (waitForUpOrCancellation(PointerEventPass.Initial) == null) motion.cancel()
                    else motion.release()
                }
            } finally {
                motion.cancel()
            }
        },
        shape = shape, progress = if (enabled) motion.progress else 0f,
        focusLight = focusLight, invalid = invalid, connect = enabled && shape == InputGlassCapsule, content = content,
    )
}

/** Shared lens and rim. Floating option lists use the static surface directly. */
@Composable
internal fun InputGlassSurface(
    modifier: Modifier,
    shape: Shape,
    progress: Float = 0f,
    focusLight: Float = 0f,
    tintAlpha: Float = InputPreset.inputAlpha,
    connect: Boolean = false,
    invalid: Boolean = false,
    content: @Composable () -> Unit,
) {
    var size by remember { mutableStateOf(IntSize.Zero) }
    val palette = LocalMuiPalette.current
    val density = LocalDensity.current
    val direction = LocalLayoutDirection.current
    val glass = LocalGlassPalette.current
    val width = with(density) { size.width.toDp().value }
    val height = with(density) { size.height.toDp().value }

    val env = rememberGlassEnvironment(tintAlpha, growth = androidx.compose.ui.geometry.Offset(
        minOf(2f,width*.01f)*progress*density.density, minOf(2f,height*.01f)*progress*density.density),
        connect = connect, highlight = .025f + Tokens.stateFocusLift * focusLight + Tokens.statePressLift * progress)
    Box(modifier.onSizeChanged { size = it }.then(env.modifier), propagateMinConstraints = true) {
        if (width > 0 && height > 0) {
            val outline = shape.createOutline(Size(size.width.toFloat(), size.height.toFloat()), direction, density)
            val radius = ((outline as? Outline.Rounded)?.roundRect?.topLeftCornerRadius?.x ?: 0f) / density.density
            Box(
                Modifier.matchParentSize().graphicsLayer {
                    scaleX = 1f + minOf(0.02f, 4f / width) * progress
                    scaleY = 1f + minOf(0.02f, 4f / height) * progress
                }.clip(shape),
            ) {
                GlassLens(
                    body = GlassBody.FROSTED, samplePage = true,
                    shapes = listOf(LensShape(width / 2, height / 2, width / 2, height / 2, radius)),
                    modifier = Modifier.fillMaxSize(),
                    lensCompress = InputPreset.inputCompress,
                    optics = GlassOptics(
                        arcSpread = InputPreset.inputArc, band = InputPreset.inputBand, bend = GlassTokens.lensBend, chromaDp = InputPreset.inputChroma,
                        bodyShade = if (env.colors.dark) InputPreset.inputShadeDark else InputPreset.inputShade, bodyPeak = GlassTokens.bodyPeak, rimLight = glass.rimLight,
                        rimTop = glass.rimTop, rimBottom = glass.rimBottom, stretch = 0f,
                    ),
                    shadow = GlassShadowLevel.NONE,
                ) {}
                Box(Modifier.fillMaxSize()
                    .background(env.colors.tint, shape)
                    .border(1.dp, if (invalid) palette.destructive else env.colors.ink.copy(alpha = if (env.colors.dark) .11f else .15f), shape))
            }
        }
        CompositionLocalProvider(LocalInputColors provides env.colors, LocalGlassContentMotion provides true) { content() }
    }
}
