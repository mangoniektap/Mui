package com.mui.theme

import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.mui.glass.GlassBackdrop
import com.mui.glass.GlassTokens
import com.mui.glass.LocalGlassBackdrop
import com.mui.glass.ThemeBackdrop
import com.mui.token.MuiColors
import com.mui.token.MuiPalette

/** 当前主题的调色板（亮 = colors.css :root，暗 = .dark） */
val LocalMuiPalette = staticCompositionLocalOf<MuiPalette> { MuiColors.Light }

/** 当前主题的玻璃外观（glass.css 的主题差异化部分） */
val LocalGlassPalette = staticCompositionLocalOf { GlassTokens.Light }

/** 当前是否暗色主题（暗色专属规则的判据，如 input/80、destructive 环 40%） */
val LocalIsDark = staticCompositionLocalOf { false }

/** 当前内容前景色：容器类组件（按钮/徽标/警告条…）就地覆盖，MuiText 默认读它 */
val LocalMuiContentColor = staticCompositionLocalOf<Color> { Color.Unspecified }

/** 玻璃背面里「页面」的颜色：玻璃组件透过球折射它；容器可覆盖（默认退到 background） */
val LocalMuiPageColor = staticCompositionLocalOf<Color> { Color.Unspecified }

/** 根主题按内容尺寸绘制底色并提供共享采样层。嵌套主题沿用最近的背景。 */
@Composable
fun MuiTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MuiThemeValues(darkTheme) {
        if (LocalGlassBackdrop.current == null) {
            ThemeBackdrop(LocalMuiPalette.current.background, content)
        } else {
            content()
        }
    }
}

/**
 * 自定义页面背景。仅将要被折射的图片、渐变或滚动内容放在 [background] 中。
 * 传 null 时只提供主题令牌，保留父级背景与原有布局，适用于透明宿主。
 */
@Composable
fun MuiTheme(
    background: (@Composable BoxScope.() -> Unit)?,
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MuiThemeValues(darkTheme) {
        if (background == null) content()
        else GlassBackdrop(background = background) { content() }
    }
}

/** 透明窗口只提供主题令牌，不新增背景、图层或布局节点。 */
@Composable
fun MuiTransparentTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MuiTheme(background = null, darkTheme = darkTheme, content = content)
}

@Composable
private fun MuiThemeValues(darkTheme: Boolean, content: @Composable () -> Unit) {
    val palette = if (darkTheme) MuiColors.Dark else MuiColors.Light
    val glass = if (darkTheme) GlassTokens.Dark else GlassTokens.Light
    CompositionLocalProvider(
        LocalMuiPalette provides palette,
        LocalGlassPalette provides glass,
        LocalIsDark provides darkTheme,
        // 无像素图时，按实际背景色计算控件前景对比度。
        LocalMuiPageColor provides if (LocalGlassBackdrop.current != null) {
            LocalMuiPageColor.current.takeUnless { it == Color.Unspecified } ?: palette.background
        } else palette.background,
        // 关掉 Foundation 默认的「按压灰罩」：默认实现按下时画一块 30% 黑的**矩形**，
        // 不认识圆角，于是任何没写 indication = null 的 clickable 按下去整块发灰、
        // 圆角外还露直角。Mui 没有 ripple 语言，这里一次管住库内和接入方的所有 clickable。
        // 详见 MuiNoIndication 的注释。
        LocalIndication provides MuiNoIndication,
        content = content,
    )
}
