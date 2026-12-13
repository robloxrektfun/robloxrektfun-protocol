// Builds both gate branches from the current register, then mutates each output
// and demands that the matching gate notices. Anchors are read at runtime.
const fs = require('fs');
const path = require('path');
const { build, readRegister, root } = require('./build');
const { GATES, context, run } = require('./gates');

// Harness-only address (wrapped SOL mint). It never reaches dist/.
const PROBE = 'So11111111111111111111111111111111111111112';
function variant(stated) {
  const r = readRegister();
  r.ca = stated ? { state: 'stated', value: r.ca.state === 'stated' ? r.ca.value : PROBE } : { state: 'absent', value: null };
  r.x = stated ? { state: 'stated', url: r.x.url || 'https://x.com/probe_handle' } : { state: 'absent', url: null };
  r.github = stated ? { state: 'stated', url: r.github.url || 'https://github.com/probe-handle' } : { state: 'absent', url: null };
  return r;
}
let bad = 0, caught = 0, total = 0;
for (const stated of [false, true]) {
  const label = stated ? 'stated' : 'absent';
  const register = variant(stated);
  const dir = build(register, path.join(root, '.work', 'branch-' + label));
  const failed = run(dir, register).filter((r) => r.reason);
  bad += failed.length;
  console.log(`branch ${label}: ${GATES.length - failed.length}/${GATES.length} gates`, failed.map((f) => `${f.name}: ${f.reason}`).join('; '));

  const c = context(dir, register);
  const caTag = c.html.match(/<(button|div) id="ca"[\s\S]*?<\/\1>/)[0];
  const xTag = c.html.match(/<(a|span) class="social[^"]*" data-social="x"/)[0];
  const css = c.file('styles.css'), market = c.file('market.js');
  const mutations = [
    ['logo referenced by relative path', 'index.html', c.html.replace('assets/robloxrekt-logo.png', '/assets/robloxrekt-logo.png')],
    ['local references resolve', 'index.html', c.html.replace('href="favicon.svg"', 'href="gone.svg"')],
    ['colour literals live in tokens only', 'styles.css', css + 'a{color:#abcdef}'],
    ['every token has provenance', 'tokens.css', c.file('tokens.css') + ':root{\n  --c-x: #abcdef;\n}'],
    ['no ch units', 'styles.css', css + 'p{max-width:40ch}'],
    ['no dates or clocks', 'app.js', c.file('app.js') + 'new Date();'],
    ['only registry addresses appear', 'app.js', c.file('app.js') + `"${[...PROBE.replace(/1/g, '7')].reverse().join('')}"`],
    ['only registry addresses appear', 'app.js', c.file('app.js') + '"0x' + 'aB3d'.repeat(10) + '"'],
    ['CA slot matches its record', 'index.html', c.html.replace(caTag, stated ? caTag.replace(register.ca.value + '</span>', register.ca.value.slice(0, 8) + '…</span>') : caTag.replace(' aria-disabled="true"', ''))],
    ['social links follow their records', 'index.html', c.html.replace(xTag, stated ? xTag.replace('<a ', '<a href="https://example.invalid" ') : xTag.replace('<span ', '<span href="#" '))],
    ['social marks are icon only', 'index.html', c.html.replace(/(<nav class="socials"[^>]*>)/, '$1Follow')],
    ['reduced motion kills animation', 'styles.css', css.replace(/animation: none !important;/, '')],
    ['every keyframe is applied', 'styles.css', css + '@keyframes orphan { to { opacity: 0; } }'],
    ['own row keeps accent and pulse', 'styles.css', css.replace('var(--color-accent); animation', 'transparent; animation')],
    ['market feed ignores CA', 'market.js', market.replace('if (!top.length)', 'if (!ownCa) return;\n    if (!top.length)')],
    ['pump.fun runs beside DexScreener', 'market.js', market.replace('Promise.allSettled([dex, pump])', 'dex')],
    ['copy shares nothing with reference', 'index.html', c.html.replace('</main>', `<p>${Buffer.from('UGxheSBvbiBSb2Jsb3g=', 'base64')}</p></main>`)],
  ];
  for (const [gate, file, mutated] of mutations) {
    total++;
    const check = GATES.find(([n]) => n === gate)[1];
    const changed = mutated !== c.file(file);
    const reason = changed ? check(context(dir, register, { [file]: mutated })) : '';
    if (changed && reason) caught++;
    else console.log(`  NOT CAUGHT (${label}): ${gate}${changed ? '' : ' (anchor did not apply)'}`);
  }
}
console.log(`mutations caught: ${caught}/${total}`);
process.exit(bad || caught !== total ? 1 : 0);
