// evaluate an expression in the open page, optionally screenshot: node tools/inspect.mjs "expr" [shot.png]
import { writeFileSync } from 'node:fs';
const port = process.argv[2] || 9333;
const expr = process.argv[3] || '1';
const shot = process.argv[4];
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
if (m.result.exceptionDetails) console.log('EX', m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text);
else console.log(JSON.stringify(m.result.result.value, null, 1));
if (shot) {
  await send('Page.enable');
  writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
  console.log('shot', shot);
}
ws.close();
