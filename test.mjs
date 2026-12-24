// Plays the whole game without a screen: node test.mjs
import fs from 'node:fs'
import assert from 'node:assert'
const js = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1]
// Fake canvas: accepts any drawing call, but complains about NaN.
const ctx = new Proxy({}, { set: () => true, get: (_, k) => (...a) => { for (const v of a) if (typeof v == 'number') assert(Number.isFinite(v), `${String(k)} got ${a}`); return { addColorStop() {} } } })
// Fake speaker: notes must have sensible pitches and volumes.
const param = () => ({ value: 0, setValueAtTime: ok, exponentialRampToValueAtTime: ok }), ok = (v, t) => assert(v > 0 && v < 20000 && Number.isFinite(t), `bad note ${v} at ${t}`)
const node = () => ({ gain: param(), frequency: param(), Q: {}, connect() {}, start() {}, stop() {} })
class FakeAudio { state = 'running'; currentTime = 0; sampleRate = 10; createGain = node; createOscillator = node; createBufferSource = node; createBiquadFilter = node; createDynamicsCompressor = node; createBuffer = () => ({ getChannelData: () => [] }) }
function fresh() {
  const w = { AudioContext: FakeAudio }, doc = { getElementById: () => ({ getContext: () => ctx }), addEventListener() {} }
  new Function('window', 'document', 'addEventListener', js)(w, doc, () => {})
  w.game.audio(); return w.game
}
const seed = n => { Math.random = () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const teams = new Set(), powers = new Set()
function play(n, every) {
  seed(n); const g = fresh(); let next = 0, i = 0
  for (let t = 0; t < 3600; t += 1 / 60) {
    if (t >= next) { g.press(); next = t + every }
    g.step(1 / 60); if (i++ % 45 == 0) g.render()
    const s = g.s
    if (s.mode == 'pick') { assert.equal(s.offer.length, 3); assert.equal(new Set(s.offer.map(h => h.pow)).size, 3); assert(!s.offer.some(h => s.team.includes(h.name))) }
    if (s.hero) powers.add(s.hero.pow)
    if (s.mode == 'party') { assert.equal(new Set(s.team).size, 5); teams.add([...s.team].sort().join()) }
    if (s.runs) return t
  }
  assert.fail(`seed ${n}, every ${every}s: stuck at ${JSON.stringify(g.s)}`)
}
for (const [name, every] of [['mashing', 0.12], ['steady', 1], ['slow', 3.1]]) {
  const ts = Array.from({ length: 20 }, (_, n) => play(n, every)).sort((a, b) => a - b).map(t => (t / 60).toFixed(1))
  console.log(name, `20 runs all finish: ${ts[0]} to ${ts[24]} min, middle ${ts[12]}`)
}
console.log(teams.size, 'different teams,', powers.size, 'powers used'); assert.equal(powers.size, 10)
seed(1); const g = fresh(); g.press(); g.step(1 / 60); let faces = new Set()
for (let i = 0; i < 60 * 600; i++) { g.step(1 / 60); g.s.offer.forEach(h => faces.add(h.name)) }
assert.equal(g.s.mode, 'pick'); assert.equal(faces.size, g.HEROES.length); console.log('idle 10 min ok, every hero got offered')
// Walk away mid-level: baddies wander off, new ones come, nothing breaks.
g.press(); g.step(1 / 60); while (g.s.mode != 'fight') g.step(1 / 60); for (let i = 0; i < 60 * 600; i++) g.step(1 / 60)
assert.equal(g.s.stop, 0); play(3, 1); console.log('idle mid-level ok')
