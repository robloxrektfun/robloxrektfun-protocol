// Browser checks over headless Edge/Chrome (DevTools protocol, no dependencies).
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { build, readRegister, root } = require('./build');
const { serve } = require('./serve');

const BROWSER = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SIZES = [[360, 780], [390, 844], [430, 932], [1366, 768], [1440, 900]];
const PROBE = 'So11111111111111111111111111111111111111112';
const work = path.join(root, '.work');
const shots = path.join(work, 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0, checks = 0;
const check = (name, ok, detail = '') => {
  checks++;
  if (!ok) failures++;
  console.log(ok ? '  pass' : '  FAIL', name, detail);
};

// Windows Edge can hand off to a second process that outlives the one spawned here.
// Only processes started with this run's own profile folder are stopped.
function sweep(profile) {
  if (process.platform !== 'win32') return;
  const script = 'for ($i = 0; $i -lt 10; $i++) { $p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -ne "powershell.exe" -and $_.CommandLine -and $_.CommandLine.Contains($env:PROFILE_DIR) }); if (-not $p.Count) { break }; $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Milliseconds 700 }';
  spawnSync('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, PROFILE_DIR: profile }, stdio: 'ignore' });
}

async function launch() {
  const profile = path.join(work, 'profile-' + process.pid);
  const child = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(200);
  await sleep(300);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.no(new Error(msg.error.message)) : p.ok(msg.result);
    } else listeners.forEach((f) => f(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { pending.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  // Browser.close lets Edge stop its own helper processes; killing the launcher first would orphan them.
  const exited = new Promise((ok) => child.once('exit', ok));
  return { send, listeners, close: async () => { await Promise.race([send('Browser.close').catch(() => {}), sleep(5000)]); await Promise.race([exited, sleep(10000)]); child.kill(); ws.close(); sweep(profile); } };
}

async function page(browser, url, { width, height, reduced = false, blocked = [] }) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => browser.send(m, p, sessionId);
  const errors = [], requests = [];
  browser.listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  if (blocked.length) await send('Network.setBlockedURLs', { urls: blocked });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await send('Page.navigate', { url });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (expression, ms = 30000) => {
    for (let t = 0; t < ms; t += 250) {
      if (await js(expression).catch(() => false)) return true;
      await sleep(250);
    }
    return false;
  };
  const shot = async (name) => {
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    fs.writeFileSync(path.join(shots, name + '.jpg'), Buffer.from(data, 'base64'));
  };
  await until("document.readyState === 'complete'");
  return { send, js, until, shot, errors, requests, close: () => browser.send('Target.closeTarget', { targetId }) };
}

const LIVE = "document.querySelectorAll('#rows .row .hit').length >= 5";
const AUDIT = `(() => {
  const shown = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && s.visibility !== 'hidden' && !e.closest('[hidden]'); };
  const small = [...document.querySelectorAll('a[href], button, [tabindex]')].filter(shown).map((e) => { const r = e.getBoundingClientRect(); return { e: (e.id || e.className || e.getAttribute('href') || e.tagName) + '', w: r.width, h: r.height }; }).filter((t) => t.w < 43.5 || t.h < 43.5);
  const icons = [...document.querySelectorAll('.social')].map((e) => e.getBoundingClientRect());
  const ca = document.querySelector('#ca'), c = ca.getBoundingClientRect(), v = ca.querySelector('.ca-value');
  const hit = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2; };
  const clipped = [...document.querySelectorAll('h2, p, .jump, .row .num, .row > .rank')].filter(shown).filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).length;
  return {
    overflow: document.documentElement.scrollWidth - innerWidth,
    small: small.map((s) => s.e + ' ' + Math.round(s.w) + 'x' + Math.round(s.h)),
    icons: icons.length === 2 && icons.every((r) => r.top < 80 && r.width >= 44) && document.querySelector('.topbar').getBoundingClientRect().right - Math.max(...icons.map((r) => r.right)) <= 20 && innerWidth - document.querySelector('.topbar').getBoundingClientRect().right <= 20,
    ca: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth && v.scrollWidth <= v.clientWidth + 1,
    caFont: parseFloat(getComputedStyle(ca).fontSize),
    logo: [...document.querySelectorAll('img[src="assets/robloxrekt-logo.png"]')].every((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 150),
    navClash: hit(document.querySelector('.brand a'), document.querySelector('header nav')),
    topClash: hit(document.querySelector('.topbar'), document.querySelector('.brand a')),
    clipped,
  };
})()`;

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const absent = readRegister();
  absent.ca = { state: 'absent', value: null };
  const stated = readRegister();
  stated.ca = { state: 'stated', value: PROBE };
  const servers = {
    absent: await serve(build(absent, path.join(work, 'm-absent'))),
    stated: await serve(build(stated, path.join(work, 'm-stated'))),
  };
  const at = (k) => `http://127.0.0.1:${servers[k].address().port}/`;
  const browser = await launch();
  try {
    for (const branch of ['absent', 'stated']) {
      for (const [width, height] of SIZES) {
        console.log(`${branch} ${width}x${height}`);
        const p = await page(browser, at(branch) + '#top', { width, height });
        const live = await p.until(LIVE);
        await sleep(1200);
        const a = await p.js(AUDIT);
        check('live rows', live);
        check('no horizontal overflow', a.overflow <= 0 && a.clipped === 0, `overflow=${a.overflow} clipped=${a.clipped}`);
        check('tap targets 44x44', !a.small.length, a.small.join(', '));
        check('social icons top-right', a.icons);
        check('X and GitHub inert in nav', await p.js("['x','github'].every((k) => { const e = document.querySelector('nav [data-social=' + k + ']'); return e && e.tagName === 'SPAN' && !e.hasAttribute('href') && e.querySelector('svg').getBoundingClientRect().width > 0; })"));
        check('CA full and visible', a.ca, `font=${a.caFont}px`);
        check('logo rendered', a.logo);
        check('header does not collide', !a.navClash && !a.topClash, `nav=${a.navClash} top=${a.topClash}`);
        const row = await p.js("(() => { const r = document.querySelector('#rows .row'); return { own: r.classList.contains('own'), text: r.innerText.replace(/\\n/g, ' | '), anim: getComputedStyle(r).animationName, border: getComputedStyle(r).borderLeftWidth, img: r.querySelector('img')?.getAttribute('src') || '' }; })()");
        if (branch === 'absent') check('row 1 placeholder', row.own && row.text.includes('· · · · ·') && row.img === 'assets/robloxrekt-mark.png' && row.anim === 'ownPulse' && !(await p.js("!!document.querySelector('#rows .row.own .hit')")), row.text);
        else {
          await p.until("/\\$\\d/.test(document.querySelector('#rows .row').innerText)");
          await sleep(900);
          const text = await p.js("document.querySelector('#rows .row').innerText.replace(/\\n/g, ' | ')");
          check('row 1 live own token', row.own && /\$\d/.test(text) && row.anim === 'ownPulse' && row.border === '2px', text);
        }
        check('no script errors', !p.errors.length, p.errors.join(' | '));
        await p.shot(`${branch}-${width}-top`);
        if (branch === 'absent') {
          for (const id of ['lore', 'board']) {
            await p.js(`document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('#${id}').scrollIntoView(); 1`);
            await sleep(1500);
            await p.shot(`${branch}-${width}-${id}`);
          }
          await p.js("scrollTo(0, document.documentElement.scrollHeight); 1");
          await sleep(1200);
          await p.shot(`${branch}-${width}-end`);
          const b = await p.js(AUDIT);
          check('after scroll: overflow and tap targets', b.overflow <= 0 && !b.small.length && b.clipped === 0, b.small.join(', '));
          check('after scroll: CA bar visible', b.ca);
          await p.js("document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); 1");
          await sleep(300);
          const hidden = await p.js("[...document.querySelectorAll('.island')].map((e) => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(hit) ? '' : e.getAttribute('aria-label') + ' under ' + (hit ? hit.tagName + '.' + (hit.closest('[id],button')?.id || hit.closest('[id],button')?.className) : 'nothing'); }).filter(Boolean).join('; ')"); check('islets can be tapped', !hidden, hidden);
        }
        await p.close();
      }
    }

    console.log('animations');
    {
      // Hold the feed open so skeletons stay on screen, then let it answer with a moved price.
      const p = await page(browser, at('absent') + '#top', { width: 1366, height: 768 });
      await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = window.fetch; window.__hold = true; window.__bump = 1;
        window.fetch = async (url, opts) => {
          if (!String(url).includes('dexscreener')) return real(url, opts);
          while (window.__hold) await new Promise((r) => setTimeout(r, 100));
          const res = await real(url, opts);
          if (!String(url).includes('/tokens/v1/')) return res;
          const body = await res.json();
          body.forEach((x) => (x.priceUsd = String(Number(x.priceUsd) * window.__bump)));
          return new Response(JSON.stringify(body));
        }; })()` });
      await p.send('Page.reload');
      await sleep(300);
      await p.until("document.querySelector('#skip') && document.querySelectorAll('.skel').length > 0");
      await p.js("document.querySelector('#skip').click(); 1");
      const seen = new Map();
      const sample = async () => {
        const list = await p.js("document.getAnimations().filter((a) => a.animationName && a.effect.target).map((a) => [a.animationName, a.effect.getTiming().duration, a.effect.getComputedTiming().easing, getComputedStyle(a.effect.target, a.effect.pseudoElement).animationTimingFunction])");
        for (const [name, duration, , ease] of list) seen.set(name, [...new Set([...(seen.get(name)?.[0] || []), duration])].length ? [[...new Set([...(seen.get(name)?.[0] || []), duration])], ease] : null);
      };
      await sample();
      await p.js('window.__hold = false; 1');
      await p.until(LIVE);
      await p.js("window.__bump = 1.5; document.dispatchEvent(new Event('visibilitychange')); 1");
      await p.until("document.querySelector('.flash')", 15000);
      await sample();
      const names = [...fs.readFileSync(path.join(work, 'm-absent/styles.css'), 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
      for (const n of names) check('keyframes ' + n + ' running', seen.has(n), seen.has(n) ? seen.get(n)[0].join('/') + 'ms ' + seen.get(n)[1] : '');
      const count = (sel) => p.js(`document.querySelectorAll('${sel}').length`);
      const moving = (sel) => p.js(`[...document.querySelectorAll('${sel}')].reduce((n, e) => n + e.getAnimations().filter((a) => !a.animationName && !a.transitionProperty).length, 0)`);
      await p.js("document.querySelector('#hero').click(); 1");
      check('platform swell', (await moving('.step')) > 0);
      await sleep(350);
      check('rainbow ribbon paints', await p.js("(() => { const c = document.querySelector('#ribbon'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0); })()"));
      await p.shot('ribbon');
      await p.js("document.querySelector('.island').click(); document.querySelector('[data-meme=cube]').click(); 1");
      check('islet tumble and side hop', (await moving('.island')) > 0 && (await moving('[data-meme=cube]')) > 0);
      await sleep(1500);
      await p.js("document.querySelector('#hazard').click(); 1");
      await sleep(600);
      check('blast: 32 chips in flight', (await count('.chip')) === 32 && (await moving('.chip')) === 32);
      await sleep(2600);
      check('blast: chips cleared', (await count('.chip')) === 0);
      await p.js("document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('.sky').scrollIntoView({ block: 'center' }); 1");
      const a = await p.js("document.querySelector('#cube3d').style.transform");
      await sleep(600);
      check('cube flies', a !== (await p.js("document.querySelector('#cube3d').style.transform")));
      check('cube drops stickers', await p.until("document.querySelector('.drop, .drop-pop')", 9000));
      check('hero pauses off screen', await p.until("document.querySelector('.stage').classList.contains('offscreen') && getComputedStyle(document.querySelector('#hero')).animationPlayState === 'paused'"));
      check('no script errors', !p.errors.length, p.errors.join(' | '));
      await p.close();
    }
    console.log('behaviour');
    {
      const p = await page(browser, at('stated') + '#top', { width: 1366, height: 768 });
      await browser.send('Browser.grantPermissions', { origin: at('stated').slice(0, -1), permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
      await p.send('Page.bringToFront');
      await p.js("document.querySelector('#ca').click(); 1");
      await sleep(300);
      const note = await p.js("document.querySelector('.ca-note').textContent");
      const clip = await p.js('navigator.clipboard.readText()').catch(() => '');
      check('CA click copies with feedback', note === 'Copied!' && clip === PROBE, note);
      await p.until(LIVE);
      check('pump.fun requested with DexScreener', p.requests.some((u) => u.includes('frontend-api.pump.fun/coins/' + PROBE)) && p.requests.some((u) => u.includes('latest/dex/tokens/' + PROBE)));
      await p.close();
    }
    {
      // Publish whatever currently leads the trending feed as the own token: it must appear once.
      const seed = await page(browser, at('absent') + '#top', { width: 1366, height: 768 });
      await seed.until(LIVE);
      const address = await seed.js("document.querySelector('#rows .row:nth-child(2)').dataset.address");
      await seed.close();
      const r = readRegister();
      r.ca = { state: 'stated', value: address };
      const server = await serve(build(r, path.join(work, 'm-dedup')));
      const p = await page(browser, `http://127.0.0.1:${server.address().port}/#top`, { width: 1366, height: 768 });
      await p.until(LIVE);
      await sleep(1500);
      const list = await p.js("[...document.querySelectorAll('#rows .row')].map((r) => r.dataset.address)");
      check('own token removed from rows 2-10', list[0] === address && list.filter((x) => x === address).length === 1, `${list.length} rows`);
      await p.close();
      server.close();
    }
    {
      const p = await page(browser, at('absent') + '#top', { width: 1366, height: 768, blocked: ['*dexscreener.com*'] });
      await p.until("!document.querySelector('#market-error').hidden");
      const s = await p.js("({ err: document.querySelector('#market-error').textContent, rows: document.querySelector('#rows').innerText })");
      check('source down: dash and error', s.err.startsWith('–') && s.rows.includes('–'), s.err);
      const before = p.requests.filter((u) => u.includes('token-boosts')).length;
      await sleep(7000);
      const after = p.requests.filter((u) => u.includes('token-boosts')).length;
      check('retries with backoff', after - before >= 1 && after - before <= 3, `${after - before} retries in 7s`);
      await p.close();
    }
    {
      const p = await page(browser, at('absent') + '#top', { width: 1366, height: 768 });
      await p.until(LIVE);
      const good = await p.js("document.querySelectorAll('#rows .hit').length");
      await p.send('Network.setBlockedURLs', { urls: ['*dexscreener.com*'] });
      const hidden = (v) => p.js(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${v} }); document.dispatchEvent(new Event('visibilitychange')); 1`);
      await hidden(true);
      const count = () => p.requests.filter((u) => u.includes('token-boosts')).length;
      const n0 = count();
      await sleep(3000);
      check('no polling while hidden', count() === n0);
      await hidden(false);
      await sleep(400);
      check('fetches immediately on visible', count() > n0);
      await p.until("!document.querySelector('#market-error').hidden");
      check('failed refresh keeps last good rows', (await p.js("document.querySelectorAll('#rows .hit').length")) === good, `${good} rows`);
      await p.close();
    }
    {
      const p = await page(browser, at('absent'), { width: 390, height: 844, reduced: true });
      await p.until(LIVE);
      await p.js("scrollTo(0, 1200); 1");
      await sleep(800);
      const s = await p.js("({ running: document.getAnimations().filter((a) => a.playState === 'running').length, intro: document.querySelector('#intro').hidden, faded: [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length })");
      check('reduced motion: nothing animates', s.running === 0 && s.intro && s.faded === 0, JSON.stringify(s));
      await p.close();
    }
    {
      const p = await page(browser, at('absent'), { width: 1440, height: 900 });
      // The automatic run may already be over by the time the page finishes loading.
      await p.until("document.querySelector('#intro').hidden", 8000);
      await p.send('Page.bringToFront');
      await p.js("document.querySelector('#replay').click(); 1");
      const shown = await p.js("!document.querySelector('#intro').hidden && document.querySelector('main').inert");
      await sleep(900);
      await p.shot('intro');
      check('intro plays then clears', shown && (await p.until("document.querySelector('#intro').hidden && !document.querySelector('main').inert", 6000)));
      await p.js("document.querySelector('#hazard').click(); 1");
      await sleep(900);
      await p.shot('blast');
      await sleep(2600);
      check('hazard blast settles without errors', !p.errors.length && (await p.js("document.querySelector('#burst').childElementCount === 0")), p.errors.join(' | '));
      await p.close();
    }
  } finally {
    await browser.close();
    Object.values(servers).forEach((s) => s.close());
  }
  console.log(`measure: ${checks - failures}/${checks} passed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
