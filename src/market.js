// Live market. The trending feed follows the `market` record only.
// The own-token row (slot 1) is the single place that reads the `ca` record.
(() => {
  const register = window.RR_REGISTER;
  const source = register.market;
  const rowsEl = document.querySelector('#rows');
  const tickerEl = document.querySelector('#ticker');
  const errorEl = document.querySelector('#market-error');
  const ownCa = register.ca.state === 'stated' ? register.ca.value : null;
  const BRAND = 'assets/robloxrekt-mark.png';
  const PERIOD = 60000, SLOTS = 9;
  const DASH = '–', BLANK = '· · · · ·';
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  async function getJson(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }
  const byVolume = (a, b) => (num(b.volume?.h24) || 0) - (num(a.volume?.h24) || 0);
  function shape(address, pairs, fallbackImage) {
    const list = (pairs || []).filter((p) => p.chainId === 'solana');
    const mine = list.filter((p) => p.baseToken?.address === address);
    const p = mine.sort(byVolume)[0];
    if (!p) return null;
    return {
      address,
      symbol: p.baseToken.symbol || '?',
      name: p.baseToken.name || '',
      price: num(p.priceUsd),
      change: num(p.priceChange?.h24),
      volume: num(p.volume?.h24),
      liquidity: num(p.liquidity?.usd),
      url: https(p.url),
      images: [https(p.info?.imageUrl), https(fallbackImage)].filter(Boolean),
    };
  }

  // ---- formatting
  const price = (v) => {
    if (v === null) return DASH;
    if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const places = Math.min(12, Math.max(4, 3 - Math.floor(Math.log10(v || 1))));
    return '$' + v.toFixed(places);
  };
  const money = (v) => (v === null ? DASH : '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v));
  const percent = (v) => (v === null ? DASH : (v > 0 ? '+' : '') + v.toFixed(2) + '%');

  // ---- count-up with flash
  const memory = new Map();
  function value(node, key, next, format) {
    const prev = memory.get(key);
    memory.set(key, next);
    node.textContent = format(next);
    if (next === null || prev === next || still()) return;
    const from = prev ?? 0;
    if (prev !== undefined && prev !== null) node.classList.add('flash');
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 700);
      node.textContent = format(from + (next - from) * (1 - (1 - t) ** 3));
      if (t < 1 && node.isConnected) requestAnimationFrame(step);
      else node.textContent = format(next);
    };
    requestAnimationFrame(step);
  }

  // ---- avatar with fallback chain, ending in a letter tile
  function avatar(images, symbol) {
    const box = el('span', 'avatar');
    const queue = [...images];
    const tile = () => box.replaceChildren(el('span', '', (symbol || '?').trim().charAt(0).toUpperCase() || '?'));
    const next = () => {
      const url = queue.shift();
      if (!url) return tile();
      const img = el('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.onerror = next;
      img.src = url;
      box.replaceChildren(img);
    };
    next();
    return box;
  }

  function row(rank, data, { own = false, key }) {
    const li = el('li', 'row' + (own ? ' own' : ''));
    li.dataset.address = data?.address || '';
    const token = el('span', 'token');
    const names = el('span');
    names.append(el('strong', '', data.symbol), el('small', '', data.name));
    token.append(avatar(data.images, data.symbol), names);

    const quote = el('span', 'num quote');
    const p = el('span'), c = el('small', data.change === null ? '' : data.change < 0 ? 'down-v' : 'up');
    quote.append(p, c);
    const depth = el('span', 'num depth');
    const v = el('span'), l = el('small');
    depth.append(v, l);
    value(p, key + ':price', data.price, price);
    value(c, key + ':change', data.change, percent);
    value(v, key + ':volume', data.volume, (x) => 'V ' + money(x));
    value(l, key + ':liq', data.liquidity, (x) => 'L ' + money(x));

    li.append(el('span', 'rank', String(rank)), token, quote, depth);
    if (data.url) {
      const a = el('a', 'hit');
      a.href = data.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.setAttribute('aria-label', data.symbol + ' on DexScreener');
      li.append(a);
    }
    return li;
  }

  function placeholderRow() {
    const li = el('li', 'row own placeholder');
    li.setAttribute('aria-disabled', 'true');
    const token = el('span', 'token');
    const names = el('span');
    names.append(el('strong', '', register.name.value), el('small', '', BLANK));
    token.append(avatar([BRAND], 'R'), names);
    const quote = el('span', 'num quote');
    quote.append(el('span', '', BLANK), el('small', '', BLANK));
    const depth = el('span', 'num depth');
    depth.append(el('span', '', BLANK), el('small', '', BLANK));
    li.append(el('span', 'rank', '1'), token, quote, depth);
    return li;
  }

  function skeletonRow(rank) {
    const li = el('li', 'row skeleton');
    li.setAttribute('aria-hidden', 'true');
    li.append(el('span', 'rank', String(rank)), el('i', 'skel'), el('i', 'skel'), el('i', 'skel'));
    li.querySelectorAll('.skel').forEach((s, i) => (s.style.width = ['70%', '64px', '56px'][i]));
    return li;
  }

  // ---- state: last good data survives failed refreshes
  const state = { trending: null, own: null, pump: null, failed: false, ownFailed: false };

  function ownData() {
    const dex = state.own, pump = state.pump;
    const images = [https(pump?.image_uri), ...(dex?.images || []), BRAND].filter(Boolean);
    const base = dex || { address: ownCa, symbol: pump?.symbol || register.name.value, name: pump?.name || (state.ownFailed ? 'Feed unavailable' : BLANK), price: null, change: null, volume: null, liquidity: null, url: null };
    return { ...base, images };
  }

  let firstPaint = true;
  function render() {
    const own = ownCa ? row(1, ownData(), { own: true, key: 'own' }) : placeholderRow();
    const list = (state.trending || []).filter((t) => t.address !== ownCa);
    let others;
    if (state.trending) {
      others = list.slice(0, SLOTS).map((t, i) => row(i + 2, t, { key: t.address }));
    } else if (state.failed || source.state !== 'stated') {
      others = [row(2, { symbol: DASH, name: source.state === 'stated' ? 'Feed unavailable' : 'Feed paused', price: null, change: null, volume: null, liquidity: null, images: [] }, { key: 'none' })];
    } else {
      others = Array.from({ length: SLOTS }, (_, i) => skeletonRow(i + 2));
    }
    rowsEl.replaceChildren(own, ...others);
    if (state.trending && firstPaint) {
      firstPaint = false;
      window.RR_reveal?.(others, 18);
    }
    errorEl.hidden = !state.failed;
    errorEl.textContent = state.failed ? (state.trending ? DASH + ' Feed hiccup. Showing the previous good numbers.' : DASH + ' DexScreener is not answering. Retrying.') : '';
    renderTicker();
  }

  function renderTicker() {
    const items = state.trending || [];
    const make = () => items.map((t) => {
      const s = el('span', 'tick');
      s.append(avatar(t.images, t.symbol), el('b', '', t.symbol), el('span', '', price(t.price)), el('span', t.change < 0 ? 'down-v' : 'up', percent(t.change)));
      return s;
    });
    if (!items.length) {
      const text = state.failed ? DASH + ' feed unavailable' : source.state === 'stated' ? 'Tuning the feed…' : 'Feed paused';
      tickerEl.replaceChildren(...Array.from({ length: 8 }, () => el('span', 'tick', text)));
      return;
    }
    const second = make();
    second.forEach((n) => n.setAttribute('aria-hidden', 'true'));
    tickerEl.replaceChildren(...make(), ...second);
    tickerEl.querySelectorAll('b').forEach((b) => (b.style.color = 'inherit'));
  }

  async function loadTrending() {
    const boosts = await getJson(source.boosts);
    const seen = new Set();
    const top = boosts
      .filter((b) => b.chainId === 'solana' && b.tokenAddress)
      .sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0))
      .filter((b) => !seen.has(b.tokenAddress) && seen.add(b.tokenAddress))
      .slice(0, 10);
    if (!top.length) throw new Error('empty feed');
    const previous = new Map((state.trending || []).map((t) => [t.address, t]));
    let good = 0;
    const list = await Promise.all(top.map(async (b) => {
      try {
        const data = shape(b.tokenAddress, await getJson(source.tokens + encodeURIComponent(b.tokenAddress)), null);
        if (data) { good++; return data; }
      } catch {}
      return previous.get(b.tokenAddress) || { address: b.tokenAddress, symbol: DASH, name: b.tokenAddress.slice(0, 4) + '…', price: null, change: null, volume: null, liquidity: null, url: null, images: [] };
    }));
    if (!good) throw new Error('empty payload');
    state.trending = list;
  }

  // Own token: DexScreener and pump.fun run side by side; neither waits for the other.
  function loadOwn() {
    if (!ownCa) return Promise.resolve();
    const id = encodeURIComponent(ownCa);
    const dex = register.ownDex.state !== 'stated' ? Promise.resolve() : getJson(register.ownDex.url + id).then((json) => {
      const data = shape(ownCa, json.pairs, null);
      if (data) state.own = data;
      state.ownFailed = !data && !state.own;
      render();
    }).catch(() => { state.ownFailed = !state.own; render(); });
    const pump = register.ownPump.state !== 'stated' ? Promise.resolve() : getJson(register.ownPump.url + id).then((json) => {
      if (json && typeof json === 'object') { state.pump = json; render(); }
    }).catch(() => {});
    return Promise.allSettled([dex, pump]);
  }

  // ---- polling: 60s, exponential backoff on failure, paused while hidden
  let timer, running = false, failures = 0;
  async function tick() {
    clearTimeout(timer);
    if (running || document.hidden) return;
    running = true;
    loadOwn();
    if (source.state === 'stated') {
      try {
        await loadTrending();
        state.failed = false;
        failures = 0;
      } catch {
        state.failed = true;
        failures++;
      }
      render();
    }
    running = false;
    if (!document.hidden) timer = setTimeout(tick, failures ? Math.min(PERIOD, 2000 * 2 ** (failures - 1)) : PERIOD);
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : tick()));

  render();
  tick();
})();
