import { glassMaterial, grayBlend, frostOptics } from "../src/styles/surfaces/glass-material.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { contourCut, glassBridge, tension } from "../src/styles/surfaces/glass-tension.ts"
import { luminance,legible } from "../src/styles/surfaces/glass-color.ts"
import { SegmentDynamics } from "../src/styles/surfaces/segment-dynamics.ts"
import { createGlassPressMotion } from "../src/styles/surfaces/glass-press-motion.ts"

test("segment stretches in flight, squeezes on reversal and settles at any refresh rate", () => {
  for (const hz of [30, 60, 120]) {
    const lens = new SegmentDynamics(0)
    let min = 0, max = 0
    for (let i = 1; i <= hz * 1.5; i++) {
      const t = i / hz
      lens.advance(400 * Math.max(0, Math.min(t, .8 - t)), 1500, 0, 1 / hz)
      if (t === .4) assert.ok(lens.stretch > .07 && lens.stretch < .085)
      if (t < .65) min = Math.min(min, lens.stretch)
      max = Math.max(max, lens.stretch)
    }
    assert.ok(min < -.075 && min > -.115, String(min))
    assert.ok(max < .1, String(max))
    assert.ok(Math.abs(lens.x) < .1 && Math.abs(lens.stretch) < .001)
  }
})

test("tap carries momentum into a second target and settles without snapping", () => {
  for (const hz of [30, 60, 120]) {
    const lens = new SegmentDynamics(0)
    const advance = (target, frames) => {
      for (let i = 0; i < frames; i++) lens.advance(target, 2200, 0, 1 / hz)
    }
    advance(74, hz / 10)
    assert.ok(lens.x > 60 && lens.x < 74)
    const before = lens.x
    advance(0, 1)
    assert.ok(lens.x > before - 16 && lens.stretch > 0)
    advance(0, hz)
    assert.ok(Math.abs(lens.x) < .1 && Math.abs(lens.stretch) < .001)
  }
})

test("lift-off keeps the lens open during the crossing and delays the return squeeze", () => {
  for (const hz of [30, 60, 120]) {
    const lens = new SegmentDynamics(0)
    let retract, farthest = 0, narrowest = 0, turnTime, squeezeTime
    for (let i = 1; i <= hz; i++) {
      lens.advance(74, 2200, 0, 1 / hz, true)
      if (!retract && lens.canRetract(74)) retract = i / hz
      if (lens.x > farthest) { farthest = lens.x; turnTime = i / hz }
      if (lens.stretch < narrowest) { narrowest = lens.stretch; squeezeTime = i / hz }
    }
    assert.ok(retract > .15 && retract <= .22)
    assert.ok(turnTime >= .18 && turnTime <= .24)
    assert.ok(squeezeTime >= .30 && squeezeTime <= .39)
    assert.ok(narrowest < -.07 && narrowest > -.11)
    assert.ok(Math.abs(lens.x - 74) < .1 && Math.abs(lens.stretch) < .001)
  }
})

test("frosted softens only its backdrop and preserves a sharp refracting bevel", () => {
  for (const body of ["jade", "gray", "transparent"]) {
    assert.deepEqual(frostOptics(body, 4, .14, .78), { blur: 0, alpha: 0, edge: 0 })
  }
  assert.deepEqual(frostOptics("frosted", 4, .14, .78), { blur: 4, alpha: .14, edge: .78 })
  assert.deepEqual(frostOptics("frosted", -2, 2, -1), { blur: 0, alpha: 1, edge: 0 })
  assert.deepEqual(grayBlend(1, .5), { alpha: .5, tint: 1 })
})

test("gray tint fades without a mid-transition opacity spike", () => {
  for (const restAlpha of [0, .105, .14, .5, 1]) {
    for (let i = 0; i <= 100; i++) {
      const gray = i / 100
      const { alpha, tint } = grayBlend(gray, restAlpha)
      assert.ok(Math.abs(alpha * tint - gray * restAlpha) < 1e-9)
      assert.ok(Math.abs(alpha * (1 - tint) - (1 - gray)) < 1e-9)
    }
  }
})

test("edge distance, continuous neck and clamp", () => {
  assert.equal(tension(8,36),null)
  assert.equal(tension(11,80),null)
  assert.equal(tension(0,0),null)
  let neck = 0
  for (let gap = 4.67; gap >= 0; gap -= .05) {
    const bridge = tension(gap,36)
    assert.ok(bridge.neck >= neck && bridge.shoulder > bridge.neck)
    neck = bridge.neck
  }
  assert.deepEqual(tension(-1,36),tension(0,36))
})

