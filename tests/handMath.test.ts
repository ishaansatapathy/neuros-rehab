import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fingerCurls, jointAngle, pinchGap, type Point } from '../src/lib/handMath.ts'

/** A flat, open hand: each finger a straight line pointing up from the wrist. */
function openHand(): Point[] {
  const pts: Point[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
  const bases = [[-0.04, 0.03], [-0.02, 0.09], [0, 0.095], [0.02, 0.09], [0.04, 0.085]]
  for (let f = 0; f < 5; f++) {
    for (let j = 1; j <= 4; j++) pts[f * 4 + j] = { x: bases[f][0], y: -(bases[f][1] + (j - 1) * 0.025), z: 0 }
  }
  return pts
}

test('joint angle: straight is 180°, right angle is 90°', () => {
  assert.equal(Math.round(jointAngle({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 })), 180)
  assert.equal(Math.round(jointAngle({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 })), 90)
})

test('an open hand has almost no curl', () => {
  for (const c of fingerCurls(openHand())) assert.ok(c < 0.2, `curl ${c}`)
})

test('bending the middle joints 90° gives about half curl', () => {
  const hand = openHand()
  for (let f = 1; f < 5; f++) {
    const pip = hand[f * 4 + 2]
    hand[f * 4 + 3] = { x: pip.x, y: pip.y, z: -0.025 }
    hand[f * 4 + 4] = { x: pip.x, y: pip.y, z: -0.05 }
  }
  const curls = fingerCurls(hand)
  for (let f = 1; f < 5; f++) assert.ok(curls[f] > 0.35 && curls[f] < 0.65, `finger ${f}: ${curls[f]}`)
})

test('curl does not depend on hand size or position', () => {
  const hand = openHand()
  const moved = hand.map(p => ({ x: p.x * 2 + 5, y: p.y * 2 - 3, z: p.z * 2 }))
  assert.deepEqual(fingerCurls(moved).map(v => v.toFixed(3)), fingerCurls(hand).map(v => v.toFixed(3)))
  assert.equal(pinchGap(moved).toFixed(3), pinchGap(hand).toFixed(3))
})
