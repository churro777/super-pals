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
const tally = {}, teams = new Set(), powers = new Set()
function play(n, every) {
  seed(n); const g = fresh(); let next = 0, i = 0
  for (let t = 0; t < 3600; t += 1 / 60) {
    if (t >= next) { g.press(); next = t + every }
    g.step(1 / 60); if (i++ % 45 == 0) g.render()
    const s = g.s
    if (s.mode == 'pick') { assert.equal(s.offer.length, 3); assert.equal(new Set(s.offer.map(h => h.pow)).size, 3); assert(!s.offer.some(h => s.team.includes(h.name))) }
    if (s.hero) powers.add(s.hero.pow)
    if (s.mode == 'party') { assert.equal(new Set(s.team).size, 5); teams.add([...s.team].sort().join()) }
    if (s.runs) { for (const k in g.shots) { const q = tally[k] ??= [0, 0]; q[0] += g.shots[k][0]; q[1] += g.shots[k][1] } return t }
  }
  assert.fail(`seed ${n}, every ${every}s: stuck at ${JSON.stringify(g.s)}`)
}
for (const [name, every] of [['mashing', 0.12], ['steady', 1], ['slow', 3.1]]) {
  const ts = Array.from({ length: 12 }, (_, n) => play(n, every)).sort((a, b) => a - b).map(t => (t / 60).toFixed(1))
  console.log(name, `12 runs all finish: ${ts[0]} to ${ts[11]} min, middle ${ts[6]}`)
}
console.log(teams.size, 'different teams,', powers.size, 'powers used'); assert.equal(powers.size, 10)
// The aim must never jump: it holds still while a power fires, then carries on from there.
for (let n = 0; n < 12; n++) {
  seed(n); const g = fresh(); let was = null, k = 0, held = 0
  while (g.s.lv < 1 && k < 60 * 300) {
    if (k++ % 50 == 0) g.press(); g.step(1 / 60); const s = g.s, on = s.mode == 'fight'
    if (on && was) { const d = Math.hypot(s.aim[0] - was.aim[0], s.aim[1] - was.aim[1]); assert(d < 14, `aim jumped ${d} for ${s.hero.name}`); if (s.firing && was.firing) { assert(d < 0.001, `aim drifted while firing: ${s.hero.name}`); held++ } }
    was = on ? s : null
  }
  assert(held > 50)
}
console.log('aim holds still while firing, never jumps')
// Final boss: watching for the opening must beat mashing.
function finale(n, watch) {
  seed(n); const g = fresh(); let k = 0; while (g.s.mode != 'finale') { if (k++ % 40 == 0) g.press(); g.step(1 / 60) }
  let t = 0; for (; g.s.mode == 'finale'; t += 1 / 60) { assert(t < 600); if (watch ? g.s.good : k++ % 7 == 0) g.press(); g.step(1 / 60); if (k % 30 == 0) g.render() } return t
}
const avg = w => Array.from({ length: 12 }, (_, n) => finale(n, w)).reduce((a, b) => a + b) / 12, good = avg(true), mash = avg(false)
console.log(`final boss: ${good.toFixed(0)}s when timed well, ${mash.toFixed(0)}s when mashing`); assert(mash > good * 1.3)
// Pressing without looking must miss a lot, or timing doesn't matter.
for (const k in tally) { const p = tally[k][1] / tally[k][0]; console.log(k.padEnd(7), 'blind presses that land:', Math.round(p * 100) + '%'); assert(p > 0.2 && p < 0.72, k) }
seed(1); const g = fresh(); for (let i = 0; i < 90; i++) g.step(1 / 60); assert.equal(g.s.mode, 'title'); g.press(); g.step(1 / 60); assert.equal(g.s.mode, 'intro'); let faces = new Set()
for (let i = 0; i < 60 * 600; i++) { g.step(1 / 60); g.s.offer.forEach(h => faces.add(h.name)) }
assert.equal(g.s.mode, 'pick'); assert.equal(faces.size, g.HEROES.length); console.log('idle 10 min ok, every hero got offered')
// Walk away mid-level: baddies wander off, new ones come, nothing breaks.
g.press(); g.step(1 / 60); while (g.s.mode != 'fight') g.step(1 / 60); for (let i = 0; i < 60 * 600; i++) g.step(1 / 60)
assert.equal(g.s.stop, 0); play(3, 1); console.log('idle mid-level ok')
