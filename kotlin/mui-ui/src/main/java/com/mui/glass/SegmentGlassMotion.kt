package com.mui.glass

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.flow.first
import kotlin.math.abs

/** 分段玻璃运动状态。调用方传布局像素，速度上限以 dp/s 指定。 */
internal class SegmentGlassMotion {
    var left by mutableFloatStateOf(Float.NaN)
    var stretch by mutableFloatStateOf(0f)
    var phase by mutableFloatStateOf(0f)
    val progress: Float get() {
        val rest = 1f - phase
        return 1f - rest * rest * rest * (1f + 3f * phase)
    }
    var sequence by mutableIntStateOf(0)
    var released by mutableStateOf(true)
    var cancelled by mutableStateOf(false)
    var following by mutableStateOf(false)
    var target by mutableFloatStateOf(0f)

    /** 底条从中心放大 3%，补偿超出三栏基准行程的横向位移。 */
    fun visualLeft(anchor: Float, minX: Float, maxX: Float, density: Float): Float {
        val x = if (left.isNaN()) anchor else left
        val travel = maxX - minX
        val baseline = 108f * density
        if (travel <= baseline) return x
        val scale = 0.03f * (travel - baseline) / travel
        return x + (x - (minX + maxX) / 2f) * scale * progress
    }

    fun press() {
        sequence++
        released = false
        cancelled = false
        following = false
        stretch = 0f
    }

    fun follow(x: Float) {
        target = x
        following = true
    }

    fun release(destination: Float? = null) {
        if (destination != null) follow(destination)
        released = true
    }

    fun cancel() {
        cancelled = true
        following = false
        released = true
        stretch = 0f
    }
}

private val glide = CubicBezierEasing(0.32f, 0.72f, 0f, 1f)

/** 与 Web 的 useSegmentGlassMotion 共用时序、限速和两组弹簧系数。 */
@Composable
internal fun rememberSegmentGlassMotion(
    anchor: Float?, minX: Float, maxX: Float, maxSpeedDp: Float? = null,
): SegmentGlassMotion {
    val state = remember { SegmentGlassMotion() }
    val density = LocalDensity.current.density
    LaunchedEffect(state.sequence, state.cancelled) {
        if (state.sequence == 0) return@LaunchedEffect
        fun canRelease() = state.released && (!state.following || abs(state.target - state.left) < 24f * density)
        var expanding = !state.cancelled
        var last = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            val step = minOf(34f, (now - last) / 1_000_000f) / 200f
            last = now
            var phase = state.phase + if (expanding) step else -step
            if (phase >= 1f && canRelease()) {
                phase = 2f - phase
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
    LaunchedEffect(anchor, state.following) {
        if (anchor == null || state.following) return@LaunchedEffect
        val start = state.left
        if (start.isNaN() || abs(start - anchor) < 0.5f) {
            state.left = anchor
            return@LaunchedEffect
        }
        val startTime = withFrameNanos { it }
        while (true) {
            val t = ((withFrameNanos { it } - startTime) / 280_000_000f).coerceIn(0f, 1f)
            state.left = start + (anchor - start) * glide.transform(t)
            if (t == 1f) break
        }
    }
    LaunchedEffect(state.following, state.sequence, minX, maxX, density, maxSpeedDp) {
        if (!state.following) return@LaunchedEffect
        // 默认让长底条可在约 270ms 内跨越首尾，实例显式指定的上限优先。
        val limit = maxSpeedDp?.times(density) ?: maxOf(440f * density, (maxX - minX) / 0.27f)
        var x = if (state.left.isNaN()) anchor ?: minX else state.left
        var velocity = 0f
        var strain = state.stretch
        var strainVelocity = 0f
        var last = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            var remaining = minOf(0.05f, (now - last) / 1_000_000_000f)
            last = now
            val target = state.target.coerceIn(minX, maxX)
            while (remaining > 0f) {
                val dt = minOf(remaining, 1f / 240f)
                remaining -= dt
                velocity = (velocity + ((target - x) * 1444f - 50f * velocity) * dt).coerceIn(-limit, limit)
                x += velocity * dt
                if (x < minX || x > maxX) {
                    x = x.coerceIn(minX, maxX)
                    velocity = 0f
                }
                val goal = 0.21f * abs(velocity) / limit
                strainVelocity += ((goal - strain) * 1156f - 31f * strainVelocity) * dt
                strain += strainVelocity * dt
            }
            val arrived = abs(target - x) < 0.1f * density && abs(velocity) < 3f * density
            state.left = if (arrived) target else x
            state.stretch = strain
            if (arrived && abs(strain) < 0.002f && abs(strainVelocity) < 0.05f) {
                state.stretch = 0f
                if (state.released) {
                    state.following = false
                    break
                }
                snapshotFlow { state.released || state.target.coerceIn(minX, maxX) != target }.first { it }
                last = withFrameNanos { it }
            }
        }
    }
    return state
}
