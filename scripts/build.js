// Renders src/ + brand/ into dist/. `build(register, outDir)` is also used by the proofs.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { read } = require('./png');
const root = path.join(__dirname, '..');
const src = (f) => path.join(root, 'src', f);
const LOGO_SRC = path.join(root, 'brand', 'LOGO ROBLOXREKT PNG...png');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}
function encode(w, h, px) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const s = w * 4, raw = Buffer.alloc((s + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (s + 1)] = 1; // Sub filter
    for (let x = 0; x < s; x++) raw[y * (s + 1) + 1 + x] = (px[y * s + x] - (x >= 4 ? px[y * s + x - 4] : 0)) & 255;
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// Area resample in premultiplied alpha, so black transparent pixels never fringe the edge.
function resize(img, box, outW) {
  const outH = Math.round((outW * box.h) / box.w), px = Buffer.alloc(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const y0 = box.y + (y * box.h) / outH, y1 = box.y + ((y + 1) * box.h) / outH;
    for (let x = 0; x < outW; x++) {
      const x0 = box.x + (x * box.w) / outW, x1 = box.x + ((x + 1) * box.w) / outW;
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      for (let sy = Math.floor(y0); sy < y1; sy++) for (let sx = Math.floor(x0); sx < x1; sx++) {
        const cover = (Math.min(x1, sx + 1) - Math.max(x0, sx)) * (Math.min(y1, sy + 1) - Math.max(y0, sy));
        const i = (sy * img.w + sx) * 4, al = img.px[i + 3] * cover;
        r += img.px[i] * al; g += img.px[i + 1] * al; b += img.px[i + 2] * al; a += al; area += cover;
      }
      const o = (y * outW + x) * 4;
      const alpha = Math.round(a / area);
      if (alpha) { px[o] = Math.round(r / a); px[o + 1] = Math.round(g / a); px[o + 2] = Math.round(b / a); }
      px[o + 3] = alpha;
    }
  }
  return { w: outW, h: outH, data: encode(outW, outH, px) };
}
let logoCache;
function logos() {
  if (logoCache) return logoCache;
  const img = read(LOGO_SRC);
  return (logoCache = {
    hero: resize(img, { x: 220, y: 420, w: 1556, h: 1580 }, 900),
    mark: resize(img, { x: 440, y: 420, w: 1180, h: 1180 }, 192),
  });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const stated = (rec, key = 'value') => (rec && rec.state === 'stated' && rec[key] ? rec[key] : null);
const ICONS = {
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  github: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
};
const LABELS = { x: 'X', github: 'GitHub' };
function social(register) {
  return ['x', 'github'].map((key) => {
    const url = stated(register[key], 'url');
    if (!url) return `<span class="social inert" data-social="${key}" role="img" aria-label="${LABELS[key]} link unavailable">${ICONS[key]}</span>`;
    const handle = new URL(url).pathname.replace(/^\/+|\/+$/g, '');
    return `<a class="social" data-social="${key}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${LABELS[key]}: ${esc(handle)}">${ICONS[key]}</a>`;
  }).join('');
}
function caSlot(register) {
  const ca = stated(register.ca);
  return ca
    ? `<button id="ca" class="ca" type="button" data-state="stated" data-ca="${esc(ca)}"><span class="ca-tag">CA</span><span class="ca-value">${esc(ca)}</span><span class="ca-note" aria-live="polite">Copy</span></button>`
    : `<div id="ca" class="ca" data-state="${esc(register.ca.state)}" aria-disabled="true"><span class="ca-tag">CA</span><span class="ca-value">Address unpublished</span></div>`;
}
function favicon(tokensCss) {
  const hex = Object.fromEntries([...tokensCss.matchAll(/--(c-\w+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const grid = JSON.parse(fs.readFileSync(src('favicon.grid.json'), 'utf8'));
  let rects = '';
  grid.rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      let n = 1;
      while (x + n < row.length && row[x + n] === row[x]) n++;
      if (row[x]) rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${hex[row[x]]}"/>`;
      x += n;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges">${rects}</svg>\n`;
}

function build(register, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });
  const { hero, mark } = logos();
  // The logo is written into dist/ explicitly, under these two names.
  fs.writeFileSync(path.join(outDir, 'assets/robloxrekt-logo.png'), hero.data);
  fs.writeFileSync(path.join(outDir, 'assets/robloxrekt-mark.png'), mark.data);
  for (const f of ['tokens.css', 'styles.css', 'app.js', 'market.js']) fs.copyFileSync(src(f), path.join(outDir, f));
  fs.writeFileSync(path.join(outDir, 'favicon.svg'), favicon(fs.readFileSync(src('tokens.css'), 'utf8')));
  fs.writeFileSync(path.join(outDir, 'register.js'), `window.RR_REGISTER = ${JSON.stringify(register, null, 2)};\n`);
  const slots = {
    NAME: esc(register.name.value), CA: caSlot(register), SOCIAL: social(register),
    LOGO_W: hero.w, LOGO_H: hero.h,
  };
  const html = fs.readFileSync(src('index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in slots)) throw new Error('unknown slot ' + k);
    return slots[k];
  });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  return outDir;
}
const readRegister = () => JSON.parse(fs.readFileSync(src('register.json'), 'utf8'));
module.exports = { build, readRegister, logos, root };
if (require.main === module) {
  build(readRegister(), path.join(root, 'dist'));
  console.log('built dist/ (ca: ' + readRegister().ca.state + ')');
}
