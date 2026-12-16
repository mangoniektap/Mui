import { segmentPreset } from "../presets/values.ts"
import { tokens as T } from "../tokens/system.ts"
/** @file 分段玻璃的按压、限速跟随和回弹。所有位置以 CSS 像素表示。 */
import * as React from "react"

import { SegmentDynamics } from "./segment-dynamics"
import { glassGrowth } from "./glass-environment"
import { createGlassPressMotion } from "./glass-press-motion"

export function useSegmentGlassMotion({
  rootRef, glassRef, trackMin, trackMax, liveLens, refreshCoverage, maxSpeed = Math.max(T.springSpeed, (trackMax - trackMin) * 1000 / T.springTravel),
}: {
  rootRef: React.RefObject<HTMLElement | null>
  glassRef: React.RefObject<HTMLElement | null>
  trackMin: number
  trackMax: number
  liveLens: boolean
  refreshCoverage: () => void
  maxSpeed?: number
}) {
  /** 轮廓、颜色和阴影共用同一进度，不随 React 的渲染时机切换。 */
  const pressProgressRef = React.useRef(0)
  const pressMotion = React.useMemo(() => createGlassPressMotion(progress => {
    pressProgressRef.current = progress
    glassGrowth(rootRef.current,segmentPreset.segmentGrow*progress)
    rootRef.current?.style.setProperty("--glass-segment-press", String(progress))
  }, segmentPreset.segmentExpand, segmentPreset.segmentRelease, segmentPreset.segmentExpand), [rootRef])
  const followFrame = React.useRef(0)
  React.useEffect(() => () => {
    pressMotion.dispose()
    cancelAnimationFrame(followFrame.current)
  }, [pressMotion])
  const target = React.useRef(0)
  const released = React.useRef(false)
  const limit = segmentPreset.segmentOverdrag
  const microStrain = React.useRef(0)

  function stopFollowing() {
    cancelAnimationFrame(followFrame.current)
    followFrame.current = 0
    const glass = glassRef.current
    microStrain.current = 0
    glass?.style.removeProperty("--seg-follow-x")
    glass?.style.removeProperty("--seg-stretch")
    glass?.style.removeProperty("--seg-transition")
    refreshCoverage()
  }

  /** 位移和形变分别使用阻尼弹簧。位移限速，玻璃在急停后继续回弹。 */
  function followPointer(baseX: number) {
    const glass = glassRef.current
    if (!glass) return
    const style = getComputedStyle(glass)
    const anchor = parseFloat(style.getPropertyValue("--seg-anchor-x") || style.translate)
    const motion = new SegmentDynamics(Number.isFinite(anchor) ? anchor : baseX)
    glass.style.setProperty("--seg-transition", "none")
    glass.style.setProperty("--seg-follow-x", `${motion.x}px`)
    let last = performance.now()
    const tick = (now: number) => {
      motion.advance(target.current, maxSpeed, microStrain.current, Math.max(0, now - last) / 1000, released.current)
      last = now
      const { x, velocity, stretch, stretchVelocity } = motion
      const arrived = Math.abs(target.current - x) < 0.1 && Math.abs(velocity) < 3
      glass.style.setProperty("--seg-follow-x", `${arrived ? target.current : x}px`)
      if (liveLens) glass.style.setProperty("--seg-stretch", String(1 + stretch))
      if (released.current && motion.canRetract(target.current)) {
        pressMotion.release()
      }
      followFrame.current = arrived && released.current && Math.abs(motion.flow) < 0.01 && Math.abs(stretch) < 0.002 && Math.abs(stretchVelocity) < 0.05
        ? requestAnimationFrame(() => released.current ? stopFollowing() : tick(performance.now()))
        : requestAnimationFrame(tick)
    }
    followFrame.current = requestAnimationFrame(tick)
  }

  return {
    progress: pressProgressRef,
    press(travel: boolean, baseX: number) {
      released.current = false
      microStrain.current = 0
      if (followFrame.current || (travel && liveLens)) {
        target.current = baseX
        if (!followFrame.current) followPointer(baseX)
      }
      pressMotion.press()
    },
    follow(baseX: number, dx: number, dy: number, dragging: boolean) {
      if (!followFrame.current && dx === 0 && dy === 0) return
      const x = dragging ? baseX + dx : baseX
      const edge = Math.min(trackMax, Math.max(trackMin, x))
      target.current = edge + limit * Math.tanh((x - edge) / (2 * limit))
      // 轻推只改变长宽比，纵向手势永远不改变中心坐标。
      microStrain.current = dragging ? 0 : segmentPreset.segmentPull * Math.tanh((Math.abs(dx) - Math.abs(dy)) / limit)
      if (!followFrame.current) followPointer(baseX)
    },
    release(destination?: number) {
      released.current = true
      microStrain.current = 0
      if (destination !== undefined && followFrame.current) {
        target.current = destination
      } else {
        pressMotion.release()
      }
    },
    cancel(destination?: number) {
      pressMotion.cancel()
      released.current = true
      microStrain.current = 0
      if (destination !== undefined && followFrame.current) target.current = destination
      else stopFollowing()
    },
  }
}
