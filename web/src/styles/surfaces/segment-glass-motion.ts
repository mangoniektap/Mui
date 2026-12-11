/** @file 分段玻璃的按压、限速跟随和回弹。所有位置以 CSS 像素表示。 */
import * as React from "react"

export function useSegmentGlassMotion({
  rootRef, glassRef, trackMin, trackMax, liveLens, refreshCoverage, maxSpeed = Math.max(440, (trackMax - trackMin) / 0.27),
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
  const pointerHeld = React.useRef(false)
  const pressFrame = React.useRef(0)
  const pressPhase = React.useRef(0)
  const followFrame = React.useRef(0)
  React.useEffect(() => () => {
    cancelAnimationFrame(pressFrame.current)
    cancelAnimationFrame(followFrame.current)
  }, [])
  const target = React.useRef(0)
  const released = React.useRef(false)
  const clampX = (x: number) => Math.min(trackMax, Math.max(trackMin, x))

  /** 短按在同一条时间线上越过峰值，连点则从当前相位反向。 */
  function animatePress(expanding: boolean) {
    cancelAnimationFrame(pressFrame.current)
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(34, Math.max(0, now - last))
      last = now
      let phase = pressPhase.current + (expanding ? dt : -dt) / 200
      if (phase >= 1 && !pointerHeld.current) {
        expanding = false
        phase = 2 - phase
      }
      phase = Math.min(1, Math.max(0, phase))
      pressPhase.current = phase
      const progress = 1 - (1 - phase) ** 3 * (1 + 3 * phase)
      pressProgressRef.current = progress
      rootRef.current?.style.setProperty("--glass-segment-press", String(progress))
      if (expanding ? phase < 1 : phase > 0) pressFrame.current = requestAnimationFrame(tick)
    }
    pressFrame.current = requestAnimationFrame(tick)
  }

  function stopFollowing() {
    cancelAnimationFrame(followFrame.current)
    followFrame.current = 0
    const glass = glassRef.current
    glass?.style.removeProperty("--seg-follow-x")
    glass?.style.removeProperty("--seg-stretch")
    glass?.style.removeProperty("--seg-transition")
    refreshCoverage()
  }

  /** 位移和形变分别使用阻尼弹簧。位移限速，玻璃在急停后继续回弹。 */
  function followPointer(baseX: number) {
    const glass = glassRef.current
    if (!glass) return
    let x = parseFloat(getComputedStyle(glass).translate) || baseX
    let velocity = 0
    let stretch = 0
    let stretchVelocity = 0
    glass.style.setProperty("--seg-transition", "none")
    glass.style.setProperty("--seg-follow-x", `${x}px`)
    let last = performance.now()
    const tick = (now: number) => {
      // 小步积分，低帧率下也避免弹簧过冲失控。
      let remaining = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 240)
        remaining -= dt
        velocity += ((target.current - x) * 1444 - 50 * velocity) * dt
        velocity = Math.max(-maxSpeed, Math.min(maxSpeed, velocity))
        x += velocity * dt
        if (x < trackMin || x > trackMax) {
          x = clampX(x)
          velocity = 0
        }
        const strain = 0.21 * Math.abs(velocity) / maxSpeed
        stretchVelocity += ((strain - stretch) * 1156 - 31 * stretchVelocity) * dt
        stretch += stretchVelocity * dt
      }
      const arrived = Math.abs(target.current - x) < 0.1 && Math.abs(velocity) < 3
      glass.style.setProperty("--seg-follow-x", `${arrived ? target.current : x}px`)
      if (liveLens) glass.style.setProperty("--seg-stretch", String(1 + stretch))
      if (released.current && Math.abs(target.current - x) < 24 && pointerHeld.current) {
        pointerHeld.current = false
        if (pressPhase.current === 1) animatePress(false)
      }
      followFrame.current = arrived && released.current && Math.abs(stretch) < 0.002 && Math.abs(stretchVelocity) < 0.05
        ? requestAnimationFrame(stopFollowing)
        : requestAnimationFrame(tick)
    }
    followFrame.current = requestAnimationFrame(tick)
  }

  return {
    progress: pressProgressRef,
    press() {
      released.current = false
      pointerHeld.current = true
      stopFollowing()
      animatePress(true)
    },
    follow(x: number, baseX: number) {
      target.current = x
      if (!followFrame.current) followPointer(baseX)
    },
    release(destination?: number) {
      released.current = true
      if (destination !== undefined && followFrame.current) {
        target.current = destination
      } else {
        pointerHeld.current = false
        if (pressPhase.current === 1) animatePress(false)
      }
    },
    cancel() {
      pointerHeld.current = false
      animatePress(false)
      stopFollowing()
    },
  }
}
