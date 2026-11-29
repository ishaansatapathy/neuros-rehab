import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scoreFace } from '../src/lib/face.ts'

test('a full, even smile scores 100 with full symmetry', () => {
  const r = scoreFace('smile', { mouthSmileLeft: 0.7, mouthSmileRight: 0.7 })
  assert.equal(r.score, 100)
  assert.equal(r.symmetry, 1)
})

test('a one-sided smile is held back and the weak side is named', () => {
  const r = scoreFace('smile', { mouthSmileLeft: 0.6, mouthSmileRight: 0.15 })
  assert.equal(r.weakSide, 'right')
  assert.ok(r.symmetry! < 0.3)
  assert.ok(r.score < 50, `score ${r.score}`)
})

test('no movement scores zero', () => {
  assert.equal(scoreFace('smile', {}).score, 0)
  assert.equal(scoreFace('open', { jawOpen: 0 }).score, 0)
})

test('open wide and kiss scale with their blendshape', () => {
  assert.equal(scoreFace('open', { jawOpen: 0.25 }).score, 50)
  assert.equal(scoreFace('pucker', { mouthPucker: 0.6 }).score, 100)
})
