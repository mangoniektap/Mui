package com.mui.glass

import com.mui.presets.SegmentPreset
import com.mui.token.MuiTokens as Tokens

import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.flow.first
import kotlin.math.abs

/** 分段玻璃运动状态。调用方传布局像素，速度上限以 dp/s 指定。 */
internal class SegmentGlassMotion {
    var left by mutableFloatStateOf(Float.NaN)
    var stretch by mutableFloatStateOf(0f)
    val pressMotion = GlassPressMotion(expandMs = SegmentPreset.segmentExpand.toFloat(), releaseMs = SegmentPreset.segmentRelease.toFloat(), maxStepMs = SegmentPreset.segmentExpand.toFloat())
    val progress get() = pressMotion.progress
    var slow by mutableStateOf(true)
    var following by mutableStateOf(false)
    var pullDistance by mutableFloatStateOf(0f)
    var target by mutableFloatStateOf(0f)

    /** 底条从中心放大 4%，补偿超出三栏基准行程的横向位移。 */
    fun visualLeft(anchor: Float, minX: Float, maxX: Float, density: Float): Float {
        val x = if (left.isNaN()) anchor else left
        val travel = maxX - minX
        val baseline = SegmentPreset.segmentBaseline * density
        if (travel <= baseline) return x
        val scale = SegmentPreset.segmentGrow * (travel - baseline) / travel
        return x + (x - (minX + maxX) / 2f) * scale * progress
    }

    fun press(travel: Boolean, baseX: Float) {
        pressMotion.press()
        if (following || travel) follow(baseX)
    }

    fun follow(x: Float, pull: Float = 0f) {
        pullDistance = pull
        target = x
        following = true
    }

    fun release(destination: Float? = null) {
        if (destination != null) follow(destination)
        pressMotion.release()
    }

    fun cancel() {
        pressMotion.cancel()
        following = false
        pullDistance = 0f
        stretch = 0f
    }
}

private val glide = Tokens.motionGlide

/** 与 Web 的 useSegmentGlassMotion 共用时序、限速和两组弹簧系数。 */
@Composable
internal fun rememberSegmentGlassMotion(
    anchor: Float?, minX: Float, maxX: Float, maxSpeedDp: Float? = null,
): SegmentGlassMotion {
    val state = remember { SegmentGlassMotion() }
    val density = LocalDensity.current.density
    AnimateGlassPress(state.pressMotion) {
        !state.following || (state.slow && abs(state.target - state.left) < Tokens.springRelease * density)
    }
    LaunchedEffect(anchor, state.following) {
        if (anchor == null || state.following) return@LaunchedEffect
        val start = state.left
        if (start.isNaN() || abs(start - anchor) < 0.5f) {
            state.left = anchor
            return@LaunchedEffect
        }
        val startTime = withFrameNanos { it }
        while (true) {
            val t = ((withFrameNanos { it } - startTime) / (SegmentPreset.segmentGlide * 1_000_000f)).coerceIn(0f, 1f)
            state.left = start + (anchor - start) * glide.transform(t)
            if (t == 1f) break
        }
    }
    LaunchedEffect(state.following, minX, maxX, density, maxSpeedDp) {
        if (!state.following) return@LaunchedEffect
        // 默认让长底条可在约 270ms 内跨越首尾，实例显式指定的上限优先。
        val limit = maxSpeedDp?.times(density) ?: maxOf(Tokens.springSpeed * density, (maxX - minX) * 1000f / Tokens.springTravel)
        var x = if (state.left.isNaN()) anchor ?: minX else state.left
        val edgeLimit = SegmentPreset.segmentOverdrag * density
        var velocity = 0f
        var flow = 0f
        var strain = state.stretch
        var strainVelocity = 0f
        var last = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            var remaining = minOf(Tokens.springMaxStep / 1000f, (now - last) / 1_000_000_000f)
            last = now
            val rate = if (state.pressMotion.released) SegmentPreset.segmentReturnRate else 1f
            val raw = state.target
            val distance = state.pullDistance
            val edge = raw.coerceIn(minX, maxX)
            val target = edge + edgeLimit * kotlin.math.tanh((raw - edge) / (2f * edgeLimit))
            val pull = SegmentPreset.segmentPull * kotlin.math.tanh(distance / edgeLimit)
            while (remaining > 0f) {
                val dt = minOf(remaining, 1f / Tokens.springStepHz)
                remaining -= dt
                velocity = (velocity + ((target - x) * Tokens.springFollow * rate - Tokens.springDamping * velocity) * rate * dt).coerceIn(-limit, limit)
                x += velocity * dt
                val speed = kotlin.math.tanh(2f * velocity / (Tokens.springSpeed * density))
                flow += (speed - flow) * (1f - kotlin.math.exp(-dt * rate * 1000f / Tokens.springMemory))
                val brake = maxOf(0f, abs(flow) - kotlin.math.tanh(6f * flow) * speed)
                val goal = maxOf(-Tokens.springStrain * 1.25f, Tokens.springStrain * abs(speed) - Tokens.springBrake * brake * kotlin.math.tanh(16f * abs(flow))) + pull
                strainVelocity += ((goal - strain) * Tokens.springStretch * rate - Tokens.springStretchDamping * strainVelocity) * rate * dt
                strain += strainVelocity * dt
            }
            val arrived = abs(target - x) < 0.1f * density && abs(velocity) < 3f * density
            state.left = if (arrived) target else x
            state.slow = abs(velocity) < SegmentPreset.segmentReturnSpeed * density
            state.stretch = strain
            if (arrived && abs(flow) < 0.01f && abs(strain - pull) < 0.002f && abs(strainVelocity) < 0.05f) {
                state.stretch = pull
                if (state.pressMotion.released) {
                    state.following = false
                    break
                }
                snapshotFlow { state.pressMotion.released || state.target != raw || state.pullDistance != distance }.first { it }
                last = withFrameNanos { it }
            }
        }
    }
    return state
}
