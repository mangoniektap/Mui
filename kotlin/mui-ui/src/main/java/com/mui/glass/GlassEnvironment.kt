package com.mui.glass

import com.mui.token.MuiTokens as Tokens

import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.dp
import com.mui.theme.LocalMuiPalette
import kotlin.math.abs
import kotlin.math.sqrt
import kotlin.math.pow

internal fun legible(ink: Color, base: Color): Color {
    val y = base.luminance()
    val end = if (y > 0.179f) Color.Black else Color.White
    for (i in 0..32) {
        val candidate = mixGlass(ink, end, i / 32f)
        val other = candidate.luminance()
        if ((maxOf(y, other) + .05f) / (minOf(y, other) + .05f) >= Tokens.stateContrast) return candidate
    }
    return end
}

internal fun mixGlass(a: Color, b: Color, t: Float) = Color(
    a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t,
)

internal data class GlassColors(
    val tint: Color, val ink: Color, val muted: Color, val accent: Color, val off: Color, val dark: Boolean,
)

private class Surface {
    var rect by mutableStateOf(Rect.Zero)
    var parent by mutableStateOf<LayoutCoordinates?>(null)
    var tint by mutableStateOf(Color.Transparent)
    var growth by mutableStateOf(Offset.Zero)
    val bounds get() = Rect(rect.topLeft - growth, rect.bottomRight + growth)
}

// 仅同一布局下的兄弟共享张力。外部容器和嵌入的操作按钮不相连。
private val surfaces = mutableStateListOf<Surface>()
internal class GlassEnvironment(val colors: GlassColors, val modifier: Modifier)

@Composable
internal fun rememberGlassEnvironment(
    alpha: Float, tint: Color = Color.Unspecified, preferred: Color = Color.Unspecified,
    growth: Offset = Offset.Zero, connect: Boolean = true, secondary: Boolean = false,
    lift: Float = 0f, highlight: Float = 0f,
): GlassEnvironment {
    val source = LocalGlassBackdrop.current
    val surface = remember { Surface() }
    val palette = LocalMuiPalette.current
    val page = glassPageColor()
    val center = surface.rect.center
    val sample = source?.sample(center)
    val colors = remember(page, sample, palette, tint, preferred, alpha, secondary, lift, highlight) {
        val bg = sample?.compositeOver(page) ?: page
        val dark = bg.luminance() < Tokens.stateDarkThreshold
        val invert = (palette.popover.luminance() < Tokens.stateDarkThreshold) != dark
        val neutral = if (invert) palette.foreground else palette.popover
        val ink = if (invert) palette.popover else palette.foreground
        val fill = when {
            secondary -> palette.secondary
            tint == Color.Unspecified -> neutral
            else -> tint
        }
        val tintLayer = Color.White.copy(alpha = highlight * (if (dark) .3f else 1f) + lift * (if (dark) .075f else .07f))
            .compositeOver(fill.copy(alpha = alpha))
        val base = tintLayer.compositeOver(bg)
        GlassColors(
            tintLayer, legible(preferred.takeUnless { it == Color.Unspecified } ?: ink, base),
            legible(palette.mutedForeground, base), palette.primary,
            if (invert) mixGlass(bg, ink, .31f) else palette.input, dark,
        )
    }
    DisposableEffect(connect, surface) {
        if (connect) surfaces.add(surface)
        onDispose { surfaces.remove(surface) }
    }
    SideEffect {
        surface.tint = colors.tint
        surface.growth = growth
    }
    val modifier = Modifier.onGloballyPositioned {
        surface.parent = it.parentLayoutCoordinates
        val start = it.localToScreen(Offset.Zero)
        if (start.isSpecified) surface.rect = Rect(start, Size(it.size.width.toFloat(), it.size.height.toFloat()))
    }.drawWithContent {
        if (!connect || surface.parent == null) {
            drawContent()
            return@drawWithContent
        }
        val cuts = Path()
        var outgoing: Join? = null
        for (first in surfaces) {
            if (first.parent !== surface.parent) continue
            for (second in surfaces) {
                if (first === second || first.parent !== second.parent) continue
                val join = joinGeometry(first, second) ?: continue
                if (first === surface || second === surface) {
                    val start = first === surface
                    val cut = if (start) join.firstCut else join.secondCut
                    cuts.addPath(cut, -surface.rect.topLeft)
                    if (start) outgoing = join
                }
                break
            }
        }
        if (cuts.isEmpty) drawContent()
        else clipPath(cuts, ClipOp.Difference) { this@drawWithContent.drawContent() }
        outgoing?.draw?.invoke(this)
    }
    return GlassEnvironment(colors, modifier)
}

private class Join(val firstCut: Path, val secondCut: Path, val draw: DrawScope.() -> Unit)

