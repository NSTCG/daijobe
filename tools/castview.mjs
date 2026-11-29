// where the story cast projects on screen, for staging checks
// usage: node tools/castview.mjs [port] [t1,t2,...]
const port = process.argv[2] || 9333;
const times = (process.argv[3] || '3.5,10.5,35.5,42.5,65.5,72.5,126.5,133.5').split(',').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('4173'));
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m))); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.result.value;
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?view=' + Date.now() });
for (let i = 0; i < 120; i++) { const c = await ev('document.body.className').catch(() => ''); if (c.includes('m') || c.includes('e')) break; await sleep(400); }
await sleep(600);
await ev(`document.getElementById('playFilm').click()`); await sleep(400); await ev(`window.__film.pause()`);
const W = 1600, H = 900, TANH = 0.6, ASP = W / H;
for (const t of times) {
  await ev(`window.__film.seek(${t})`);
  await sleep(350);
  const d = await ev(`({ cam: window.__film.cam, stage: Array.from(window.__film.stage), base: Array.from(window.__film.base), yaw: window.__film.stageYaw, counts: window.__cast.counts })`);
  const [cx, cy, cz, yaw, pit] = d.cam;
  const cp = Math.cos(pit), fy = Math.sin(pit), rx = Math.cos(yaw), rz = Math.sin(yaw), fx = cp * rz, fz = -cp * rx;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const proj = (x, y, z) => {
    const dx = x - cx, dy = y - cy, dz = z - cz, zc = dx * fx + dy * fy + dz * fz;
    const xc = dx * rx + dz * rz, yc = dx * ux + dy * uy + dz * uz;
    return { d: Math.hypot(dx, dy, dz).toFixed(1), x: ((xc / (zc * TANH * ASP) * .5 + .5) * W) | 0, y: ((.5 - yc / (zc * TANH) * .5) * H) | 0, zc: zc.toFixed(1) };
  };
  const st = proj(d.stage[0], d.stage[1], d.stage[2]);
  console.log(`t=${t} cam=(${cx.toFixed(1)},${cy.toFixed(1)},${cz.toFixed(1)}) yaw=${yaw.toFixed(2)} pit=${pit.toFixed(2)} counts=${d.counts} stage=${st.d}m screen=(${st.x},${st.y})`);
  for (let j = 0; j < d.base.length / 3; j++) {
    if (!d.base[j * 3] && !d.base[j * 3 + 1] && !d.base[j * 3 + 2]) continue;
    const p = proj(d.base[j * 3], d.base[j * 3 + 1], d.base[j * 3 + 2]);
    console.log(`  actor${j} ${p.d}m screen=(${p.x},${p.y}) zc=${p.zc}`);
  }
}
ws.close();
