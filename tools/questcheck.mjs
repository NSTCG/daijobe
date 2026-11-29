// Play-the-story smoke test over CDP: start the game, take a shot, report state.
// usage: node tools/questcheck.mjs [port] [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const port = process.argv[2] || 9333;
const outDir = path.resolve(process.argv[3] || 'tools/shots-quest');
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173')) || list.find((t) => t.type === 'page');
if (!target) throw new Error('no page target');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map(); const logs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') logs.push('EX: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Log.entryAdded') logs.push(m.params.entry.level + ': ' + m.params.entry.text);
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const m = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); const r = m.result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?quest=' + Date.now() });
for (let i = 0; i < 120; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(500); }
await sleep(700);
console.log('menu state', await ev(`({cls:document.body.className, story:!!document.getElementById('playStory'), adv:!!window.__adv})`));
await ev(`document.getElementById('playStory').click()`);
await sleep(1600);
const st = await ev(`window.__adv && ({on:__adv.on, act:__adv.act, step:__adv.step, p:__adv.player, cam:__adv.cam, cls:document.body.className, sub:document.getElementById('qSub').textContent, obj:document.getElementById('qObj').textContent, count:document.getElementById('qCount').textContent, cast:window.__cast&&window.__cast.counts})`);
console.log('after start', st);
writeFileSync(path.join(outDir, 'start.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
console.log('errors', logs.filter((l) => !/AudioContext|autoplay/i.test(l)).slice(0, 20));
ws.close();
