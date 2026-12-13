import { segmentPreset } from "../presets/values.ts"
import { tokens as T } from "../tokens/system.ts"
/** @file 分段玻璃的按压、限速跟随和回弹。所有位置以 CSS 像素表示。 */
import * as React from "react"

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
  const tap = React.useRef<Animation | null>(null)
  const tapStart = React.useRef<number | null>(null)
  const followFrame = React.useRef(0)
  React.useEffect(() => () => {
    tap.current?.cancel()
    pressMotion.dispose()
    cancelAnimationFrame(followFrame.current)
  }, [pressMotion])
  const target = React.useRef(0)
  const released = React.useRef(false)
  const limit = segmentPreset.segmentOverdrag
  const pullY = React.useRef(0)

  function stopFollowing() {
    tap.current?.cancel()
    tapStart.current = null
    cancelAnimationFrame(followFrame.current)
    followFrame.current = 0
    const glass = glassRef.current
    pullY.current = 0
    glass?.style.removeProperty("--seg-pull-y")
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
    let x = parseFloat(style.getPropertyValue("--seg-anchor-x") || style.translate) || baseX
    let y = 0
    let vy = 0
    let velocity = 0
    let stretch = 0
    let stretchVelocity = 0
    glass.style.setProperty("--seg-transition", "none")
    glass.style.setProperty("--seg-follow-x", `${x}px`)
    let last = performance.now()
    const tick = (now: number) => {
      // 小步积分，低帧率下也避免弹簧过冲失控。
      let remaining = Math.min(T.springMaxStep / 1000, Math.max(0, now - last) / 1000)
      last = now
      const excess = Math.max(0, target.current - trackMax, trackMin - target.current)
      const pull = (excess - Math.abs(pullY.current)) * segmentPreset.segmentGrow / limit
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / T.springStepHz)
        remaining -= dt
        velocity += ((target.current - x) * T.springFollow - T.springDamping * velocity) * dt
        velocity = Math.max(-maxSpeed, Math.min(maxSpeed, velocity))
        x += velocity * dt
        vy += ((pullY.current - y) * T.springFollow - T.springDamping * vy) * dt
        y += vy * dt
        const strain = T.springStrain * Math.abs(velocity) / maxSpeed + pull
        stretchVelocity += ((strain - stretch) * T.springStretch - T.springStretchDamping * stretchVelocity) * dt
        stretch += stretchVelocity * dt
      }
      glass.style.setProperty("--seg-pull-y", y + "px")
      const arrived = Math.abs(target.current - x) < 0.1 && Math.abs(velocity) < 3 &&
        Math.abs(y - pullY.current) < 0.1 && Math.abs(vy) < 3
      glass.style.setProperty("--seg-follow-x", `${arrived ? target.current : x}px`)
      if (liveLens) glass.style.setProperty("--seg-stretch", String(1 + stretch))
      if (released.current && Math.abs(target.current - x) < T.springRelease) {
        pressMotion.release()
      }
      followFrame.current = arrived && released.current && Math.abs(stretch) < 0.002 && Math.abs(stretchVelocity) < 0.05
        ? requestAnimationFrame(stopFollowing)
        : requestAnimationFrame(tick)
    }
    followFrame.current = requestAnimationFrame(tick)
  }

  return {
    progress: pressProgressRef,
    press(travel: boolean) {
      released.current = false
      stopFollowing()
      if (travel && liveLens) tapStart.current = performance.now()
      pressMotion.press()
    },
    follow(x: number, baseX: number, dy: number) {
      if (!followFrame.current && x === baseX && dy === 0) return
      tapStart.current = null
      const edge = Math.min(trackMax, Math.max(trackMin, x))
      target.current = edge + limit * Math.tanh((x - edge) / (2 * limit))
      pullY.current = limit / 2 * Math.tanh(dy / limit)
      if (!followFrame.current) followPointer(baseX)
    },
    release(destination?: number) {
      released.current = true
      pullY.current = 0
      if (destination !== undefined && followFrame.current) {
        target.current = destination
      } else {
        pressMotion.release()
        const elapsed = tapStart.current === null ? Infinity : performance.now() - tapStart.current
        if (elapsed < segmentPreset.segmentTapLimit && glassRef.current) {
          // 只在短按换段后收窄，拖拽由速度弹簧独立控制。
          tap.current = glassRef.current.animate([
            { "--seg-stretch": 1, easing: "ease-in-out" },
            { "--seg-stretch": 1 - segmentPreset.segmentSqueeze, easing: "ease-in-out" },
            { "--seg-stretch": 1 },
          ], { delay: segmentPreset.segmentSettleDelay - elapsed, duration: segmentPreset.segmentSettleTime })
        }
      }
    },
    cancel() {
      pressMotion.cancel()
      stopFollowing()
    },
  }
}
