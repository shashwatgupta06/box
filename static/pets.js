/* Desk pets that live on the header divider (sprites and behaviour sequences from vscode-pets).
   Each pet runs its own state machine: sit, lie, walk, run, swipe when poked, chase a thrown ball and sit with it.
   Config: <script src="pets.js" data-base="pets/" data-host="header.top" data-key="cvp.pets.v1">.
   API: window.Pets.{settings(), add(type, color), remove(i), setOn(bool), throwBall(), list()} */
'use strict';
(() => {
  const me = document.currentScript;
  const BASE = (me && me.dataset.base) || 'pets/';
  const HOST = (me && me.dataset.host) || 'header.top';
  const KEY = (me && me.dataset.key) || 'pets.v1';
  const TICK = 100;                      // ms per frame, as in vscode-pets
  const HOLD = { sitIdle: [180, 420], lie: [260, 520], swipe: [15, 15], idleWithBall: [50, 70], standRight: [150, 300], standLeft: [150, 300] };
  const REST = ['sitIdle', 'lie', 'standRight', 'standLeft'];
  const between = ([a, b]) => a + Math.random() * (b - a);
  const SPRITE = { sitIdle: 'idle', standRight: 'idle', standLeft: 'idle', lie: 'lie', walkRight: 'walk', walkLeft: 'walk',
    runRight: 'walk_fast', runLeft: 'walk_fast', chase: 'run', swipe: 'swipe', idleWithBall: 'with_ball' };
  const GENERIC = {
    sitIdle: ['walkRight', 'runRight', 'lie'], standRight: ['walkRight', 'walkLeft'], standLeft: ['walkRight', 'walkLeft'],
    lie: ['walkRight', 'runRight'], walkRight: ['walkLeft', 'runLeft'], runRight: ['walkLeft', 'runLeft'],
    walkLeft: ['sitIdle', 'lie', 'walkRight', 'runRight'], runLeft: ['sitIdle', 'lie', 'walkRight', 'runRight'],
    idleWithBall: ['walkRight', 'walkLeft', 'runLeft', 'runRight'], swipe: ['sitIdle'],
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} } };
  let MAN = null, bar = null, pets = [], timer = 0, ball = null, cfg = store.get();
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  /* ---------------- styles ---------------- */
  const css = document.createElement('style');
  css.textContent = `
  .petbar { position: absolute; left: 0; right: 0; bottom: -1px; height: 0; pointer-events: none; z-index: 3; }
  .pet { position: absolute; bottom: 0; left: 0; pointer-events: auto; cursor: pointer; will-change: transform; touch-action: none; }
  .pet img { display: block; width: var(--pw); height: var(--pw); object-fit: contain; object-position: bottom center; image-rendering: pixelated;
    transform-origin: 50% 100%; transition: transform .15s; user-select: none; -webkit-user-drag: none; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
  .pet.left img { transform: scaleX(-1); }
  .pet .bubble { position: absolute; bottom: calc(var(--pw) + 6px); left: 50%; transform: translateX(-50%); white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis;
    font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif; color: #F2F4F8; padding: 6px 10px; border-radius: 12px;
    background: rgba(36,41,54,.9); border: 1px solid rgba(255,255,255,.14); box-shadow: 0 8px 20px rgba(0,0,0,.4); animation: petpop .25s cubic-bezier(.32,.72,0,1); pointer-events: none; }
  .pet .bubble.out { animation: petfade .25s ease-in forwards; }
  @keyframes petpop { from { opacity: 0; transform: translate(-50%, 6px) scale(.95); } }
  @keyframes petfade { to { opacity: 0; transform: translate(-50%, -4px); } }
  .petball { position: absolute; bottom: 0; left: 0; width: 12px; height: 12px; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle at 35% 30%, #fff8b0, #FFD60A 45%, #b38f00); box-shadow: 0 2px 4px rgba(0,0,0,.4); }
  .petball.rest { pointer-events: auto; cursor: pointer; width: 13px; height: 13px; transition: box-shadow .2s, filter .2s; }
  .petball.rest::after { content: ""; position: absolute; inset: -14px; }   /* bigger tap target */
  .petball.rest:hover { filter: brightness(1.15); box-shadow: 0 0 0 4px rgba(255,214,10,.18), 0 2px 4px rgba(0,0,0,.4); }
  @media (prefers-reduced-motion: reduce) { .pet img { transition: none; } .pet .bubble { animation: none; } }
  /* settings block: works inside apps that do not define these components */
  .pets-settings .srow2 { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line, rgba(255,255,255,.08)); min-height: 52px; }
  .pets-settings .srow2 .grow { flex: 1; min-width: 0; }
  .pets-settings .ttl { font-size: 14px; font-weight: 550; }
  .pets-settings .sub { font-size: 12.5px; color: var(--sub, rgba(220,226,236,.62)); margin-top: 2px; }
  .pets-settings .form-row { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .pets-settings .sel { height: 38px; border-radius: 11px; border: 1px solid rgba(255,255,255,.10); background: rgba(255,255,255,.05); color: inherit; padding: 0 10px; font: inherit; font-size: 14px; min-width: 0; }
  .pets-settings .sel option { background: #1a1f2a; }
  .pets-settings .switch { -webkit-appearance: none; appearance: none; width: 44px; height: 26px; border-radius: 13px; background: rgba(255,255,255,.14); position: relative; cursor: pointer; flex: none; margin: 0; transition: background-color .25s; }
  .pets-settings .switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .3s cubic-bezier(.32,.72,0,1); }
  .pets-settings .switch:checked { background: #30D158; }
  .pets-settings .switch:checked::after { transform: translateX(18px); }
  @media (max-width: 899px) { .pets-settings .sel { font-size: 16px; height: 42px; } }`;
  document.head.appendChild(css);

  /* ---------------- pet model ---------------- */
  class Pet {
    constructor(spec, idx) {
      this.spec = spec; this.idx = idx;
      this.def = MAN[spec.type];
      this.sprites = new Set((this.def.colors[spec.color] || []));
      this.speed = (this.def.speed ?? 3) * (0.35 + Math.random() * 0.2);   // about half the vscode-pets pace
      this.el = document.createElement('div'); this.el.className = 'pet';
      this.img = document.createElement('img'); this.img.alt = spec.name || spec.type; this.img.draggable = false;
      this.el.appendChild(this.img);
      bar.appendChild(this.el);
      this.w = this.size();
      this.el.style.setProperty('--pw', this.w + 'px');
      this.x = Math.random() * Math.max(0, bar.clientWidth * 0.6 - this.w);
      this.left = false;
      this.go(this.def.start && SPRITE[this.def.start] ? this.def.start : 'sitIdle');
      this.bind();
    }
    size() { const base = matchMedia('(max-width: 899px)').matches ? 38 : 48; const big = (this.def.size || [100, 100])[0] >= 150 ? 1.15 : 1; return Math.round(base * big); }
    has(state) { const s = SPRITE[state]; return !!s && this.sprites.has(s); }
    sprite(state) {
      const s = SPRITE[state];
      if (this.sprites.has(s)) return s;
      const alt = { run: ['walk_fast', 'walk'], walk_fast: ['walk'], lie: ['idle'], with_ball: ['idle'], swipe: ['idle'] }[s] || [];
      for (const a of alt) if (this.sprites.has(a)) return a;
      return this.sprites.has('idle') ? 'idle' : [...this.sprites][0];
    }
    go(state) {
      this.state = state; this.count = 0;
      this.hold = HOLD[state] ? between(HOLD[state]) : 50;
      this.walked = 0; this.walkDist = 50 + Math.random() * 200;
      if (state === 'walkLeft' || state === 'runLeft') this.left = true;
      if (state === 'walkRight' || state === 'runRight' || state === 'sitIdle' || state === 'lie' || state === 'standRight') this.left = state === 'standLeft' ? true : (state.endsWith('Right') ? false : this.left);
      const src = `${BASE}${this.spec.type}/${this.spec.color}_${this.sprite(state)}_8fps.gif`;
      if (!this.img.src.endsWith(src)) this.img.src = src;
    }
    next() {
      const moving = !REST.includes(this.state) && this.state !== 'idleWithBall';
      // after a stroll, usually settle down again
      if (moving && Math.random() < 0.8) { this.go(this.has('lie') && Math.random() < 0.35 ? 'lie' : 'sitIdle'); return; }
      const seq = (this.def.seq && this.def.seq[this.state]) || GENERIC[this.state] || ['sitIdle'];
      let opts = seq.filter(s => this.has(s) && s !== 'chase' && s !== 'swipe');
      if (opts.some(o => o.startsWith('walk')) && Math.random() < 0.75) opts = opts.filter(o => !o.startsWith('run'));
      if (!opts.length) opts = (GENERIC[this.state] || ['sitIdle']).filter(s => this.has(s));
      if (!opts.length) opts = ['sitIdle'];
      if (reduce.matches) opts = ['sitIdle'];
      this.go(rnd(opts));
    }
    frame() {
      const maxX = Math.max(0, bar.clientWidth - this.w);
      const st = this.state;
      this.count++;
      if (st === 'chase') {
        if (!ball || ball.caught) { this.go('sitIdle'); return; }
        const target = ball.x - this.w / 2 + 6;
        const step = Math.max(4, this.speed * 2.6);
        this.left = target < this.x;
        this.x += Math.max(-step, Math.min(step, target - this.x));
        if (Math.abs(target - this.x) < 4 && ball.y < 18) { ball.caught = this; ball.el.remove(); this.say('Got it! ' + (this.def.emoji || '')); if (this.has('idleWithBall')) this.go('idleWithBall'); else { this.go('sitIdle'); setTimeout(() => { ball = null; restBall(); }, 1500); } }
      } else if (st === 'walkRight' || st === 'runRight' || st === 'walkLeft' || st === 'runLeft') {
        const dir = st.endsWith('Right') ? 1 : -1, mult = st.startsWith('run') ? 1.6 : 1;
        if (this.speed > 0 && !reduce.matches) {
          this.x += dir * this.speed * mult; this.walked += this.speed * mult;
          if ((dir > 0 && this.x >= maxX) || (dir < 0 && this.x <= 0)) { this.x = Math.max(0, Math.min(maxX, this.x)); this.next(); }
          else if (this.walked >= this.walkDist * (st.startsWith('run') ? 1.6 : 1)) this.next();
        } else if (this.count > 60) this.next();
      } else if (this.count > this.hold) {
        if (st === 'idleWithBall') { ball = null; restBall(); }
        this.next();
      }
      this.x = Math.max(0, Math.min(maxX, this.x));
      this.el.style.transform = `translateX(${this.x.toFixed(1)}px)`;
      this.el.classList.toggle('left', this.left);
    }
    poke() {
      this.say(`${this.spec.name || this.spec.type} ${this.def.emoji || ''}`);
      if (reduce.matches || this.speed <= 0) return;
      if (REST.includes(this.state) || this.state === 'idleWithBall' || this.state === 'swipe') {
        // get up and head for the side with more room
        const right = this.x < (bar.clientWidth - this.w) / 2;
        const run = this.has('runRight') && Math.random() < 0.3;
        if (this.state === 'idleWithBall') { ball = null; restBall(); }
        this.go(run ? (right ? 'runRight' : 'runLeft') : (right ? 'walkRight' : 'walkLeft'));
        this.walkDist = 120 + Math.random() * 220;
      }
    }
    say(text, ms = 2200) {
      clearTimeout(this.bt);
      let b = this.el.querySelector('.bubble');
      if (!b) { b = document.createElement('div'); b.className = 'bubble'; this.el.appendChild(b); }
      b.classList.remove('out'); b.textContent = text;
      this.bt = setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 260); }, ms);
    }
    bind() {
      let downX = null, startX = 0, moved = false;
      this.el.addEventListener('pointerdown', e => { downX = e.clientX; startX = this.x; moved = false; this.el.setPointerCapture(e.pointerId); });
      this.el.addEventListener('pointermove', e => { if (downX == null) return; const dx = e.clientX - downX; if (Math.abs(dx) > 4) { moved = true; this.x = startX + dx; this.left = dx < 0; if (this.state !== 'sitIdle') this.go('sitIdle'); this.count = 0; } });
      this.el.addEventListener('pointerup', () => { if (downX != null && !moved) this.poke(); downX = null; });
      this.el.addEventListener('dblclick', e => { e.preventDefault(); if (this.def.hello) this.say(this.def.hello, 6000); });
    }
    destroy() { this.el.remove(); }
  }

  /* ---------------- ball ---------------- */
  let restEl = null;
  function restBall() {
    if (!bar) return;
    if (!restEl) {
      restEl = document.createElement('div'); restEl.className = 'petball rest';
      restEl.title = 'Throw the ball'; restEl.setAttribute('role', 'button'); restEl.setAttribute('aria-label', 'Throw the ball for the pets'); restEl.tabIndex = 0;
      restEl.addEventListener('click', throwBall);
      restEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); throwBall(); } });
    }
    restEl.style.transform = 'translate(4px, 0)';
    if (!restEl.isConnected) bar.appendChild(restEl);
  }
  function throwBall() {
    if (!bar || !pets.length || (ball && !ball.caught)) return;
    if (restEl) restEl.remove();
    const el = document.createElement('div'); el.className = 'petball'; bar.appendChild(el);
    ball = { el, x: 4, y: 0, vx: 9 + Math.random() * 9, vy: 9 + Math.random() * 4, caught: null };
    for (const p of pets) if (p.speed > 0 && (p.sprites.has('run') || p.sprites.has('walk_fast') || p.sprites.has('walk'))) { p.go('chase'); p.say(rnd(['!', '!!', 'Ball!', '👀'])); }
  }
  function ballFrame() {
    if (!ball || ball.caught || !ball.el.isConnected) return;
    const W = bar.clientWidth - 20;
    ball.vy -= 1.1; ball.x += ball.vx; ball.y += ball.vy;
    if (ball.y <= 0) { ball.y = 0; ball.vy = Math.abs(ball.vy) * 0.55; if (ball.vy < 1.2) ball.vy = 0; ball.vx *= 0.82; }
    if (ball.x <= 0) { ball.x = 0; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x >= W) { ball.x = W; ball.vx = -Math.abs(ball.vx) * 0.7; }
    ball.el.style.transform = `translate(${ball.x.toFixed(1)}px, ${(-ball.y).toFixed(1)}px)`;
    if (ball.vy === 0 && Math.abs(ball.vx) < 0.2 && !pets.some(p => p.state === 'chase')) { ball.el.remove(); ball = null; restBall(); }
  }

  /* ---------------- loop ---------------- */
  function loop() {
    if (document.hidden) return;
    ballFrame();
    for (const p of pets) {
      if (p.state === 'swipe' && p.count > p.hold) { p.go(p.after && p.after !== 'swipe' ? p.after : 'sitIdle'); continue; }
      p.frame();
    }
    // two pets that bump into each other: one swipes now and then
    for (let i = 0; i < pets.length; i++) for (let j = i + 1; j < pets.length; j++) {
      const a = pets[i], b = pets[j];
      if (Math.abs(a.x - b.x) < 10 && Math.random() < 0.05 && a.has('swipe') && a.state !== 'chase') { a.after = 'sitIdle'; a.go('swipe'); a.left = b.x < a.x; }
    }
  }

  /* ---------------- mount / config ---------------- */
  function defaults() {
    // each app picks its own starter pet: data-default="type:color"
    const [dt, dc] = ((me && me.dataset.default) || 'dog:akita').split(':');
    const d = MAN[dt] && MAN[dt].colors[dc] ? { type: dt, color: dc }
      : MAN.dog ? { type: 'dog', color: 'akita' } : { type: Object.keys(MAN)[0], color: Object.keys(MAN[Object.keys(MAN)[0]].colors)[0] };
    d.name = rnd(MAN[d.type].names || ['Pet']);
    return { on: true, pets: [d] };
  }
  function save() { store.set(cfg); }
  function mount() {
    const host = document.querySelector(HOST);
    if (!host || !MAN) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    if (bar) bar.remove();
    pets.forEach(p => p.destroy()); pets = [];
    clearInterval(timer);
    if (!cfg.on || !cfg.pets.length) return;
    bar = document.createElement('div'); bar.className = 'petbar';
    host.appendChild(bar);
    restEl = null; ball = null; restBall();
    cfg.pets.forEach((s, i) => { if (MAN[s.type] && MAN[s.type].colors[s.color]) pets.push(new Pet(s, i)); });
    timer = setInterval(loop, TICK);
  }
  async function init() {
    try { MAN = await (await fetch(BASE + 'pets.json')).json(); } catch { return; }
    if (!cfg || !Array.isArray(cfg.pets)) { cfg = defaults(); save(); }
    mount();
    addEventListener('resize', () => pets.forEach(p => { p.w = p.size(); p.el.style.setProperty('--pw', p.w + 'px'); }));
  }

  /* ---------------- settings UI (rendered by the host app into any container) ---------------- */
  function label(t) { return t.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); }
  function settings() {
    if (!MAN) return '<div class="nodata">Loading pets…</div>';
    const types = Object.keys(MAN).sort();
    return `<div class="pets-settings"><div class="srow2"><div class="grow"><div class="ttl">Show pets</div><div class="sub">They live on the line under the header. Click one to get it moving, double-click to say hello, drag to move it, and tap the ball at the left end of the line to throw it.</div></div><input type="checkbox" class="switch" data-pets="on" ${cfg.on ? 'checked' : ''}></div>
      ${cfg.pets.map((p, i) => `<div class="srow2"><img src="${BASE}${p.type}/${p.color}_idle_8fps.gif" alt="" style="width:36px;height:36px;object-fit:contain;image-rendering:pixelated"><div class="grow"><div class="ttl">${p.name || label(p.type)}</div><div class="sub">${label(p.type)} · ${label(p.color)}</div></div><button type="button" class="btn danger" data-pets="rm" data-i="${i}">Remove</button></div>`).join('')}
      <div class="form-row"><select class="sel" data-pets="type" style="flex:1">${types.map(t => `<option value="${t}">${(MAN[t].emoji ? MAN[t].emoji + ' ' : '') + label(t)}</option>`).join('')}</select>
        <select class="sel" data-pets="color" style="flex:1">${Object.keys(MAN[types[0]].colors).map(c => `<option value="${c}">${label(c)}</option>`).join('')}</select>
        <button type="button" class="btn primary" data-pets="add">Add pet</button><button type="button" class="btn glassy" data-pets="ball">🎾 Throw ball</button></div></div>`;
  }
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-pets]'); if (!t) return;
    if (t.dataset.pets === 'on') { cfg.on = t.checked; save(); mount(); }
    if (t.dataset.pets === 'type') { const c = t.parentElement.querySelector('[data-pets="color"]'); c.innerHTML = Object.keys(MAN[t.value].colors).map(x => `<option value="${x}">${label(x)}</option>`).join(''); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('button[data-pets]'); if (!t) return;
    const box = t.closest('[data-pets-box]');
    if (t.dataset.pets === 'add') {
      const row = t.parentElement, type = row.querySelector('[data-pets="type"]').value, color = row.querySelector('[data-pets="color"]').value;
      if (cfg.pets.length >= 6) return;
      cfg.pets.push({ type, color, name: rnd(MAN[type].names && MAN[type].names.length ? MAN[type].names : [label(type)]) }); cfg.on = true; save(); mount();
    } else if (t.dataset.pets === 'rm') { cfg.pets.splice(+t.dataset.i, 1); save(); mount(); }
    else if (t.dataset.pets === 'ball') { throwBall(); return; }
    if (box) box.innerHTML = settings();
  });

  window.Pets = { settings, throwBall, mount, list: () => cfg.pets };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
