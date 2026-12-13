// Interface and motion. Market data lives in market.js.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const register = window.RR_REGISTER;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reducedQuery.matches;
  const portrait = matchMedia('(max-aspect-ratio: 9/10)');
  const stage = $('.stage');
  document.documentElement.classList.add('js');

  // ---- top bar height drives anchors and hero padding
  const topbar = $('.topbar');
  new ResizeObserver(() => document.documentElement.style.setProperty('--top', topbar.offsetHeight + 'px')).observe(topbar);

  // ---- contract address copy (only a stated record is a button)
  const ca = $('#ca');
  if (ca.dataset.state === 'stated') {
    let timer;
    ca.addEventListener('click', async () => {
      const note = ca.querySelector('.ca-note');
      try {
        await navigator.clipboard.writeText(ca.dataset.ca);
        note.textContent = 'Copied!';
      } catch {
        getSelection().selectAllChildren(ca.querySelector('.ca-value'));
        note.textContent = 'Selected';
      }
      clearTimeout(timer);
      timer = setTimeout(() => (note.textContent = 'Copy'), 1600);
    });
  }

  // ---- RPC status pill
  const pill = $('#pill');
  async function health() {
    if (register.rpc.state !== 'stated') return;
    let ok = false;
    try {
      const res = await fetch(register.rpc.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' }),
        signal: AbortSignal.timeout(8000),
      });
      ok = res.ok && (await res.json()).result === 'ok';
    } catch {}
    pill.dataset.status = ok ? 'online' : 'offline';
    pill.querySelector('span').textContent = ok ? 'Solana RPC live' : 'Solana RPC quiet';
  }
  health();
  setInterval(() => document.hidden || health(), 60000);

  // ---- original stickers, scattered in poster coordinates [id, x, y, width%, tilt, tone]
  const wide = [
    ['cube', 9, 36, 10, -13], ['cube', 91, 66, 9, 11], ['star', 33, 17, 4, -17], ['bolt', 4, 56, 5, -18],
    ['brick', 6, 74, 6, 18], ['star', 27, 52, 4.6, -18], ['star', 73, 58, 4, 12], ['bolt', 96, 42, 4.6, 13],
    ['skull', 69, 95, 5.6, 14], ['splat', 17, 87, 11, 6], ['skull', 87, 87, 9, -13], ['brick', 93, 24, 4.6, -16],
    ['+1 CHAOS', 24, 66, 2.3, -10, '--c-lime'], ['REKT!', 90, 52, 2.4, -12, '--c-yellow'], ['OUCH', 74, 74, 2.8, 13, '--c-yellow'],
    ['HEHE', 15, 24, 3.4, 14, '--c-yellow'],
  ];
  const tall = [
    ['cube', 11, 28, 17, -14], ['cube', 89, 62, 15, 11], ['star', 56, 23, 7, -9], ['bolt', 7, 47, 9, -13],
    ['brick', 9, 62, 11, 16], ['skull', 91, 90, 14, -12], ['splat', 11, 90, 20, 8], ['star', 92, 47, 7, 10],
    ['+1 CHAOS', 25, 72, 4.6, -10, '--c-lime'], ['REKT!', 74, 28, 6, -12, '--c-yellow'],
  ];
  const sprites = $('#sprites');
  function scatter() {
    sprites.innerHTML = (portrait.matches ? tall : wide).map(([id, x, y, w, r, tone], i) =>
      `<button type="button" class="stamp${tone ? ' is-word' : ''}" data-meme="${id}" aria-label="${id} sticker" style="--x:${x}%;--y:${y}%;--w:${w}%;--r:${r}deg;--delay:-${(i * 0.39).toFixed(2)}s;--period:${1.8 + (i % 6) * 0.25}s">${tone
        ? `<span class="word" style="--size:max(18px,${w}cqw);--tone:var(${tone})">${id}</span>`
        : `<span><svg viewBox="0 0 200 200"><use href="#${id}"/></svg></span>`}</button>`).join('');
  }
  scatter();
  portrait.addEventListener('change', scatter);

  // ---- studded platforms: two flights and a landing
  const tones = ['--c-pink', '--c-orange', '--c-yellow', '--c-green', '--c-cyan', '--c-blue', '--c-magenta'];
  const course = $('.course');
  const flights = [];
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) flights.push([50 + s * [17, 23, 20, 14, 18, 15][i], 74 - i * 10.4, 15 - i * 1.1, s * (8 - i * 2.4), i + (s > 0 ? 3 : 0)]);
  for (let i = 0; i < 4; i++) flights.push([50 + Math.sin(i * 1.35) * 3, 99 - i * 8, 30 - i * 2, -2, i + 4]);
  course.innerHTML = flights.map(([x, y, w, r, t]) => `<i class="step" style="--x:${x}%;--y:${y}%;--w:${w}%;--r:${r}deg;--tone:var(${tones[t % 7]})"></i>`).join('');

  // ---- synthesized sound effects
  let sound = false, audio;
  function tone(freq, dur, type, vol, slide = 0, delay = 0) {
    if (!sound) return;
    audio ||= new AudioContext();
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dur);
  }
  const sfx = {
    pop: () => tone(520, 0.09, 'square', 0.08, 400),
    coin: () => { tone(988, 0.08, 'square', 0.07); tone(1319, 0.2, 'square', 0.07, 0, 0.08); },
    boing: () => tone(170, 0.28, 'sine', 0.25, 430),
    oof: () => tone(330, 0.3, 'sawtooth', 0.1, -260),
    zap: () => tone(1400, 0.2, 'sawtooth', 0.06, -1250),
    bonk: () => tone(140, 0.14, 'triangle', 0.3, -90),
    tick: () => tone(1800, 0.03, 'square', 0.04),
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, 'square', 0.08, 0, i * 0.1)),
  };
  $('#sound').addEventListener('click', (e) => {
    sound = !sound;
    e.currentTarget.setAttribute('aria-pressed', String(sound));
    sfx.coin();
  });

  // ---- pokes: shout + squash
  const IMPACT = 220, FLIGHT = 2450;
  let blastAt = -Infinity;
  const inFlight = () => performance.now() - blastAt < IMPACT + FLIGHT;
  function shout(el, label) {
    const r = el.getBoundingClientRect();
    const s = document.createElement('span');
    s.className = 'word shout';
    s.textContent = label;
    s.style.left = Math.max(innerWidth * 0.19, Math.min(innerWidth * 0.81, r.left + r.width / 2)) + 'px';
    s.style.top = (r.top < innerHeight * 0.22 ? r.bottom + 14 : r.top) + 'px';
    document.body.append(s);
    s.animate(still() ? [{ opacity: 1 }, { opacity: 1 }] : [
      { transform: 'scale(.4)' },
      { transform: 'translateY(-.45em) rotate(-8deg) scale(1.16)', offset: 0.21 },
      { transform: 'translateY(-.8em) rotate(-5deg)', offset: 0.65, opacity: 1 },
      { transform: 'translateY(-1.6em) rotate(4deg)', opacity: 0 },
    ], 720).onfinish = () => s.remove();
  }
  const squash = ['scale(1)', 'scale(1.19,.79)', 'translateY(-24%) rotate(-12deg) scale(.93,1.22)', 'rotate(7deg) scale(1.12,.93)', 'rotate(-3deg)', 'scale(1)'];
  const captions = { cube: 'PFFT.', star: '+1 SPARK', bolt: 'BZZT!', brick: 'BONK!', skull: 'RIP BAG', splat: 'SPLAT!' };
  const restart = (el) => el.getAnimations().filter((a) => !a.transitionProperty && !a.animationName).forEach((a) => a.cancel());
  // The two large cubes are the side players: one hops, one spins, both over 850ms.
  function hop(el, spin) {
    const frames = Array.from({ length: 21 }, (_, i) => {
      const p = i / 20, lift = Math.sin(Math.PI * p);
      return { transform: `translateY(${-6 * lift}cqw) rotate(${(spin ? 0.15 : -0.4) * lift}rad)` + (spin ? ` rotateY(${p * 360}deg)` : '') };
    });
    el.animate(frames, 850);
  }
  sprites.addEventListener('click', (e) => {
    const stamp = e.target.closest('.stamp');
    if (!stamp || inFlight()) return;
    restart(stamp);
    const buddy = stamp.dataset.meme === 'cube' ? [...sprites.querySelectorAll('[data-meme="cube"]')].indexOf(stamp) : -1;
    shout(stamp, captions[stamp.dataset.meme] || stamp.dataset.meme);
    if (buddy >= 0) sfx[buddy ? 'bonk' : 'coin']();
    else sfx[['boing', 'pop', 'tick', 'oof'][Math.floor(Math.random() * 4)]]();
    if (still()) return;
    if (buddy >= 0) hop(stamp, buddy === 1);
    else stamp.animate(squash.map((transform) => ({ transform })), { duration: 540, easing: 'ease-out' });
  });
  $$('.island').forEach((el) => el.addEventListener('click', () => {
    if (inFlight()) return;
    shout(el, 'WHEE!');
    sfx.boing();
    if (still()) return;
    restart(el);
    el.animate(Array.from({ length: 25 }, (_, i) => ({ transform: `translateY(${-3 * Math.sin((Math.PI * i) / 24)}cqw) rotateX(${(i / 24) * 360}deg)` })), 770);
  }));

  // Seven stripes pour from the mascot's mouth for 1.6s.
  const ribbon = $('#ribbon');
  let pointerX = 0, pointerY = 0, ribbonStart = 0;
  function pour(now) {
    const t = (now - ribbonStart) / 1000, ctx = ribbon.getContext('2d');
    const W = (ribbon.width = ribbon.clientWidth), H = (ribbon.height = ribbon.clientHeight);
    if (t >= 1.6 || still()) return;
    const css = getComputedStyle(document.documentElement);
    const art = $('#hero img').getBoundingClientRect(), base = ribbon.getBoundingClientRect();
    const sx = art.left - base.left + art.width * 0.53, sy = art.top - base.top + art.height * 0.55;
    const end = Math.min(1, t * 2.7), begin = Math.max(0, (t - 1.18) / 0.42);
    const point = (u, k) => [sx + (u * (Math.sin(u * 8 - t * 9) * 7 + pointerX * 14) * W) / 100 + ((2 + u * (34 + u * 26)) * (k / 7 - 0.5) * W) / 100, sy + u * (H * 1.1 - sy)];
    tones.forEach((tone, k) => {
      ctx.beginPath();
      for (let j = 0; j <= 42; j++) ctx.lineTo(...point(begin + ((end - begin) * j) / 42, k));
      for (let j = 42; j >= 0; j--) ctx.lineTo(...point(begin + ((end - begin) * j) / 42, k + 1));
      ctx.fillStyle = css.getPropertyValue(tone).trim();
      ctx.fill();
    });
    requestAnimationFrame(pour);
  }
  $('#hero').addEventListener('click', (e) => {
    if (inFlight()) return;
    sfx.win();
    shout(e.currentTarget, 'UNBOTHERED');
    if (still()) return;
    ribbonStart = performance.now();
    requestAnimationFrame(pour);
    e.currentTarget.animate([{ scale: 1 }, { scale: 1.08, offset: 0.28 }, { scale: 1 }], 850);
    // The swell travels 9 platforms a second; the right flight starts four beats later.
    $$('.step').forEach((s, n) => {
      const beat = n < 12 ? (n % 6) + (n >= 6 ? 4 : 0) : n - 12;
      s.animate([{ scale: 1 }, { scale: '1.18 1', offset: 0.5 }, { scale: 1 }], { duration: 400, delay: beat * 111 });
    });
  });
  new IntersectionObserver(([entry]) => stage.classList.toggle('offscreen', !entry.isIntersecting)).observe(stage);

  // ---- damped spring solver (k 128, c 14)
  function spring(k = 128, c = 14) {
    const frames = [];
    let x = 0, v = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 150; i++) {
      v += (k * (1 - x) - c * v) * dt;
      x += v * dt;
      frames.push(x);
      if (Math.abs(1 - x) < 0.002 && Math.abs(v) < 0.02) break;
    }
    frames.push(1);
    return frames;
  }
  const settle = spring();
  window.RR_reveal = (els, from = 40) => els.forEach((el, i) => {
    el.classList.add('seen');
    if (still()) return;
    el.animate(settle.map((p) => ({ opacity: Math.min(1, Math.max(0, p * 1.6)), transform: `translateY(${(1 - p) * from}px) scale(${0.96 + 0.04 * p})` })),
      { duration: (settle.length * 1000) / 60, delay: i * 70, fill: 'backwards' });
  });
  const seer = new IntersectionObserver((entries) => {
    const fresh = entries.filter((e) => e.isIntersecting).map((e) => e.target);
    fresh.forEach((el) => seer.unobserve(el));
    window.RR_reveal(fresh);
  }, { threshold: 0.12 });
  $$('[data-reveal]').forEach((el) => seer.observe(el));

  // ---- parallax (pointer + scroll), progress bar, spotlight
  let queued = false;
  const layers = $$('[data-depth]');
  const bar = $('#progress i');
  function paint() {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    const y = Math.min(scrollY, innerHeight);
    for (const el of layers) {
      const d = Number(el.dataset.depth);
      el.style.setProperty('--px', still() ? '0px' : `${(-pointerX * d * 18).toFixed(1)}px`);
      el.style.setProperty('--py', still() ? '0px' : `${(-pointerY * d * 10 + y * d * 0.12).toFixed(1)}px`);
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  stage.addEventListener('pointermove', (e) => {
    pointerX = (e.clientX / innerWidth) * 2 - 1;
    pointerY = (e.clientY / innerHeight) * 2 - 1;
    queue();
  });
  stage.addEventListener('pointerleave', () => { pointerX = pointerY = 0; queue(); });
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.('.row, .spot, .jump');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', e.clientX - r.left + 'px');
    el.style.setProperty('--my', e.clientY - r.top + 'px');
  });
  paint();

  // ---- flying cube: loops, banks away between 3s and 8.7s, drops three stickers
  const sky = $('.sky'), cube = $('#cube3d'), cubeBody = $('.cube3d-body');
  const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let yaw = 0, last, flying, start = 0, lastDraw = 0, nextDrop = 0, onScreen = false;
  function pose(t) {
    const pass = Math.min(1, Math.max(0, (t - 4) / 3.4));
    const depart = smooth(t, 3, 4), arrive = smooth(t, 7.4, 8.7), bank = depart - arrive;
    const x = (pass - 0.5) * 7.25 * bank;
    const y = bank * (1.5 + 0.34 * Math.sin(pass * Math.PI * 2)) + 0.13 * Math.sin(t * 2.6);
    const roll = 0.066 * Math.sin(t * 1.7) + 0.21 * bank * Math.cos(pass * Math.PI);
    cube.style.transform = `translate(${(x / 13.2) * sky.clientWidth}px, ${(-y / 11.14) * sky.clientHeight}px) scale(${1 - 0.58 * bank}) rotate(${-roll}rad)`;
    const spin = -0.49 + yaw + 0.09 * Math.sin(t * 1.6) + 0.52 * (1 - pass * 2) * bank - Math.PI * 2 * (depart + arrive);
    cubeBody.style.setProperty('--yaw', spin + 'rad');
    return { pass, x: 50 + (x / 13.2) * 100, y: 50 - (y / 11.14) * 100 };
  }
  function drop(i, x, y) {
    const id = ['cube', 'skull', 'splat'][i], landing = [75, 82, 72][i];
    const el = document.createElement('div');
    el.className = 'drop';
    el.innerHTML = `<svg viewBox="0 0 200 200"><use href="#${id}"/></svg>`;
    sky.append(el);
    el.animate(Array.from({ length: 16 }, (_, j) => {
      const t = j / 15;
      return { transform: `translate(${x + 6 * t}cqw, ${y + (landing - y) * t * t}cqh) rotate(${t * 380 - 20}deg) scale(${0.65 + t * 0.5})` };
    }), 720).onfinish = () => {
      el.remove();
      if (still()) return;
      sfx.pop();
      const pop = document.createElement('div');
      pop.className = 'drop-pop';
      pop.style.left = x + 6 + '%';
      pop.style.top = landing + '%';
      pop.innerHTML = `<svg viewBox="0 0 200 200"><use href="#splat"/></svg><span class="word">${['NICE!', 'SHEESH!', 'YIKES!'][i]}</span>`;
      sky.append(pop);
      pop.animate([
        { transform: 'scale(0)' },
        { transform: 'rotate(-12deg) scale(1.18)', offset: 0.24 },
        { transform: 'rotate(-6deg)', offset: 0.67, opacity: 1 },
        { transform: 'translateY(-30%) scale(.6)', opacity: 0 },
      ], 560).onfinish = () => pop.remove();
    };
  }
  function fly(now) {
    flying = requestAnimationFrame(fly);
    if (now - lastDraw < 25) return; // 40 frames a second
    lastDraw = now;
    const t = (now - start) / 1000, at = pose(t);
    if (t < 7.5 && nextDrop < 3 && at.pass >= 0.11 + nextDrop * 0.39) drop(nextDrop++, at.x, at.y);
  }
  function refresh() {
    cancelAnimationFrame(flying);
    lastDraw = 0;
    if (still() || !onScreen) pose(0);
    else flying = requestAnimationFrame(fly);
  }
  new IntersectionObserver(([entry]) => {
    onScreen = entry.intersectionRatio >= 0.25;
    if (onScreen) { start = performance.now(); nextDrop = 0; }
    refresh();
  }, { threshold: 0.25 }).observe(sky);
  cube.addEventListener('pointerdown', (e) => { cube.setPointerCapture(e.pointerId); last = e.clientX; });
  cube.addEventListener('pointermove', (e) => {
    if (last === undefined) return;
    yaw += ((e.clientX - last) * Math.PI * 2) / sky.clientWidth;
    last = e.clientX;
    if (still()) pose(0);
  });
  cube.addEventListener('lostpointercapture', () => (last = undefined));
  cube.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    yaw += e.key === 'ArrowRight' ? 0.25 : -0.25;
    if (still()) pose(0);
  });
  reducedQuery.addEventListener('change', refresh);

  // ---- hazard button: everything flies, then springs home
  const burst = $('#burst');
  let blasts = 0;
  function trajectory(box, cx, cy, radius, mass, origin) {
    const w = box.width, h = box.height, unit = Math.min(w, h), dt = 1 / 60;
    const dx = cx - origin.x, dy = cy - origin.y;
    const force = (unit * (1.9 + Math.random() * 0.5)) / (mass * (1 + Math.hypot(dx, dy) / Math.max(w, h)));
    const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.49;
    let vx = force * Math.cos(angle), vy = force * Math.sin(angle) - unit * 0.8;
    let omega = (Math.sign(vx || 1) * (4 + Math.random() * 9)) / mass;
    let x = 0, y = 0, turn = 0;
    const r = Math.min(radius, unit * 0.16), recall = 1.16 + Math.random() * 0.26;
    const frames = [{ x: 0, y: 0, turn: 0 }];
    for (let i = 1; i <= Math.round(FLIGHT / 1000 / dt); i++) {
      if (i * dt < recall) {
        vy += unit * 2.35 * dt;
        x += vx * dt;
        y += vy * dt;
        if (cx + x < r || cx + x > w - r) { x = (cx + x < r ? r : w - r) - cx; vx *= -0.72; omega *= -0.78; }
        if (cy + y < r || cy + y > h - r) { y = (cy + y < r ? r : h - r) - cy; vy *= -0.62; vx *= 0.86; omega *= 0.76; }
      } else {
        vx -= (x * 128 + vx * 14) * dt;
        vy -= (y * 128 + vy * 14) * dt;
        omega -= (Math.atan2(Math.sin(turn), Math.cos(turn)) * 128 + omega * 14) * dt;
        x += vx * dt;
        y += vy * dt;
      }
      turn += omega * dt;
      frames.push({ x, y, turn });
    }
    return frames;
  }
  $('#hazard').addEventListener('click', () => {
    if (burst.childElementCount || inFlight()) return;
    const word = document.createElement('strong');
    word.textContent = ['REKT!', 'SPLAT!', 'OUCH!', 'PFFT!'][blasts++ % 4];
    burst.replaceChildren(word);
    sfx.bonk();
    if (still()) {
      setTimeout(() => burst.replaceChildren(), 650);
      return;
    }
    blastAt = performance.now();
    setTimeout(() => { sfx.oof(); sfx.zap(); }, IMPACT);
    const box = stage.getBoundingClientRect(), button = $('#hazard').getBoundingClientRect();
    const origin = { x: button.left + button.width / 2 - box.left, y: button.top + button.height / 2 - box.top };
    const chips = Array.from({ length: 32 }, (_, i) => {
      const chip = document.createElement('i'), size = (1 + (i % 4)) * box.width * 0.008;
      chip.className = 'chip';
      chip.style.cssText = `width:${size}px;height:${size}px;left:${origin.x}px;top:${origin.y}px;--tone:var(${tones[i % 7]})`;
      stage.append(chip);
      return chip;
    });
    setTimeout(() => chips.forEach((c) => c.remove()), IMPACT + FLIGHT);
    for (const piece of [...$$('.stamp, .step, .island, .actions, .down, #hazard, .hero-art'), ...chips]) {
      const r = piece.getBoundingClientRect();
      const size = Math.min(r.width, r.height), big = piece.matches('.hero-art');
      const path = trajectory(box, r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, size * 0.32, big ? 1.8 : 0.72 + size / box.height, origin);
      piece.animate(path.map(({ x, y, turn }, i) => {
        const amount = Math.min(1, i / 12, (path.length - 1 - i) / 50);
        return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(3)}rad) scale(${1 - amount * (big ? 0.63 : 0.18)})` };
      }), { delay: IMPACT, duration: FLIGHT });
    }
    stage.animate([0, -1, 1, -0.6, 0.6, 0].map((v) => ({ transform: `translate(${v * 1.2}%, ${v * 0.8}%)` })), { delay: IMPACT, duration: 260 });
    burst.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)', offset: 0.23 }, { transform: 'scale(.8)', offset: 0.44 }, { transform: 'scale(.85)', offset: 0.65 }, { transform: 'scale(0)' }],
      { delay: IMPACT, duration: 670, fill: 'both' }).onfinish = (e) => { burst.replaceChildren(); e.target.cancel(); };
  });

  // ---- portal intro (2650ms, skippable, never shown with reduced motion)
  const intro = $('#intro'), plate = intro.querySelector('canvas'), orbit = intro.querySelector('.orbit');
  let introTimer, returnFocus;
  function drawPlate() {
    const n = (plate.width = plate.height = 1600), ctx = plate.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const colors = ['--c-navy', '--c-violet', '--c-magenta', '--c-pink', '--c-violet', '--c-navy', '--c-cobalt', '--c-cyan', '--c-blue', '--c-navy'].map((v) => css.getPropertyValue(v).trim());
    const token = (v) => css.getPropertyValue(v).trim();
    ctx.translate(n / 2, n / 2);
    for (let i = 0; i < 50; i++) {
      ctx.beginPath();
      for (let j = 0; j <= 200; j++) {
        const r = (j <= 100 ? j : 200 - j) * 8;
        const a = ((i + (j > 100 ? 1.06 : 0)) * Math.PI) / 25 - 3.1 * Math.log(1 + r / 150);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
    }
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 570);
    for (const [r, name, alpha] of [[0, '--c-void', ''], [0.11, '--c-ink', ''], [0.15, '--c-violet', ''], [0.166, '--c-white', ''], [0.18, '--c-cyan', ''], [0.23, '--c-magenta', '88'], [0.42, '--c-navy', '12'], [1, '--c-void', '88']]) {
      core.addColorStop(r, token(name) + alpha);
    }
    ctx.fillStyle = core;
    ctx.fillRect(-800, -800, 1600, 1600);
    ctx.fillStyle = token('--c-white');
    for (let i = 0; i < 350; i++) {
      ctx.rotate(2.4);
      ctx.fillRect(110 + Math.random() * 605, 0, i % 9 === 1 ? 35 : 5, 1 + Math.random() * 3);
    }
  }
  function endIntro() {
    clearTimeout(introTimer);
    intro.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    intro.hidden = true;
    orbit.replaceChildren();
    $('main').inert = false;
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  }
  function playIntro() {
    if (still() || !intro.hidden) return;
    if (plate.width !== 1600) drawPlate();
    returnFocus = document.activeElement;
    intro.hidden = false;
    $('main').inert = true;
    $('#skip').focus({ preventScroll: true });
    const names = ['cube', 'star', 'bolt', 'brick', 'skull', 'splat', 'islet', 'cube', 'star', 'skull', 'splat'];
    orbit.innerHTML = [...names, ...names].map((id) => `<svg viewBox="0 0 200 200"><use href="#${id}"/></svg>`).join('');
    const duration = 2650, times = Array.from({ length: 61 }, (_, i) => (duration / 1000) * (i / 60));
    const turnAt = (t) => t * 0.61 + t ** 3 * 0.25;
    plate.animate(times.map((t) => ({ transform: `translate(-50%,-50%) rotate(${turnAt(t)}rad)` })), { duration, fill: 'forwards' });
    [...orbit.children].forEach((el, i) => el.animate(times.map((t) => {
      const p = Math.min(1, Math.max(0, (t - 0.32 - (i % 7) * 0.164) / 1.27));
      const a = i * 2.4 + turnAt(t) * 0.57 + 4 * p ** 3, radius = (0.18 + (i % 5) * 0.084) * (1 - p * p);
      return { transform: `translate(${Math.cos(a) * radius * innerWidth}px, ${Math.sin(a) * radius * innerHeight}px) rotate(${Math.sin(a * 3) * 0.4 + turnAt(t) * 0.32 + p ** 4 * 6}rad) scale(${(0.63 + (i % 4) * 0.19) * (1 - p * p)})` };
    }), { duration, fill: 'forwards' }));
    introTimer = setTimeout(() => {
      intro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration * 0.12, fill: 'forwards' }).onfinish = endIntro;
    }, duration * 0.88);
  }
  $('#skip').addEventListener('click', endIntro);
  addEventListener('keydown', (e) => e.key === 'Escape' && !intro.hidden && endIntro());
  $('#replay').addEventListener('click', playIntro);
  $('#again').addEventListener('click', () => { scrollTo({ top: 0, behavior: 'instant' }); playIntro(); });
  reducedQuery.addEventListener('change', () => { if (still()) endIntro(); queue(); });
  addEventListener('pageshow', (e) => e.persisted && playIntro());
  if (!location.hash) playIntro();
})();
