import "../presets/segment.css"
import { segmentPreset } from "../presets/values.ts"
/** @file 分段玻璃预设。负责轮廓、渲染层、按压缩放和降级外观。 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { GlassLens, type GlassOutline } from "./liquid-glass"
import "./segment-glass.css"

/** 玻璃滑动的缓动（与开关 thumb 的吸附同一条手感） */
const GLIDE = "--seg-anchor-x var(--segment-glide) var(--motion-glide)"
const STABLE_BACKDROP_GLIDE = "translate 220ms cubic-bezier(0.22, 1, 0.36, 1)"

/** 为按压外鼓和拖动拉伸预留画布边距。 */
const LENS_MARGIN_RATIO = 0.6
const SEGMENT_COMPRESSION = segmentPreset.segmentCompress

export function segmentGlassMargin(height: number, width = 0) {
  return Math.ceil(Math.max(height * LENS_MARGIN_RATIO, width * .14 + height * .44))
}

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => boolean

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
    const root = rootRef.current
    if (root && liveLens) {
      // 图文以各自的布局中心缩放。玻璃经过段间时，只留下弧面的局部折射。
      const lensX = outline ? (outline.left + outline.right) / 2 : 0
      for (const item of root.querySelectorAll<HTMLElement>('[data-slot="toggle-group-ink"]')) {
        const rect = item.getBoundingClientRect()
        const distance = Math.abs(rect.left + rect.width / 2 - lensX) / box.w
        const t = Math.min(1, Math.max(0, (distance - segmentPreset.segmentInkStart) / segmentPreset.segmentInkRange))
        const weight = outline ? 1 - t*t*(3 - 2*t) : 0
        const scale = 1 - SEGMENT_COMPRESSION * pressProgressRef.current * weight
        item.style.setProperty("--seg-ink-scale", String(scale))
      }
    }
    if (root && !outline?.directInk) root.style.removeProperty("--seg-rail-clip")
    if (!outline) return
    // 高光跟随当前实际显示的折射轮廓，包括拖动时的拉伸。
    const glass = glassRef.current
    if (glass) {
      const width = outline.right - outline.left
      const height = outline.bottom - outline.top
      if (root && outline.directInk) {
        // 原轨道只画在透镜外，避免浏览器再次折射同一条边。
        const r = root.getBoundingClientRect()
        const scale = 1 + segmentPreset.segmentGrow * pressProgressRef.current
        const cx = r.width / 2 + ((outline.left + outline.right - r.left - r.right) / 2) / scale
        const cy = (r.height - 4) / 2 + (outline.top + outline.bottom - r.top - r.bottom) / (2 * scale)
        const hole = (zoom: number) => {
          const rx = outline.radiusX / zoom
          const ry = outline.radiusY / zoom
          const dx = width / (2 * zoom) - rx
          return `M${cx-dx} ${cy-ry}H${cx+dx}A${rx} ${ry} 0 0 1 ${cx+dx} ${cy+ry}H${cx-dx}A${rx} ${ry} 0 0 1 ${cx-dx} ${cy-ry}Z`
        }
        const outer = `M-16 -16H${r.width+16}V${r.height+16}H-16Z`
        root.style.setProperty("--seg-rail-clip", `path(evenodd,"${outer}${hole(scale)}")`)
        // 以透镜中心压缩内层底色，反算裁剪半径，让内外两层沿同一轮廓相接。
        const inner = scale * (1 - SEGMENT_COMPRESSION * pressProgressRef.current)
        root.style.setProperty("--seg-rail-inner", `path("${hole(inner)}")`)
        root.style.setProperty("--seg-rail-transform", `translate(${(cx-r.width/2)*(scale-inner)}px, ${(cy-(r.height-4)/2)*(scale-inner)}px) scale(${inner})`)
      }
      glass.style.setProperty("--seg-highlight-width", `${width}px`)
      glass.style.setProperty("--seg-highlight-height", `${height}px`)
      glass.style.setProperty("--seg-highlight-radius", `${outline.radiusX}px / ${outline.radiusY}px`)
    }
  }, [glassRef, rootRef, pressProgressRef, onOutlineChange, liveLens, box.w])
  const lensMargin = segmentGlassMargin(box.h, liveLens ? box.w : 0)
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

  // 图文和内侧轨道共用透镜中心、按压进度和压缩率。轨道的轮廓与图文一起送进着色器。
  const paintSegmentSurface = React.useCallback<Painter>((ctx, width, height, dpr) => {
    const root = rootRef.current
    const glass = glassRef.current
    if (!root || !glass) return false
    const r = root.getBoundingClientRect()
    const g = glass.getBoundingClientRect()
    const y = g.top + g.height / 2
    const progress = pressProgressRef.current
    const scale = 1 - SEGMENT_COMPRESSION * progress
    const railScale = 1 + segmentPreset.segmentGrow * progress
    const railWidth = r.width * railScale * scale
    const railHeight = (r.height - 4) * railScale * scale
    ctx.save()
    ctx.beginPath()
    const x = g.left + g.width / 2
    const left = x + (r.left + r.width / 2 - x) * scale - railWidth / 2
    const top = y + (r.top + r.height / 2 - y) * scale - railHeight / 2
    ctx.roundRect(left, top,
      railWidth, railHeight, railHeight / 2)
    ctx.strokeStyle = getComputedStyle(root, "::before").borderTopColor
    ctx.lineWidth = 1
    ctx.stroke()
    const ready = paintInk(ctx, width, height, dpr)
    ctx.restore()
    return ready
  }, [rootRef, glassRef, pressProgressRef, paintInk])

  const insetY = Math.round(box.h * 0.06)
  const insetX = Math.max(0, insetY - 2)
  // 实时折射图需要异步解码。按压时复用展开尺寸的图，让合成层连续缩放。
  // 以三栏图文组的 108px 行程为基准，补偿长底条按压放大 5% 后额外伸出的部分。
  const travel = trackMax - trackMin
  const extraScale = travel > segmentPreset.segmentBaseline && liveLens ? segmentPreset.segmentGrow * (travel - segmentPreset.segmentBaseline) / travel : 0
  const position = liveLens ? "var(--seg-follow-x, var(--seg-anchor-x))" : `var(--seg-follow-x, ${glassLeft}px)`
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
          "--seg-anchor-x": `${glassLeft}px`,
          translate: extraScale
            ? `calc(${position} + (${position} - ${(trackMin + trackMax) / 2}px) * ${extraScale} * var(--glass-segment-press, 0)) calc(${box.y}px + var(--seg-pull-y, 0px))`
            : `${position} calc(${box.y}px + var(--seg-pull-y, 0px))`,
          width: box.w,
          height: box.h,
          transition: `var(--seg-transition, ${liveLens ? GLIDE : stableGlass ? STABLE_BACKDROP_GLIDE : "translate 280ms cubic-bezier(.32,.72,0,1)"})`,
          // 画布外扩量：GlassLens 的 inset 类读它，与 shapes 的中心同源
          ...(!stableGlass && { "--glass-lens-compress": SEGMENT_COMPRESSION }),
          "--lens-margin": `${lensMargin}px`,
          ...(liveLens && {
            "--seg-full-width": `${lensWidth * segmentPreset.segmentScaleX}px`,
            "--seg-full-height": `${lensHeight * segmentPreset.segmentScaleY}px`,
            "--seg-rest-x": 1 / segmentPreset.segmentScaleX,
            "--seg-rest-y": 1 / segmentPreset.segmentScaleY,
          }),
          "--shadow-glass-sm": "0 var(--segment-shadow-offset) 3px color-mix(in srgb, var(--shadow-glass-ink) calc(100% * var(--glass-segment-press, 0)), transparent)",
        } as React.CSSProperties
      }
    >
      <GlassLens
        restBody="gray" bodyProgress="var(--glass-segment-press, 0)"
        live
        motion={liveLens ? 0 : 3}
        motionReference={rootRef}
        lens={liveLens ? 1 : pressProgressRef}
        shapes={[
          {
            cx: lensMargin + box.w / 2,
            cy: lensMargin + box.h / 2,
            get hw() {
              return liveLens ? lensWidth * segmentPreset.segmentScaleX / 2 : lensWidth / 2 + box.h * 0.12 * pressProgressRef.current
            },
            hh: lensHeight * (liveLens ? segmentPreset.segmentScaleY / 2 : .5),
            radius: lensHeight * (liveLens ? segmentPreset.segmentScaleY / 2 : .5),
            swell: liveLens ? 0 : 1,
          },
        ]}
        {...(useBrowserBackdropOnly
          ? { browserBackdrop: true as const, ink: liveLens ? paintSegmentSurface : undefined, stabilizeBackdrop: stableGlass, onOutlineChange: onOutlineChange ? updateOutline : undefined }
          : { browserBackdrop: true, backdrop: paintTrack, ink: paintInk })}
        fallback={
          <span
            className="absolute rounded-full"
            style={{
              inset: `${lensMargin + insetY}px ${lensMargin + insetX}px`,
              backgroundColor: "var(--glass-segment-fallback-color, color-mix(in oklab, var(--muted) calc(100% - 35% * var(--glass-segment-press, 0)), transparent))",
              boxShadow: "var(--glass-segment-fallback-shadow, none)",
              filter: "drop-shadow(var(--shadow-glass-sm))",
              scale: liveLens ? "calc(1 + (var(--segment-scale-x) - 1) * var(--glass-segment-press, 0)) calc(1 + (var(--segment-scale-y) - 1) * var(--glass-segment-press, 0))" : `calc(1 + ${box.h * 0.66 / (box.w - 2 * insetX)} * var(--glass-segment-press, 0)) calc(1 + 0.48 * var(--glass-segment-press, 0))`,
            }}
          />
        }
        // 单选组增强透镜内部的压缩，抵消底条按压时的放大。
        className={cn(
          "absolute inset-[calc(var(--lens-margin)*-1)]",
          liveLens && "segment-glass-live"
        )}
      />
    </span>
  )
}
