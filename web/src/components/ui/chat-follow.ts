import { chatPreset } from "../../styles/presets/values.ts"
/** 临界阻尼解析解，单位为 px 和秒。追加时沿用上一帧速度，停在新目标处。 */
export function advanceFollow(position: number, speed: number, target: number, elapsedMs: number) {
  const dt = Math.max(0, elapsedMs) / 1000
  const rate = chatPreset.motionChatFollow
  const distance = Math.max(0, target - position)
  const decay = Math.exp(-rate * dt)
  const drift = (rate * distance - speed) * dt
  return {
    position: target - Math.max(0, distance + drift) * decay,
    speed: Math.max(0, (speed + rate * drift) * decay),
  }
}
