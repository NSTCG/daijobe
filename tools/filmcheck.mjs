// Screenshot checks for the story mode, over the Chrome DevTools Protocol.
// Usage: node tools/filmcheck.mjs [port] [outDir]
// Requires a Chrome already running with --remote-debugging-port and the page open.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const port = process.argv[2] || 9333;
const outDir = path.resolve(process.argv[3] || 'tools/shots');
const only = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173')) || list.find((t) => t.type === 'page');
if (!target) throw new Error('no page target; is Chrome running with the app open?');

const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const logs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Log.entryAdded') logs.push(m.params.entry.level + ': ' + m.params.entry.text);
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, (m) => (m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m)));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression, awaitPromise = true) => {
  const m = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  const r = m.result;
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?check=' + Date.now() });
await sleep(1200);

// wait for the world to finish building
let state = null;
for (let i = 0; i < 120; i++) {
  state = await evaluate(`({ cls: document.body.className, s: document.getElementById('s').textContent, film: !!window.__film, gpu: !!navigator.gpu })`);
  if (state.cls.includes('m') || state.cls.includes('e')) break;
  if (i % 10 === 0) console.log('waiting', i, state);
  await sleep(500);
}
console.log('state:', state);
await send('Page.bringToFront');
if (state.cls.includes('e')) throw new Error('page failed to start: ' + state.s);
logs.length = 0;

// the menu over the live scene, before the film starts
writeFileSync(path.join(outDir, 'menu.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));

const info = await evaluate(`({ dpr: devicePixelRatio, w: innerWidth, h: innerHeight, title: document.title })`);
console.log('viewport:', info);

// start the film, then freeze the clock so each screenshot is deterministic
await evaluate(`document.getElementById('playFilm').click()`);
await sleep(900);
await evaluate(`window.__film.pause()`);
const started = await evaluate(`({ on: window.__film?.on, time: window.__film?.time, cls: document.body.className })`);
console.log('film:', started);

const scenes = [
  [1, 'The Sheltered Lagoon', 0], [2, 'The Coral Reef & Friends', 16], [3, 'Kelp Forest & Meeting Chuchudu', 32],
  [4, 'The Dark Trench Ambush', 47], [5, 'Empty Abyss & Bioluminescent Axolotl', 62], [6, 'The Water-Mirror of Truth', 77],
  [7, 'Nine Quiet Tides (Acceptance)', 94], [8, 'The Golden Dream (Daijoubu yo)', 107], [9, 'The Orca Reckoning & Open Sea', 123],
];
for (const [n, name, start] of scenes) {
  if (only && !only.includes(n)) continue;
  // shot A and shot B of each scene
  for (const [tag, offset, wait] of [['a', 3.5, 5200], ['b', 10.5, 1200]]) {
    await evaluate(`window.__film.seek(${start + offset})`);
    await sleep(wait);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(outDir, `scene${n}-${tag}.png`);
    writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    const t = await evaluate(`window.__film.time`);
    console.log(`scene${n}-${tag} t=${t.toFixed(1)} -> ${file}`);
  }
}

// end card
await evaluate(`window.__film.seek(138)`);
await sleep(2200);
writeFileSync(path.join(outDir, 'end.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));

console.log('console/log entries:', logs.length ? logs.slice(0, 40) : 'none');
const perf = await evaluate(`({ fps: document.getElementById('i').textContent, res: document.querySelector('canvas').width + 'x' + document.querySelector('canvas').height })`);
console.log('perf:', perf);
ws.close();
