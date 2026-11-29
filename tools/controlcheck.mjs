// view / pause / mobile layout checks for Play the story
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
const key = (type, code, key, vk) => send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk });
const shot = async (n) => writeFileSync(`${dir}/${n}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?ctrl=' + Date.now() });
for (let i = 0; i < 120; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(500); }
await sleep(500); await send('Page.bringToFront');
await ev(`document.getElementById('playStory').click()`); await sleep(900);
console.log('view0', await ev(`({view:__adv.view, cast:__cast.counts, btn:document.getElementById('qView').textContent})`));
await key('keyDown', 'KeyV', 'v', 86); await key('keyUp', 'KeyV', 'v', 86); await sleep(700);
console.log('view1', await ev(`({view:__adv.view, cast:__cast.counts, btn:document.getElementById('qView').textContent})`));
await shot('c1-first');
await key('keyDown', 'Escape', 'Escape', 27); await key('keyUp', 'Escape', 'Escape', 27); await sleep(500);
console.log('paused', await ev(`({paused:__adv.paused, cls:document.body.className, pause:getComputedStyle(document.getElementById('qPausePanel')).display})`));
await shot('c2-paused');
await key('keyDown', 'Escape', 'Escape', 27); await key('keyUp', 'Escape', 'Escape', 27); await sleep(500);
console.log('resumed', await ev(`({paused:__adv.paused, cls:document.body.className})`));
// mobile layout: force the class the game sets on a coarse pointer
await ev(`document.body.classList.add('touch')`); await sleep(300);
console.log('touch', await ev(`({stick:getComputedStyle(document.getElementById('qStick')).display, pad:getComputedStyle(document.getElementById('qPad')).display, act:getComputedStyle(document.getElementById('qAct2')).display})`));
await shot('c3-touch');
console.log('errors', logs);
ws.close();
