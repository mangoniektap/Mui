import "../presets/slider.css"
import { sliderPreset } from "../presets/values.ts"
import * as React from "react"
import { GlassLens, paintPageBackdrop } from "./liquid-glass"
import { createGlassPressMotion } from "./glass-press-motion"

/** 拇指件尺寸（px）：胶囊，高沿用原来那个圆的直径（轨道 8px 上本来就够），只把宽度加上去 */
const THUMB_W = sliderPreset.sliderWidth
const THUMB_H = sliderPreset.sliderHeight

/** 画布外扩：外鼓 0.3×短边 + 惯性应变放大都要装得下 */
const LENS_MARGIN = sliderPreset.sliderMargin


export const sliderThumbSize = {width: THUMB_W, height: THUMB_H}
export const sliderThumbSurface = "shadow-sm ring-[0.5px] ring-foreground/15 focus-visible:ring-4 focus-visible:ring-ring/50"

export function SliderGlass({thumbRef, pressed}: {
  thumbRef: React.RefObject<HTMLSpanElement | null>
  pressed: boolean
}) {
  // 静止时使用引擎的玉白实体，只在交互期间创建玻璃画布。
  const [progress, setProgress] = React.useState(0)
  const motion = React.useMemo(() => createGlassPressMotion(setProgress), [])
  React.useLayoutEffect(() => {
    if (pressed) motion.press()
    else motion.release()
  }, [motion, pressed])
  React.useEffect(() => () => motion.dispose(), [motion])

  /** 透镜背面：页面底色 + 轨道胶囊 + 已填充段 */
  const paintBackdrop = React.useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => {
      const thumb = thumbRef.current
      const root = thumb?.closest('[data-slot="slider"]') as HTMLElement | null
      if (!thumb || !root) return
      // 纹理原点 = 画布左上角（画布比球外扩 LENS_MARGIN），不是球的左上角
      const box =
        thumb.firstElementChild?.getBoundingClientRect() ??
        thumb.getBoundingClientRect()
      // 页面 = 轨道身后那一层。传 root 自己会把轨道色当成页面色铺满画布
      paintPageBackdrop(ctx, w, h, root.parentElement)
      const track = root.querySelector<HTMLElement>('[data-slot="slider-track"]')
      if (!track) return
      const t = track.getBoundingClientRect()
      const rail = () => {
        ctx.beginPath()
        ctx.roundRect(
          (t.left - box.left) * dpr,
          (t.top - box.top) * dpr,
          t.width * dpr,
          t.height * dpr,
          (Math.min(t.width, t.height) / 2) * dpr
        )
      }
      ctx.fillStyle = getComputedStyle(track).backgroundColor
      rail()
      ctx.fill()

      const range = track.querySelector<HTMLElement>('[data-slot="slider-range"]')
      const r = range?.getBoundingClientRect()
      if (!range || !r || r.width === 0 || r.height === 0) return
      // 已填充段：端头画成弧（圆角 = 半高）——玻璃里看到的是一条弧边，不是直切。
      // 左端那半个圆角与轨道自己的圆头重合，再靠 clip 收一次，不会露出方角。
      const x = (r.left - box.left) * dpr
      const y = (r.top - box.top) * dpr
      const rw = r.width * dpr
      const rh = r.height * dpr
      ctx.save()
      rail()
      ctx.clip()
      ctx.fillStyle = getComputedStyle(range).backgroundColor
      ctx.beginPath()
      ctx.roundRect(x, y, rw, rh, Math.min(rw, rh) / 2)
      ctx.fill()
      ctx.restore()
    },
    [thumbRef]
  )

  return (
    <GlassLens
      live
      motion={5} // 水滴惯性：带通位移驱动，起步甩长、急停挤扁后一阶回 0
      restBody="jade"
      bodyProgress={progress}
      lens={progress}
      shapes={[
        {
          cx: LENS_MARGIN + THUMB_W / 2,
          cy: LENS_MARGIN + THUMB_H / 2,
          hw: THUMB_W / 2,
          hh: THUMB_H / 2,
          radius: THUMB_H / 2, // 胶囊圆角 = 半高
          swell: 1, // 按住外鼓，量由引擎按 --glass-press-swell × 短边算
        },
      ]}
      backdrop={paintBackdrop}
      fallback={
        <span className="absolute inset-[var(--slider-margin)] rounded-full bg-foreground/6"
          style={{backgroundColor: "color-mix(in srgb, var(--glass-jade-color) calc(100% * var(--glass-jade)), color-mix(in srgb, var(--foreground) 6%, transparent))"}} />
      }
      className="pointer-events-none absolute -inset-[var(--slider-margin)] [--glass-lens-band:var(--slider-band)] [--glass-lens-compress:var(--slider-compress)]"
    />
  )
}
