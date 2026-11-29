// walk the whole Play-the-story quest state machine by teleporting the player
import { writeFileSync, mkdirSync } from 'node:fs';
const port = process.argv[2] || 9333;
const dir = process.argv[3] || 'tools/shots-quest';
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map(); const logs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EX ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); };
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const m = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); const r = m.result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const shot = async (name) => { writeFileSync(`${dir}/${name}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); };
const state = () => ev(`({step:__adv.step, act:__adv.act, sub:document.getElementById('qSub').textContent, obj:document.getElementById('qObj').textContent, count:document.getElementById('qCount').textContent, cls:document.body.className, stats:document.getElementById('qStats').textContent, npcs:__adv.npcs.filter(n=>n.on).map(n=>[n.k,Math.round(n.x),Math.round(n.y),Math.round(n.z)]), rings:__adv.rings.filter(r=>r.on).map(r=>[Math.round(r.x),Math.round(r.y),Math.round(r.z)]), orbs:__adv.orbs.filter(o=>o.on).map(o=>[Math.round(o.x),Math.round(o.y),Math.round(o.z)]), target:__adv.target})`);
const setP = (x, y, z) => ev(`(__adv.player.x=${x},__adv.player.y=${y},__adv.player.z=${z},__adv.player.vx=__adv.player.vy=__adv.player.vz=0,'ok')`);
const waitStep = async (want, ms = 12000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const s = await state(); if (s.step === want || s.act !== 0 && want.startsWith('act')) return s; await sleep(400); }
  return state();
};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?run=' + Date.now() });
for (let i = 0; i < 120; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(500); }
await sleep(500);
await send('Page.bringToFront');
await ev(`document.getElementById('playStory').click()`);
await sleep(900);
console.log('start', await state());
await shot('q0-start');

// 0. collect the three tides in the lagoon
let s = await state();
for (let i = 0; i < 8; i++) {
  s = await state();
  if (s.step !== 'explore') break;
  const r = s.rings[0]; if (!r) break;
  await setP(r[0], r[1], r[2]); await sleep(400);
}
console.log('after explore', await state());
await shot('q0b-explore');

// 1. walk to Chuchudu and interact
s = await state();
let chu = s.npcs.find((n) => n[0] === 1);
if (chu) { await setP(chu[1], chu[2] + .5, chu[3] + 4); await sleep(600); await ev(`__adv.interact()`); }
console.log('after interact', await state());
await sleep(500); await shot('q1-shark');

// 2. the three play rings
for (let i = 0; i < 8; i++) {
  s = await state();
  if (s.step !== 'play') break;
  const r = s.rings[0]; if (!r) break;
  await setP(r[0], r[1], r[2]); await sleep(350);
}
console.log('after play', await state());

// 3. follow Chuchudu until the ambush, staying close
for (let i = 0; i < 24; i++) {
  s = await state();
  if (s.step !== 'follow') break;
  const c2 = s.npcs.find((n) => n[0] === 1);
  if (c2) { await setP(c2[1], c2[2], c2[3] + 4); }
  await sleep(500);
}
console.log('ambush?', await state());
await shot('q2-ambush');
await sleep(9500);
console.log('after ambush', await state());
await shot('q3-wake');

// 4. the four abyss gates
for (let i = 0; i < 10; i++) {
  s = await state();
  if (s.step !== 'wake') break;
  const r = s.rings[0]; if (!r) break;
  await setP(r[0], r[1], r[2]); await sleep(400);
}
console.log('after gates', await state());
await sleep(500); await shot('q4-gates');

// 5. stay beside Chuchudu until Daijoubu yo
s = await state();
let c3 = s.npcs.find((n) => n[0] === 1);
if (c3) await setP(c3[1], c3[2], c3[3] + 2);
console.log('staying', await state());
await sleep(4500);
await shot('q5-daijoubu');
await sleep(6000);
console.log('after daijoubu', await state());
await shot('q6-reckoning');

// 6. find the orcas and talk
s = await state();
const orca = s.npcs.find((n) => n[0] === 2);
if (orca) { await setP(orca[1], orca[2], orca[3] + 8); await sleep(800); await ev(`__adv.interact()`); }
console.log('after orcas', await state());
await sleep(400); await shot('q7-orcas');

// 7. lead them to the nest
for (let i = 0; i < 8; i++) { s = await state(); if (s.step !== 'lead') break; const t = s.target; if (t && t.on) await setP(t.x, t.y, t.z + 4); await sleep(500); }
console.log('massacre?', await state());
await shot('q8-massacre');
await sleep(11000);
console.log('after massacre', await state());
await shot('q9-open');

// 8. collect the nine motes
for (let i = 0; i < 14; i++) {
  s = await state();
  if (s.cls.includes('qe')) break;
  const o = s.orbs[0]; if (!o) break;
  await setP(o[0], o[1], o[2]); await sleep(350);
}
console.log('end', await state());
await shot('q10-end');
console.log('errors', logs.slice(0, 12));
ws.close();
