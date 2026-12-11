/** @file 分段玻璃预设。负责轮廓、渲染层、按压缩放和降级外观。 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { GlassLens, type GlassOutline } from "./liquid-glass"
import "./segment-glass.css"

/** 玻璃滑动的缓动（与开关 thumb 的吸附同一条手感） */
const GLIDE = "translate 280ms cubic-bezier(0.32, 0.72, 0, 1)"
const STABLE_BACKDROP_GLIDE = "translate 220ms cubic-bezier(0.22, 1, 0.36, 1)"

/** 为按压外鼓和拖动拉伸预留画布边距。 */
const LENS_MARGIN_RATIO = 0.6

export function segmentGlassMargin(height: number) {
  return Math.ceil(height * LENS_MARGIN_RATIO)
}

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => void

export function SegmentGlass({
  box, glassLeft, trackMin, trackMax, glassRef, rootRef, refreshCoverage, stableGlass, liveLens,
  useBrowserBackdropOnly, onOutlineChange, paintInk, progress: pressProgressRef,
}: {
  box: { w: number; h: number; y: number }
  glassLeft: number
  trackMin: number
  trackMax: number
  glassRef: React.RefObject<HTMLSpanElement | null>
  rootRef: React.RefObject<HTMLElement | null>
  refreshCoverage: () => void
  stableGlass: boolean
  liveLens: boolean
  useBrowserBackdropOnly: boolean
  onOutlineChange?: (outline: GlassOutline | null) => void
  paintInk: Painter
  progress: React.RefObject<number>
}) {
  const updateOutline = React.useCallback((outline: GlassOutline | null) => {
    onOutlineChange?.(outline)
    if (!outline) return
    // 高光跟随当前实际显示的折射轮廓，包括拖动时的拉伸。
    const glass = glassRef.current
    if (glass) {
      const width = outline.right - outline.left
      const height = outline.bottom - outline.top
      glass.style.setProperty("--seg-highlight-width", `${width}px`)
      glass.style.setProperty("--seg-highlight-height", `${height}px`)
      glass.style.setProperty("--seg-highlight-radius", `${outline.radiusX}px / ${outline.radiusY}px`)
    }
  }, [glassRef, onOutlineChange])
  const lensMargin = segmentGlassMargin(box.h)
  /**
   * 由浏览器提供页面背景，轨道和导航文字独立绘制以保留原来的着色和折射。
   * 玻璃是最顶层，段本身被它盖住，所以内容必须在这里重绘一遍再折射，
   * 否则玻璃滑过时字会整块消失。滑动时底座相对画布在动，所以用 live 每帧重画。
   */
  const paintTrack = React.useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => {
      const root = rootRef.current
      const glass = glassRef.current
      if (!root || !glass) return
      const cs = getComputedStyle(root)
      const r = root.getBoundingClientRect()
      const g = glass.getBoundingClientRect()
      const m = lensMargin
      // 画布左上（CSS 坐标）= 玻璃块左上 − 外扩量；以下全部换算成画布坐标
      const dx = r.left - g.left + m
      const dy = r.top - g.top + m

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w / dpr, h / dpr)

      // 底座：实色胶囊 + 一圈投影（白底座压在白页面上，全靠这圈影子给出边界）
      const radius = r.height / 2
      ctx.save()
      ctx.shadowColor = "rgba(0, 0, 0, 0.12)"
      ctx.shadowBlur = 4
      ctx.shadowOffsetY = 1
      ctx.fillStyle = cs.backgroundColor
      ctx.beginPath()
      ctx.roundRect(dx, dy, r.width, r.height, radius)
      ctx.fill()
      ctx.restore()

      // 底座的 1px 描边也要画进纹理：玻璃块压在底座上、斜面会把框线折出来，
      // 不画的话玻璃盖住的那一段边框就断了（canvas 范围外由 DOM 补，颜色同源所以接得上）。
      const bw = root.clientLeft || 1
      ctx.strokeStyle = cs.borderTopColor
      ctx.lineWidth = bw
      ctx.beginPath()
      ctx.roundRect(
        dx + bw / 2,
        dy + bw / 2,
        r.width - bw,
        r.height - bw,
        radius - bw / 2
      )
      ctx.stroke()

      ctx.restore()
    },
    [glassRef, rootRef, lensMargin]
  )

  const insetY = Math.round(box.h * 0.06)
  const insetX = Math.max(0, insetY - 2)
  // 实时折射图需要异步解码。按压时复用展开尺寸的图，让合成层连续缩放。
  // 以三栏图文组的 108px 行程为基准，补偿长底条按压放大 3% 后额外伸出的部分。
  const travel = trackMax - trackMin
  const extraScale = travel > 108 && liveLens ? 0.03 * (travel - 108) / travel : 0
  const position = `var(--seg-follow-x, ${glassLeft}px)`
  const lensWidth = box.w - 2 * insetX
  const lensHeight = box.h - 2 * insetY
  return (
    <span
      ref={glassRef}
      onTransitionEnd={refreshCoverage}
      aria-hidden
      className="segment-glass-lens pointer-events-none absolute top-0 left-0 z-20 [--segment-shadow-offset:1px] dark:[--segment-shadow-offset:0px]"
      style={
        {
          translate: `${position} ${box.y}px`,
          transform: extraScale ? `translateX(calc((${position} - ${(trackMin + trackMax) / 2}px) * ${extraScale} * var(--glass-segment-press, 0)))` : undefined,
          width: box.w,
          height: box.h,
          transition: `var(--seg-transition, ${stableGlass ? STABLE_BACKDROP_GLIDE : GLIDE})`,
          // 画布外扩量：GlassLens 的 inset 类读它，与 shapes 的中心同源
          "--lens-margin": `${lensMargin}px`,
          ...(liveLens && {
            "--seg-full-width": `calc(${lensWidth + box.h * 0.24}px + ${lensHeight * 2}px * var(--glass-press-swell))`,
            "--seg-full-height": `calc(${lensHeight}px * (1 + 2 * var(--glass-press-swell)))`,
            "--seg-rest-x": `calc(${lensWidth} / (${lensWidth + box.h * 0.24} + ${lensHeight * 2} * var(--glass-press-swell)))`,
            "--seg-rest-y": "calc(1 / (1 + 2 * var(--glass-press-swell)))",
          }),
          "--glass-gray": "calc(1 - var(--glass-segment-press, 0))",
          "--shadow-glass-sm": "0 var(--segment-shadow-offset) 3px color-mix(in srgb, var(--shadow-glass-ink) calc(100% * var(--glass-segment-press, 0)), transparent)",
        } as React.CSSProperties
      }
    >
      <GlassLens
        live
        motion={liveLens ? 0 : 3}
        motionReference={rootRef}
        lens={liveLens ? 1 : pressProgressRef}
        shapes={[
          {
            cx: lensMargin + box.w / 2,
            cy: lensMargin + box.h / 2,
            get hw() {
              return box.w / 2 - insetX + box.h * 0.12 * (liveLens ? 1 : pressProgressRef.current)
            },
            hh: box.h / 2 - insetY,
            radius: box.h / 2 - insetY,
            swell: 1,
          },
        ]}
        {...(useBrowserBackdropOnly
          ? { browserBackdrop: true as const, stabilizeBackdrop: stableGlass, onOutlineChange: onOutlineChange ? updateOutline : undefined }
          : { browserBackdrop: true, backdrop: paintTrack, ink: paintInk })}
        fallback={
          <span
            className="absolute rounded-full"
            style={{
              inset: `${lensMargin + insetY}px ${lensMargin + insetX}px`,
              backgroundColor: "var(--glass-segment-fallback-color, color-mix(in oklab, var(--muted) calc(100% - 35% * var(--glass-segment-press, 0)), transparent))",
              boxShadow: "var(--glass-segment-fallback-shadow, none)",
              filter: "drop-shadow(var(--shadow-glass-sm))",
              scale: `calc(1 + ${box.h * 0.66 / (box.w - 2 * insetX)} * var(--glass-segment-press, 0)) calc(1 + 0.48 * var(--glass-segment-press, 0))`,
            }}
          />
        }
        // 单选组增强透镜内部的压缩，抵消底条按压时的放大。
        className={cn(
          "absolute inset-[calc(var(--lens-margin)*-1)] [--glass-lens-decay:0.7]",
          liveLens && "segment-glass-live",
          !stableGlass && "[--glass-lens-compress:0.18]"
        )}
      />
    </span>
  )
}
