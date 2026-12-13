// Static gates over a built directory. Each returns '' on pass or a reason on failure.
const fs = require('fs');
const path = require('path');
const { read } = require('./png');
const { logos, readRegister, root } = require('./build');
const { hash, htmlText, words, bigrams, jsText } = require('./copy');

// Terms the brand cannot avoid sharing with any Solana game-meme page.
const ALLOWED_WORDS = ['roblox', 'solana', 'sound'];
const SHIPPED = ['index.html', 'styles.css', 'tokens.css', 'app.js', 'market.js', 'register.js'];

const GATES = [
  ['logo written to dist', (c) => {
    const f = path.join(c.dir, 'assets/robloxrekt-logo.png');
    if (!fs.existsSync(f)) return 'logo missing';
    return fs.readFileSync(f).equals(logos().hero.data) ? '' : 'logo differs from premultiplied brand render';
  }],
  ['logo referenced by relative path', (c) => (/<img src="assets\/robloxrekt-logo\.png"/.test(c.html) ? '' : 'no relative logo img')],
  ['logo alpha has no dark fringe', (c) => {
    const { px } = read(path.join(c.dir, 'assets/robloxrekt-logo.png'));
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 0 && (px[i] || px[i + 1] || px[i + 2])) return 'dirty transparent pixel';
    return px[3] === 0 ? '' : 'corner not transparent';
  }],
  ['local references resolve', (c) => {
    const missing = [...c.html.matchAll(/\s(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^https?:/.test(u) && (u.startsWith('/') || !fs.existsSync(path.join(c.dir, u))));
    return missing.length ? 'broken: ' + missing : '';
  }],
  ['favicon is a traced 32x32 SVG', (c) => {
    const s = c.file('favicon.svg');
    if (!/viewBox="0 0 32 32"/.test(s)) return 'viewBox';
    return (s.match(/<rect /g) || []).length > 50 ? '' : 'not a pixel trace';
  }],
  ['colour literals live in tokens only', (c) => {
    const bad = ['index.html', 'styles.css', 'app.js', 'market.js'].filter((f) => /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![-\w])|\brgba?\(|\bhsla?\(/i.test(c.file(f).replace(/&#\d+;|href="#[\w-]*"|['"`]#[a-z][\w-]*['"` .>]/gi, '')));
    return bad.length ? 'literal in ' + bad : '';
  }],
  ['every token has provenance', (c) => {
    const bad = c.file('tokens.css').split('\n').filter((l) => /#[0-9a-f]{6};/i.test(l) && !/\/\* (LOGO|COVER) /.test(l));
    return bad.length ? 'unsourced: ' + bad[0].trim() : '';
  }],
  ['no ch units', (c) => (/[\d.]ch\b/.test(c.file('styles.css') + c.html) ? 'ch unit found' : '')],
  ['no dates or clocks', (c) => {
    const text = [htmlText(c.html), ...jsText(c.file('app.js')), ...jsText(c.file('market.js'))].join(' | ');
    const m = (text + c.file('app.js') + c.file('market.js')).match(/\bas of\b|\bnew Date\b|Date\.now|toLocale(Date|Time)String|DateTimeFormat|\b(January|February|March|April|June|July|August|September|October|November|December)\b/);
    const year = text.match(/\b(19|20)\d\d\b/);
    return m ? 'found ' + m[0] : year ? 'found ' + year[0] : '';
  }],
  ['only registry addresses appear', (c) => {
    const known = new Set([c.register.ca.state === 'stated' && c.register.ca.value].filter(Boolean));
    for (const f of SHIPPED) {
      for (const [a] of c.file(f).matchAll(/\b0x[0-9a-fA-F]{40}\b|\b(?=[1-9A-HJ-NP-Za-km-z]*\d)(?=[1-9A-HJ-NP-Za-km-z]*[a-z])(?=[1-9A-HJ-NP-Za-km-z]*[A-Z])[1-9A-HJ-NP-Za-km-z]{32,44}\b/g)) {
        if (!known.has(a)) return `unregistered ${a} in ${f}`;
      }
    }
    return '';
  }],
  ['CA slot matches its record', (c) => {
    const slot = c.html.match(/<(button|div) id="ca"[^>]*>/)?.[0] || '';
    if (c.html.indexOf('id="ca"') > c.html.indexOf('<main')) return 'CA not at top';
    if (c.register.ca.state === 'stated') return slot.startsWith('<button') && c.html.includes(`<span class="ca-value">${c.register.ca.value}</span>`) ? '' : 'stated CA not shown in full';
    return slot.startsWith('<div') && slot.includes('aria-disabled="true"') && !slot.includes('data-ca') ? '' : 'unstated CA is not inert';
  }],
  ['social links follow their records', (c) => {
    for (const key of ['x', 'github']) {
      const tag = c.html.match(new RegExp(`<(a|span) class="social[^"]*" data-social="${key}"[^>]*>`))?.[0];
      if (!tag) return key + ' icon missing';
      const rec = c.register[key];
      if (rec.state === 'stated') { if (!tag.includes(`href="${rec.url}"`)) return key + ' href differs'; }
      else if (tag.includes('href=') || !tag.startsWith('<span')) return key + ' has href while unstated';
    }
    return '';
  }],
  ['social marks are icon only', (c) => {
    const block = c.html.match(/<nav class="socials"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
    return block.replace(/<svg[\s\S]*?<\/svg>|<[^>]+>/g, '').trim() === '' && (block.match(/<svg /g) || []).length === 2 ? '' : 'text label or missing svg';
  }],
  ['reduced motion kills animation', (c) => {
    const css = c.file('styles.css'), block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    return /animation: none !important/.test(block) && /\.row\.own \{ animation: none; \}/.test(block) && c.file('app.js').includes('prefers-reduced-motion') ? '' : 'fallback missing';
  }],
  ['every keyframe is applied', (c) => {
    const css = c.file('styles.css');
    const unused = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]).filter((n) => !new RegExp(`animation:[^;}]*\\b${n}\\b`).test(css));
    return unused.length ? 'unused: ' + unused : '';
  }],
  ['own row keeps accent and pulse', (c) => (/\.row\.own \{ border-left: 2px solid var\(--color-accent\); animation: ownPulse/.test(c.file('styles.css')) ? '' : 'own row style')],
  ['market feed ignores CA', (c) => {
    const m = c.file('market.js');
    const feed = m.slice(m.indexOf('async function loadTrending'), m.indexOf('// Own token:'));
    return feed.length > 100 && !/ownCa|register\.ca/.test(feed) && c.file('register.js').includes(c.register.market.boosts) ? '' : 'trending depends on CA';
  }],
  ['pump.fun runs beside DexScreener', (c) => (/getJson\(register\.ownPump\.url/.test(c.file('market.js')) && /Promise\.allSettled\(\[dex, pump\]\)/.test(c.file('market.js')) && !/await getJson\(register\.own/.test(c.file('market.js')) ? '' : 'not parallel')],
  ['copy shares nothing with reference', (c) => {
    const ref = JSON.parse(fs.readFileSync(path.join(root, 'tests/reference-hashes.json'), 'utf8'));
    const strings = [...jsText(c.file('app.js')), ...jsText(c.file('market.js'))];
    const docs = ['README.md', 'docs/whitepaper.md'].map((f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\]\([^)]*\)/g, ']').replace(/[#*>\[\]!`-]+/g, ' | '));
    const segments = words([htmlText(c.html), ...strings, ...docs].join(' | '));
    const two = [...new Set(bigrams(segments).filter((b) => ref.bigrams.includes(hash(b))))];
    const one = [...new Set(segments.flat().filter((w) => ref.words.includes(hash(w)) && !ALLOWED_WORDS.includes(w)))];
    return two.length || one.length ? `shared bigrams [${two.join(', ')}] words [${one.join(', ')}]` : '';
  }],
  ['repo hygiene', () => {
    const found = ['CLAUDE.md', '.claude'].filter((f) => fs.existsSync(path.join(root, f)));
    for (const f of ['README.md', 'docs/whitepaper.md', 'LICENSE', 'package.json', 'src/app.js', 'src/market.js', 'src/styles.css']) {
      if (/co-authored-by|generated (with|by)|\b(claude|anthropic|chatgpt|openai|copilot)\b/i.test(fs.readFileSync(path.join(root, f), 'utf8'))) found.push(f);
    }
    return found.length ? 'found ' + found : '';
  }],
  ['repo documents present', () => {
    const t = (f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '');
    return /## Overview[\s\S]*## Features[\s\S]*## Links/.test(t('README.md')) && /Vision/.test(t('docs/whitepaper.md')) && /MIT License[\s\S]*2026 ROBLOXREKT/.test(t('LICENSE')) ? '' : 'README / whitepaper / LICENSE';
  }],
];

function context(dir, register, overrides = {}) {
  const file = (f) => overrides[f] ?? fs.readFileSync(path.join(dir, f), 'utf8');
  return { dir, register, file, html: file('index.html') };
}
function run(dir, register) {
  const c = context(dir, register);
  return GATES.map(([name, check]) => {
    let reason;
    try { reason = check(c); } catch (e) { reason = e.message; }
    return { name, reason };
  });
}
module.exports = { GATES, context, run };
if (require.main === module) {
  const results = run(path.join(root, 'dist'), readRegister());
  for (const r of results) console.log(r.reason ? 'FAIL' : 'pass', r.name, r.reason);
  const failed = results.filter((r) => r.reason).length;
  console.log(`gates: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
