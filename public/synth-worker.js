import { guns } from './arsenal.js'
import { synth } from './audio.js'
for (const name of [
  'click',
  'step',
  'hit',
  'hurt',
  'land',
  'wood',
  'metal',
  'glass',
  'stone',
  'load',
  'bolt',
  'pump',
  'head',
  'kill',
  ...guns.map((w, i) => 'shot' + i),
]) {
  const pcm = synth(name)
  self.postMessage({ name, pcm }, [pcm.buffer])
}
self.close()
