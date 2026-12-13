package com.mui.glass

import com.mui.presets.SliderPreset

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.LocalDensity
import kotlin.math.roundToInt

/** 组件传入轨道坐标中的像素位置和滑块尺寸（dp），预设为外鼓与惯性留出边距。 */
@Composable
internal fun SliderGlass(
    center: Offset, topLeft: Offset, sizeDp: Size, pressed: Boolean,
    track: DrawScope.(Offset) -> Unit,
) {
    val d = LocalDensity.current.density
    val margin = (SliderPreset.sliderMargin * d).roundToInt()
    val origin = topLeft - Offset(margin.toFloat(), margin.toFloat())
    val local = (center - origin) / d
    GlassLens(
        samplePage = true,
        modifier = Modifier.glassCanvasPx(
            widthPx = (sizeDp.width * d).roundToInt() + margin * 2,
            heightPx = (sizeDp.height * d).roundToInt() + margin * 2,
            offsetXPx = -margin, offsetYPx = -margin,
        ),
        shapes = listOf(LensShape(
            local.x, local.y, sizeDp.width / 2f, sizeDp.height / 2f,
            radius = sizeDp.height / 2f, swell = 1f,
        )),
        live = true, motion = 5, restBody = GlassBody.JADE, pressed = pressed,
        lensBand = SliderPreset.sliderBand, lensCompress = SliderPreset.sliderCompress,
    ) { track(origin) }
}
