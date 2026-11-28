// full 2:18 playback check: scene changes, subtitles, HUD, end card
import { writeFileSync } from 'node:fs';
const port = process.argv[2] || 9344;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173'));
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map(); const logs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (m.method === 'Runtime.exceptionThrown') logs.push('EX: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 500));
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const m = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description); return m.result.result.value; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?play=' + Date.now() });
for (let i = 0; i < 90; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(400); }
await sleep(800);
// HUD timing key
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyH', key: 'h', windowsVirtualKeyCode: 72 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyH', key: 'h', windowsVirtualKeyCode: 72 });
await ev(`document.getElementById('playFilm').click()`);
await ev(`window.__film.pause()`); // land exactly on t=0, then run
await ev(`document.getElementById('filmPlay').click()`);
const rows = [];
for (let i = 0; i < 150; i += 10) {
  await sleep(10000);
  const s = await ev(`({ t: +window.__film.time.toFixed(1), scene: document.getElementById('filmScene').textContent, sub: document.getElementById('filmSub').textContent, cls: document.body.className, end: document.getElementById('film').classList.contains('end'), fps: document.getElementById('i').textContent })`);
  rows.push(s);
  console.log(s.t, '|', s.scene, '|', s.sub.slice(0, 48), '|', s.fps);
  if (s.end) break;
}
writeFileSync('tools/shots/playtest.json', JSON.stringify(rows, null, 2));
console.log('errors:', logs.filter((l) => !l.includes('AudioContext')).slice(0, 10));
console.log('done');
ws.close();
