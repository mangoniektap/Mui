import { segmentPreset } from "../presets/values.ts"
import { tokens as T } from "../tokens/system.ts"

/** Signed flow lags the lens. Braking and reversing squeeze it across the travel axis. */
export class SegmentDynamics {
  x: number
  velocity = 0
  flow = 0
  stretch = 0
  stretchVelocity = 0

  constructor(x: number) { this.x = x }

  canRetract(target: number) {
    return Math.abs(target - this.x) < T.springRelease && Math.abs(this.velocity) < segmentPreset.segmentReturnSpeed
  }

  advance(target: number, maxSpeed: number, pull: number, seconds: number, released = false) {
    // Change the natural frequency after lift-off without resetting velocity.
    const rate = released ? segmentPreset.segmentReturnRate : 1
    let remaining = Math.min(T.springMaxStep / 1000, seconds)
    while (remaining > 0) {
      const dt = Math.min(remaining, 1 / T.springStepHz)
      remaining -= dt
      this.velocity += ((target - this.x) * T.springFollow * rate - T.springDamping * this.velocity) * rate * dt
      this.velocity = Math.max(-maxSpeed, Math.min(maxSpeed, this.velocity))
      this.x += this.velocity * dt

      // Local speed, independent of the number of items in the track.
      const speed = Math.tanh(2 * this.velocity / T.springSpeed)
      this.flow += (speed - this.flow) * (1 - Math.exp(-dt * rate * 1000 / T.springMemory))
      const brake = Math.max(0, Math.abs(this.flow) - Math.tanh(6 * this.flow) * speed)
      const strain = Math.max(-T.springStrain * 1.25, T.springStrain * Math.abs(speed) - T.springBrake * brake * Math.tanh(16 * Math.abs(this.flow))) + pull
      this.stretchVelocity += ((strain - this.stretch) * T.springStretch * rate - T.springStretchDamping * this.stretchVelocity) * rate * dt
      this.stretch += this.stretchVelocity * dt
    }
  }
}
