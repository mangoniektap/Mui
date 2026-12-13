package com.mui.glass

import com.mui.token.MuiTokens as Tokens

import androidx.compose.runtime.*
import kotlinx.coroutines.flow.first

/** Shared configurable press/release timeline for segments and input surfaces. */
internal class GlassPressMotion(val expandMs: Float = Tokens.motionPress.toFloat(), val releaseMs: Float = Tokens.motionPress.toFloat(), val maxStepMs: Float = Tokens.motionFrameCap.toFloat()) {
    var phase by mutableFloatStateOf(0f)
    val progress: Float get() {
        val rest = 1f - phase
        return 1f - rest * rest * rest * (1f + 3f * phase)
    }
    var sequence by mutableIntStateOf(0)
    var released by mutableStateOf(true)
    var cancelled by mutableStateOf(false)

    fun press() {
        sequence++
        released = false
        cancelled = false
    }

    fun release() { released = true }

    fun cancel() {
        released = true
        cancelled = true
    }
}

@Composable
internal fun AnimateGlassPress(state: GlassPressMotion, readyToRelease: () -> Boolean = { true }) {
    val ready by rememberUpdatedState(readyToRelease)
    LaunchedEffect(state.sequence, state.cancelled) {
        if (state.sequence == 0) return@LaunchedEffect
        fun canRelease() = state.released && ready()
        var expanding = !state.cancelled
        var last = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            val duration = if (expanding) state.expandMs else state.releaseMs
            val step = minOf(state.maxStepMs, (now - last) / 1_000_000f) / duration
            last = now
            var phase = state.phase + if (expanding) step else -step
            if (phase >= 1f && canRelease()) {
                phase = 1f - (phase - 1f) * state.expandMs / state.releaseMs
                expanding = false
            }
            state.phase = phase.coerceIn(0f, 1f)
            if (!expanding && phase <= 0f) break
            if (expanding && phase >= 1f) {
                snapshotFlow { canRelease() }.first { it }
                expanding = false
                last = withFrameNanos { it }
            }
        }
    }
}
