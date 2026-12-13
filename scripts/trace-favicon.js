// Traces the favicon from the logo's own pixel grid: the head crop is sampled into
// 32x32 cells (alpha-weighted), and each cell takes the nearest token colour.
const fs = require('fs');
const path = require('path');
const { read } = require('./png');
const root = path.join(__dirname, '..');
const img = read(path.join(root, 'brand', 'LOGO ROBLOXREKT PNG...png'));
const tokens = [...fs.readFileSync(path.join(root, 'src/tokens.css'), 'utf8').matchAll(/--(c-\w+):\s*#([0-9a-f]{6})/g)]
  .map(([, name, hex]) => ({ name, rgb: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) }));
const crop = { x: 450, y: 420, size: 1180 }; // hair tip to chin in source pixels
const N = 32;
const rows = [];
for (let gy = 0; gy < N; gy++) {
  const row = [];
  for (let gx = 0; gx < N; gx++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    const x0 = Math.floor(crop.x + (gx * crop.size) / N), x1 = Math.floor(crop.x + ((gx + 1) * crop.size) / N);
    const y0 = Math.floor(crop.y + (gy * crop.size) / N), y1 = Math.floor(crop.y + ((gy + 1) * crop.size) / N);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * img.w + x) * 4, al = img.px[i + 3];
      r += img.px[i] * al; g += img.px[i + 1] * al; b += img.px[i + 2] * al; a += al; n++;
    }
    if (a / n < 128) { row.push(null); continue; }
    const c = [r / a, g / a, b / a];
    row.push(tokens.reduce((best, t) => {
      const d = t.rgb.reduce((s, v, i) => s + (v - c[i]) ** 2, 0);
      return d < best.d ? { d, name: t.name } : best;
    }, { d: Infinity }).name);
  }
  rows.push(row);
}
fs.writeFileSync(path.join(root, 'src/favicon.grid.json'), JSON.stringify({ source: 'brand/LOGO ROBLOXREKT PNG...png', crop, size: N, rows }) + '\n');
console.log('traced', N + 'x' + N);
