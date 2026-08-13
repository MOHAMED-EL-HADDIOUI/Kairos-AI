// Responsive smoke: boots the renderer at phone/tablet/desktop widths and
// reports the sidebar's computed layout (bottom-nav vs rail).
// Run: node scripts/responsive-shots.mjs
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const ROOT = path.resolve('src/renderer');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  try {
    const raw = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    const clean = decodeURIComponent(raw).replace(/^[/\\]+/, '');
    const f = path.resolve(ROOT, clean);
    const withinRoot = f === ROOT || f.startsWith(ROOT + path.sep);
    if (!withinRoot || !fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  } catch { res.writeHead(500); res.end('e'); }
});
srv.listen(4174);

(async () => {
  const b = await chromium.launch();
  const cases = [['desktop', 1440, 900], ['tablet', 768, 1024], ['phone', 390, 844], ['narrow', 480, 800]];
  for (const [name, w, h] of cases) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto('http://localhost:4174/', { waitUntil: 'load' });
    await p.waitForTimeout(600);
    const r = await p.evaluate(() => {
      const s = document.querySelector('.sidebar');
      const bb = s.getBoundingClientRect();
      const cs = getComputedStyle(s);
      const it = document.querySelector('.sidebar-nav-item');
      const ic = getComputedStyle(it);
      const dv = document.querySelector('.nav-divider');
      return {
        top: Math.round(bb.top), bottom: Math.round(bb.bottom), width: Math.round(bb.width),
        position: cs.position, flexDir: cs.flexDirection,
        item: [Math.round(parseFloat(ic.width)), Math.round(parseFloat(ic.height))],
        divider: dv ? getComputedStyle(dv).display : 'none',
        tooltipHidden: getComputedStyle(document.querySelector('.sidebar-tooltip')).display === 'none',
      };
    });
    console.log(name, JSON.stringify(r));
    await p.close();
  }
  await b.close();
  srv.close();
})();