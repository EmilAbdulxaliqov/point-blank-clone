import test from 'node:test'
import assert from 'node:assert/strict'
import { synth, spatial } from '../public/audio.js'
import { guns } from '../public/arsenal.js'
import { createHash } from 'node:crypto'

test('each weapon, impact and control cue has distinct finite audio with headroom', () => {
  const sounds = [
    ...guns.map((_, i) => 'shot' + i),
    'hit',
    'head',
    'kill',
    'hurt',
    'click',
    'load',
    'step',
    'land',
    'bolt',
    'pump',
    'wood',
    'stone',
    'metal',
    'glass',
  ]
  const hashes = new Set()
  for (const name of sounds) {
    const pcm = synth(name)
    let peak = 0,
      energy = 0
    for (const a of pcm) {
      peak = Math.max(peak, Math.abs(a))
      energy += a * a
    }
    assert(peak > 0.5 && peak < 0.9 && energy > 1, name)
    assert(Math.abs(pcm.at(-1)) < 0.0001, name)
    hashes.add(createHash('sha256').update(pcm).digest('hex'))
  }
  assert.equal(hashes.size, sounds.length)
})
test('stereo follows listener rotation, nearby shots sound louder', () => {
  const p = { x: 0, z: 0 }
  assert(spatial(p, 0, 4, 0).pan > 0)
  assert(spatial(p, Math.PI, 4, 0).pan < 0)
  assert(spatial(p, 0, 1, 0).level > spatial(p, 0, 10, 0).level)
  assert.equal(spatial(p, 0, 0, 0).pan, 0)
})
