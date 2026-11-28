// drive the page to a film scene (or start the game) without taking CDP screenshots
const port = process.argv[2] || 9555;
const at = +(process.argv[3] || 35.5);
const mode = process.argv[4] || 'film';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const t = list.find((x) => x.type === 'page' && x.url.includes('4173'));
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0; const p = new Map(); const logs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map((a) => a.value ?? a.description).join(' ')); };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; p.set(i, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const m = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description); return m.result.result.value; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?show=' + Date.now() });
for (let i = 0; i < 90; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(400); }
await sleep(600);
if (mode === 'game') {
  await ev(`window.__game.start(2)`);
  await sleep(1200);
} else {
  await ev(`document.getElementById('playFilm').click()`);
  await sleep(500);
  await ev(`window.__film.pause(); window.__film.seek(${at})`);
  await sleep(1800);
}
console.log(await ev(`({cls:document.body.className, film:!!window.__film?.on, scene:window.__film?.sceneIndex, counts:window.__cast?.counts, t:window.__film?.time, game:!!document.querySelector('#game').checkVisibility?.()})`));
console.log('errors', logs.filter((l) => /error|GPU|Invalid/i.test(l)).slice(0, 5));
ws.close();
