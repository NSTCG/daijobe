// cast diagnostics: counts, GPU validation messages, a frame at a known scene
import { writeFileSync } from 'node:fs';
const port = process.argv[2] || 9444;
const scene = +(process.argv[3] || 35.5);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173'));
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map(); const logs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.result.value;
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?cast=' + Date.now() });
for (let i = 0; i < 80; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(400); }
await sleep(700);
await ev(`document.getElementById('playFilm').click()`);
await ev(`window.__film.pause(); window.__film.seek(${scene})`);
await sleep(1600);
console.log('cast:', await ev(`window.__cast && window.__cast.counts`));
console.log('drawN:', await ev('window.__drawN'), 'info:', await ev('JSON.stringify(window.__drawInfo)'));
console.log('cast data:', JSON.stringify(await ev(`window.__cast && window.__cast.data`)));
console.log('actor debug:', await ev(`window.__actorDebug && window.__actorDebug.ap`));
console.log('wgsl:', JSON.stringify(await ev(`window.__actorDebug && window.__actorDebug.info.then((ci) => ci.messages.map((m) => m.type + ':' + m.lineNum + ' ' + m.message))`)));
console.log('cam:', await ev(`window.__film.cam`));
writeFileSync('tools/shots-cast/probe.png', Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
const gpu = logs.filter((l) => /GPU|buffer|pipeline|invalid|error|shader|WGSL|ACTOR/i.test(l));
console.log('gpu/errors:', gpu.slice(0, 8));
ws.close();
