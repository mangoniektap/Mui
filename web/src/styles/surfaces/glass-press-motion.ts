import { tokens as T } from "../tokens/system.ts"
/** Shared press timeline. A tap reaches the peak before returning. */
export function createGlassPressMotion(paint: (progress: number) => void, expandMs: number = T.motionPress, releaseMs: number = T.motionPress, maxStepMs: number = T.motionFrameCap) {
  let phase = 0
  let frame = 0
  let held = false

  function animate(expanding: boolean) {
    cancelAnimationFrame(frame)
    let last = performance.now()
    function tick(now: number) {
      const step = Math.min(maxStepMs, Math.max(0, now - last)) / (expanding ? expandMs : releaseMs)
      last = now
      phase += expanding ? step : -step
      if (phase >= 1 && !held) {
        phase = 1 - (phase - 1) * expandMs / releaseMs
        expanding = false
      }
      phase = Math.max(0, Math.min(1, phase))
      paint(1 - (1 - phase) ** 3 * (1 + 3 * phase))
      if (expanding ? phase < 1 : phase > 0) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  return {
    press() { held = true; animate(true) },
    release() {
      if (!held) return
      held = false
      if (phase === 1) animate(false)
    },
    cancel() { held = false; animate(false) },
    dispose() { cancelAnimationFrame(frame) },
  }
}
