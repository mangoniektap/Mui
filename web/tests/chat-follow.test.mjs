import assert from "node:assert/strict"
import test from "node:test"
import { advanceFollow } from "../src/components/ui/chat-follow.ts"

test("follow retains velocity without overshoot when new batches arrive", () => {
  let position = 0, speed = 0
  for (let frame = 0; frame < 120; frame++) {
    const target = 158 * Math.min(5, 1 + Math.floor(frame / 6))
    const next = advanceFollow(position, speed, target, 1000 / 60)
    assert.ok(next.position >= position && next.position <= target)
    assert.ok(next.speed >= 0)
    position = next.position
    speed = next.speed
  }
  assert.ok(790 - position < .5)
})

test("the same elapsed time gives the same position at different refresh rates", () => {
  const at = hz => {
    let point = {position:0, speed:0}
    for (let i = 0; i < hz / 2; i++)
      point = advanceFollow(point.position, point.speed, 158, 1000 / hz)
    return point.position
  }
  assert.ok(Math.abs(at(30) - at(120)) < 1e-6)
  assert.ok(at(60) > 157 && at(60) <= 158)
})