private fun DrawScope.joinGeometry(first: Surface, second: Surface): Join? {
    val a = first.bounds
    val b = second.bounds
    val vertical = b.top > a.top && abs(a.center.x - b.center.x) < minOf(a.width,b.width)*.25f
    if (!vertical && b.left <= a.left) return null
    val gap = if (vertical) b.top - a.bottom else b.left - a.right
    val sideA = minOf(a.width, a.height)
    val sideB = minOf(b.width, b.height)
    val side = minOf(sideA, sideB)
    val offset = if (vertical) a.center.x - b.center.x else b.center.y - a.center.y
    if (side <= 0 || abs(offset) > side*Tokens.tensionOffset || gap >= Tokens.tensionGap*side || gap <= -side*Tokens.tensionOverlap) return null
    val t = minOf(1f, (Tokens.tensionGap-gap/side)/Tokens.tensionRange)
    val strength = 1f - (1f-t).pow(Tokens.tensionPower)
    val neck = Tokens.tensionNeck*side*strength
    val shoulder = neck + side*(Tokens.tensionShoulder+Tokens.tensionGrowth*strength)
    val fade = minOf(1f,t/Tokens.tensionFadeIn,(Tokens.tensionOverlap+gap/side)/Tokens.tensionFadeOut)
    val alpha = fade*fade*(3f-2f*fade)

    // 以各自半径计算接点，控制点沿圆弧切线。两段曲线在最细处共用水平切线。
    fun flatHalf(rect: Rect) = maxOf(0f, if (vertical) rect.width-rect.height else rect.height-rect.width)/2
    val arcA = maxOf(0f, shoulder-flatHalf(a))
    val arcB = maxOf(0f, shoulder-flatHalf(b))
    val ax = sqrt(sideA*sideA/4-arcA*arcA)
    val bx = sqrt(sideB*sideB/4-arcB*arcB)
    val inset = .45.dp.toPx()
    val minDepth = maxOf(1.65.dp.toPx(), 1.dp.toPx()-gap/2)
    val leftDepth = maxOf(sideA/2-ax+inset, minDepth)
    val rightDepth = maxOf(sideB/2-bx+inset, minDepth)
    val width = gap + leftDepth + rightDepth
    val m = width/2
    // 描边贴合圆弧，填充独立延伸至切面，避免在平直边上留下断口。
    val sagA = sideA/2-ax
    val sagB = sideB/2-bx
    val left = (leftDepth-sagA-.35.dp.toPx()).coerceIn(0f,m*.85f)
    val right = (rightDepth-sagB-.35.dp.toPx()).coerceIn(0f,m*.85f)
    val span = m-maxOf(left,right)
    val dy = minOf((shoulder-neck)*.78f, span*.75f/maxOf(.001f,arcA/ax,arcB/bx))
    val x1 = left+arcA*dy/ax
    val x2 = width-right-arcB*dy/bx
    val handle = span*.36f
    val center = offset/2
    fun outline(fill: Boolean) = Path().apply {
        moveTo(left,-shoulder)
        cubicTo(x1,-shoulder+dy, m-handle,center-neck, m,center-neck)
        cubicTo(m+handle,center-neck, x2,offset-shoulder+dy, width-right,offset-shoulder)
        if (fill) {
            lineTo(width,offset-shoulder)
            lineTo(width,offset+shoulder)
            lineTo(width-right,offset+shoulder)
        } else moveTo(width-right,offset+shoulder)
        cubicTo(x2,offset+shoulder-dy, m+handle,center+neck, m,center+neck)
        cubicTo(m-handle,center+neck, x1,shoulder-dy, left,shoulder)
        if (fill) {
            lineTo(0f,shoulder)
            lineTo(0f,-shoulder)
            close()
        }
    }
    val x = if (vertical) a.width/2 else a.width-leftDepth
    val y = if (vertical) a.height-leftDepth else a.height/2
    // 肩部沿曲线收窄，保留外侧投影。两端使用各自的半径和切线。
    fun cut(rect: Rect, start: Boolean, depth: Float): Path {
        val anchor = if (start) left else right
        val sag = if (start) sagA else sagB
        val slope = if (start) arcA/ax else arcB/bx
        val edge = maxOf(anchor+.6.dp.toPx(), depth-sag+.25.dp.toPx())
        val end = maxOf(edge,m)
        val control = minOf(end,edge+slope*dy)
        val tangent = maxOf(edge,end-handle)
        val pad = maxOf(depth*alpha+12.dp.toPx(),end*alpha)
        fun point(u: Float, v: Float): Offset {
            val out = u-depth*alpha
            return if (vertical) Offset(rect.center.x+v*alpha, if (start) rect.bottom+out else rect.top-out)
            else Offset(if (start) rect.right+out else rect.left-out, rect.center.y+v*alpha)
        }
        return Path().apply {
            fun line(p: Offset) = lineTo(p.x,p.y)
            fun curve(p: Offset,q: Offset,r: Offset) = cubicTo(p.x,p.y,q.x,q.y,r.x,r.y)
            val origin = point(0f,-shoulder)
            moveTo(origin.x,origin.y)
            line(point(edge*alpha,-shoulder))
            curve(point(control*alpha,dy-shoulder),point(tangent*alpha,-neck),point(end*alpha,-neck))
            line(point(pad,-neck))
            line(point(pad,neck))
            line(point(end*alpha,neck))
            curve(point(tangent*alpha,neck),point(control*alpha,shoulder-dy),point(edge*alpha,shoulder))
            line(point(0f,shoulder))
            close()
        }
    }
    return Join(cut(a,true,leftDepth), cut(b,false,rightDepth)) {
        translate(x-first.growth.x,y-first.growth.y) {
            rotate(if (vertical) 90f else 0f, Offset.Zero) {
                drawPath(outline(true), Brush.horizontalGradient(listOf(first.tint,second.tint),0f,width), alpha = alpha)
                drawPath(outline(false), Color(0xff878787), alpha = .38f*alpha, style = Stroke(.7.dp.toPx()))
            }
        }
    }
}