test("video distances scale with height and shoulders are tangent", () => {
  for (const side of [24,36,132]) {
    assert.equal(tension(.13*side,side),null)
    assert.ok(tension(.12*side,side).neck*2 < side*.12)
    assert.ok(tension(.08*side,side).neck*2 > side*.30)
    const bridge = glassBridge(.09*side, side, side*1.24, .08*side)
    assert.ok(bridge.width>0 && !bridge.path.includes("NaN"))
  }
})

test("fade at first contact and retire the seam on deep overlap", () => {
  const size = 40
  assert.ok(tension(.129*size,size).alpha < .04)
  assert.equal(tension(.10*size,size).alpha,1)
  assert.ok(tension(-.19*size,size).alpha < .04)
  assert.equal(tension(-.2*size,size),null)
  assert.equal(glassBridge(0,size,size,10),undefined)
  for (let delta = -7.99; delta < .13*size; delta += .1) {
    const shape = glassBridge(delta,size,1.24*size,0)
    assert.ok(shape.width > 0 && shape.height > 0 && shape.alpha <= 1 && shape.alpha >= 0)
    assert.ok(shape.cutA.depth > 0 && shape.cutB.depth > 0 && shape.half > 0)
    assert.ok(shape.path.endsWith("Z") && !shape.outline.endsWith("Z"))
  }
})

test("glass cuts preserve the shadow outside the shoulder on both axes", () => {
  const shape = glassBridge(0,32,38,0)
  assert.ok(shape.throat < shape.bend && shape.bend < shape.half)
  for (const start of [true,false]) {
    const edge = start ? shape.cutA : shape.cutB
    assert.ok(edge.start < edge.depth && edge.start < edge.control)
    const horizontal = contourCut(80,32,false,start,shape)
    const vertical = contourCut(32,80,true,start,shape)
    const coords = path => path.match(/-?[0-9.]+/g).map(Number)
    const h = coords(horizontal), v = coords(vertical)
    assert.equal(horizontal.match(/C/g).length,2)
    assert.ok(start ? h[2] < 80 : h[2] > 0)
    for (let i=0; i<h.length; i+=2) {
      assert.equal(h[i],v[i+1])
      assert.equal(h[i+1],v[i])
    }
  }
  const flat = glassBridge(2,32,32,0,24,24)
  assert.ok(flat.cutA.start > flat.cutA.depth)
  assert.ok(flat.cutA.end > flat.cutA.start)
})

test("retain legible colors; correct low contrast on neutral and semantic backgrounds", () => {
  assert.deepEqual(legible([10,30,40],[255,255,255]),[10,30,40])
  for (const bg of [[0,0,0],[255,255,255],[118,118,118],[120,120,120],[226,43,57],[48,157,144]]) {
    for (const ink of [[250,250,250],[30,30,30],bg]) {
      const y = luminance(bg), z = luminance(legible(ink,bg))
      assert.ok((Math.max(y,z)+.05)/(Math.min(y,z)+.05) >= 4.5)
    }
  }
})

test("tap peaks, cancellation and disposal release the frame", t => {
  let job, now = 0
  t.mock.method(performance,"now",()=>now)
  globalThis.requestAnimationFrame = fn => { job=fn; return 1 }
  globalThis.cancelAnimationFrame = () => { job=undefined }
  t.after(()=>{ delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame })
  const progress = []
  const motion = createGlassPressMotion(p=>progress.push(p))
  function step() {
    const fn=job
    job=undefined
    fn(now+=20)
  }
  motion.press()
  motion.release()
  for (let i=0; job && i<30; i++) step()
  assert.equal(Math.max(...progress),1)
  assert.equal(progress.at(-1),0)
  motion.press()
  step()
  motion.cancel()
  step()
  assert.equal(progress.at(-1),0)
  motion.press()
  motion.dispose()
  assert.equal(job,undefined)
})

test("jade and gray each transition directly to transparent glass", () => {
  for (const rest of ["jade", "gray"]) {
    const channel = "--glass-" + rest
    const other = rest === "jade" ? "--glass-gray" : "--glass-jade"
    assert.equal(glassMaterial(rest, false)[channel], 1)
    assert.equal(glassMaterial(rest, true)[channel], 0)
    for (const progress of [-1, 0, .25, 1, 2]) {
      const style = glassMaterial(rest, false, progress)
      assert.equal(style[channel], 1 - Math.min(1, Math.max(0, progress)))
      assert.equal(style[other], 0)
      assert.equal(style.transition, undefined)
    }
  }
  assert.equal(glassMaterial("jade", false, 0, "currentColor")["--glass-jade-color"], "currentColor")
})
