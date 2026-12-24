/* Desk pets that live on the header divider (sprites and behaviour sequences from vscode-pets).
   Each pet runs its own state machine: sit, lie, walk, run, swipe when poked, chase a thrown ball and sit with it.
   v4 (2026-12-24): hand-drawn animations for the pets in use (Ops/tools/pixel/*_anims.py, listed in pets.json "anims") played as tricks; code-driven extras on top of the sprites (jump, backflip, spin, dance, shake, happy hop,
   eat, nap with Zzz, lift and drop with gravity, celebrate), particles (hearts, notes, crumbs, drops, confetti, emotes),
   pets that meet and nuzzle or play tag, follow-the-cursor, facing the cursor, a mood that petting and treats raise,
   and an action menu: right-click or long-press a pet.
   Config: <script src="pets.js" data-base="pets/" data-host="header.top" data-key="cvp.pets.v1" data-default="fox:red">.
   API: window.Pets.{settings(), throwBall(), mount(), list(), act(i, name)} */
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
    runRight: 'walk_fast', runLeft: 'walk_fast', chase: 'run', swipe: 'swipe', idleWithBall: 'with_ball', act: 'idle', toward: 'walk' };
  // hand-drawn animations (Ops/tools/pixel/*_anims.py): pets.json "anims": {color: {name: [frames, ms]}}
  const ANIM_LABEL = { sleep: ['💤', 'Sleep'], eat: ['🍪', 'Eat'], graze: ['🌿', 'Graze'], jump: ['⤴️', 'Jump'], hop: ['⤴️', 'Hop'],
    dig: ['🕳️', 'Dig'], wag: ['🐾', 'Wag tail'], bow: ['🙇', 'Play bow'], roll: ['🔄', 'Roll over'], hide: ['🐢', 'Hide in shell'],
    flip: ['🙃', 'Flip over'], quack: ['📣', 'Quack'], dabble: ['💦', 'Dabble'], turn: ['↩️', 'Turn around'], wave: ['👋', 'Wave'],
    rear: ['🐎', 'Rear up'], buck: ['💥', 'Buck'] };
  const ANIM_SAY = { quack: ['Quack!', 'QUACK', 'Quack quack'], wag: ['♥', 'Hehe'], wave: ['Hi!', '👋'], rear: ['Neigh!', 'Hyaa!'],
    buck: ['Wheee!', 'Yeehaw'], roll: ['Rub my belly?', 'Wiggle wiggle'], flip: ['Oops!', 'Help me up!'], hide: ['…', 'Nobody home'],
    dig: ['Something down here…', '*dig dig*'], bow: ['Play with me!', 'Wanna play?'], dabble: ['*splash*', 'Blub'], turn: ['Hello there', 'Ta-da'],
    jump: ['Hup!', 'Wheee'], hop: ['Boing!', 'Hop!'] };
  const LOVE = { fox: 'wag', turtle: 'hop', 'rubber-duck': 'quack', panda: 'wave', horse: 'buck' };     // what petting sets off
  const ARC = { jump: 34, hop: 18 };                                                                  // these leave the line
  const GENERIC = {
    sitIdle: ['walkRight', 'runRight', 'lie'], standRight: ['walkRight', 'walkLeft'], standLeft: ['walkRight', 'walkLeft'],
    lie: ['walkRight', 'runRight'], walkRight: ['walkLeft', 'runLeft'], runRight: ['walkLeft', 'runLeft'],
    walkLeft: ['sitIdle', 'lie', 'walkRight', 'runRight'], runLeft: ['sitIdle', 'lie', 'walkRight', 'runRight'],
    idleWithBall: ['walkRight', 'walkLeft', 'runLeft', 'runRight'], swipe: ['sitIdle'],
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} } };
  let MAN = null, bar = null, pets = [], timer = 0, ball = null, cfg = store.get(), cursorX = null, menu = null, lastEmote = Date.now();
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const TREATS = { dog: '🦴', fox: '🍗', panda: '🎋', turtle: '🥬', snail: '🥬', 'rubber-duck': '🍞', chicken: '🌽', cockatiel: '🌻', rat: '🧀', raccoon: '🍪', monkey: '🍌', horse: '🥕', crab: '🐟', snake: '🥚', totoro: '🌰' };

  /* ---------------- styles ---------------- */
  const css = document.createElement('style');
  css.textContent = `
  .petbar { position: absolute; left: 0; right: 0; bottom: -1px; height: 0; pointer-events: none; z-index: 3; }
  .pet { position: absolute; bottom: 0; left: 0; pointer-events: auto; cursor: pointer; will-change: transform; touch-action: none; -webkit-touch-callout: none; user-select: none; }
  .pet .pbody { transform-origin: 50% 100%; will-change: transform; }
  .pet img { display: block; width: var(--pw); height: var(--pw); object-fit: contain; object-position: bottom center; image-rendering: pixelated;
    transform-origin: 50% 100%; transition: transform .15s; user-select: none; -webkit-user-drag: none; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
  .pet.left img { transform: scaleX(-1); }
  .pet.held { cursor: grabbing; }
  .pet .shadow { position: absolute; left: 50%; bottom: -3px; width: calc(var(--pw) * .6); height: 6px; margin-left: calc(var(--pw) * -.3); border-radius: 50%;
    background: radial-gradient(rgba(0,0,0,.38), transparent 70%); pointer-events: none; opacity: 0; transition: opacity .2s; }
  .pet.air .shadow { opacity: 1; }
  .pet .bubble { position: absolute; bottom: calc(var(--pw) + 6px); left: 50%; transform: translateX(-50%); white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis;
    font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif; color: #F2F4F8; padding: 6px 10px; border-radius: 12px;
    background: rgba(36,41,54,.9); border: 1px solid rgba(255,255,255,.14); box-shadow: 0 8px 20px rgba(0,0,0,.4); animation: petpop .25s cubic-bezier(.32,.72,0,1); pointer-events: none; }
  .pet .bubble.out { animation: petfade .25s ease-in forwards; }
  @keyframes petpop { from { opacity: 0; transform: translate(-50%, 6px) scale(.95); } }
  @keyframes petfade { to { opacity: 0; transform: translate(-50%, -4px); } }
  .pfx { position: absolute; left: 50%; bottom: calc(var(--pw) * .6); pointer-events: none; font-size: 14px; line-height: 1; will-change: transform, opacity;
    animation: pfx-rise var(--d, 1.4s) cubic-bezier(.2,.7,.3,1) forwards; text-shadow: 0 1px 3px rgba(0,0,0,.5); }
  .pfx.fall { animation-name: pfx-fall; }
  .pfx.burst { animation-name: pfx-burst; }
  .pfx.conf { width: 5px; height: 8px; border-radius: 1px; }
  @keyframes pfx-rise { 0% { opacity: 0; transform: translate(-50%, 0) scale(.6); } 15% { opacity: 1; transform: translate(calc(-50% + var(--dx, 0px) * .2), -6px) scale(1); }
    100% { opacity: 0; transform: translate(calc(-50% + var(--dx, 0px)), var(--dy, -38px)) scale(.9) rotate(var(--r, 0deg)); } }
  @keyframes pfx-fall { 0% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; transform: translate(calc(-50% + var(--dx, 0px)), 14px) rotate(var(--r, 0deg)); } }
  @keyframes pfx-burst { 0% { opacity: 1; transform: translate(-50%, 0) rotate(0); } 70% { opacity: 1; }
    100% { opacity: 0; transform: translate(calc(-50% + var(--dx, 0px)), calc(var(--dy, -40px) + 30px)) rotate(var(--r, 180deg)); } }
  .pettreat { position: absolute; bottom: 0; left: 0; font-size: 15px; line-height: 1; pointer-events: none; will-change: transform; filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); }
  .petball { position: absolute; bottom: 0; left: 0; width: 12px; height: 12px; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle at 35% 30%, #fff8b0, #FFD60A 45%, #b38f00); box-shadow: 0 2px 4px rgba(0,0,0,.4); }
  .petball.rest { pointer-events: auto; cursor: pointer; width: 13px; height: 13px; transition: box-shadow .2s, filter .2s; }
  .petball.rest::after { content: ""; position: absolute; inset: -14px; }   /* bigger tap target */
  .petball.rest:hover { filter: brightness(1.15); box-shadow: 0 0 0 4px rgba(255,214,10,.18), 0 2px 4px rgba(0,0,0,.4); }
  .petmenu { position: fixed; z-index: 9999; width: 248px; padding: 10px; border-radius: 18px; color: #F2F4F8;
    font: 500 13px/1.3 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif;
    background: rgba(28,32,40,.95); border: 1px solid rgba(255,255,255,.14); box-shadow: 0 18px 48px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.1);
    backdrop-filter: blur(24px) saturate(150%); -webkit-backdrop-filter: blur(24px) saturate(150%);
    transform-origin: var(--ox, 50%) 100%; animation: pm-in .26s cubic-bezier(.32,.72,0,1); }
  .petmenu.out { animation: pm-out .16s ease-in forwards; }
  @keyframes pm-in { from { opacity: 0; transform: translateY(6px) scale(.94); } }
  @keyframes pm-out { to { opacity: 0; transform: translateY(4px) scale(.96); } }
  .petmenu .pm-head { display: flex; align-items: center; gap: 10px; padding: 2px 4px 10px; border-bottom: 1px solid rgba(255,255,255,.08); margin-bottom: 8px; }
  .petmenu .pm-head img { width: 34px; height: 34px; object-fit: contain; image-rendering: pixelated; }
  .petmenu .pm-name { font-weight: 650; font-size: 14px; }
  .petmenu .pm-mood { font-size: 11.5px; color: rgba(220,226,236,.62); margin-top: 3px; display: flex; align-items: center; gap: 6px; }
  .petmenu .pm-mood i { display: block; width: 70px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
  .petmenu .pm-mood b { display: block; height: 100%; border-radius: 3px; background: #30D158; transition: width .4s; }
  .petmenu .pm-sec { font-size: 10.5px; letter-spacing: .07em; text-transform: uppercase; color: rgba(220,226,236,.45); margin: 8px 4px 4px; }
  .petmenu .pm-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .petmenu button { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 6px 8px; border: 0; border-radius: 10px; background: transparent; color: inherit;
    font: inherit; text-align: left; cursor: pointer; transition: background-color .15s; }
  .petmenu button:hover, .petmenu button:focus-visible { background: rgba(255,255,255,.09); outline: none; }
  .petmenu button.on { background: rgba(48,209,88,.16); }
  .petmenu button span:first-child { width: 18px; text-align: center; flex: none; }
  .petmenu .pm-rename { display: flex; gap: 6px; margin-top: 8px; }
  .petmenu input { flex: 1; min-width: 0; height: 32px; border-radius: 9px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.06); color: inherit; padding: 0 10px; font: inherit; font-size: 16px; }
  @media (min-width: 900px) { .petmenu input { font-size: 13px; } }
  @media (prefers-reduced-motion: reduce) { .pet img { transition: none; } .pet .bubble, .pfx, .petmenu { animation: none !important; } .pfx { display: none; } }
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

  /* ---------------- animations: each returns body pose {y, r, sx, sy} for t in 0..1 ---------------- */
  const ease = t => 1 - Math.pow(1 - t, 3);
  const ACTS = {
    jump:      { dur: 9,  pose: t => ({ y: 30 * 4 * t * (1 - t), sx: t < .12 || t > .9 ? 1.12 : .94, sy: t < .12 || t > .9 ? .86 : 1.08 }), say: ['Hup!', '✨'] },
    backflip:  { dur: 13, pose: (t, p) => ({ y: 42 * 4 * t * (1 - t), r: (p.left ? 360 : -360) * ease(Math.min(1, Math.max(0, (t - .08) / .84))), sy: t < .08 || t > .94 ? .85 : 1 }), say: ['Ta-da!', '🤸'] },
    spin:      { dur: 12, pose: t => ({ sx: Math.cos(t * Math.PI * 4), y: 6 * Math.sin(t * Math.PI) }), say: ['Wheee', '🌀'] },
    dance:     { dur: 46, pose: t => ({ y: Math.abs(Math.sin(t * Math.PI * 10)) * 7, r: Math.sin(t * Math.PI * 10) * 9 }), fx: (p, n) => n % 7 === 0 && p.fx(rnd(['♪', '♫', '♬']), { dx: rnd([-22, -12, 12, 22]) }), say: ['♪ ♫', '💃'] },
    shake:     { dur: 14, pose: t => ({ r: Math.sin(t * Math.PI * 14) * 13 * (1 - t), sx: 1 + .06 * Math.sin(t * Math.PI * 14) }), fx: (p, n) => n % 3 === 0 && p.fx('💧', { cls: 'fall', dx: rnd([-18, -10, 10, 18]), size: 10 }) },
    happy:     { dur: 14, pose: t => { const k = (t * 2) % 1; return { y: 12 * 4 * k * (1 - k), sy: k < .15 ? .9 : 1.04 }; }, fx: (p, n) => n % 4 === 1 && p.fx(rnd(['♥', '❤️', '💕']), { dx: rnd([-16, -6, 6, 16]) }) },
    eat:       { dur: 30, pose: t => ({ sy: 1 - .08 * Math.abs(Math.sin(t * Math.PI * 9)), sx: 1 + .05 * Math.abs(Math.sin(t * Math.PI * 9)) }), fx: (p, n) => n % 5 === 0 && p.fx('•', { cls: 'fall', dx: rnd([-12, -6, 6, 12]), size: 9, color: '#d9a25b' }), say: ['Yum!', 'Nom nom', 'Mmm'] },
    stretch:   { dur: 12, pose: t => ({ sx: 1 + .16 * Math.sin(t * Math.PI), sy: 1 - .12 * Math.sin(t * Math.PI) }), say: ['*yawn*', '*stretch*'] },
    land:      { dur: 5,  pose: t => ({ sx: 1 + .18 * (1 - t), sy: 1 - .18 * (1 - t) }) },
    celebrate: { dur: 16, pose: t => ({ y: 34 * 4 * t * (1 - t), r: Math.sin(t * Math.PI * 2) * 12 }), start: p => p.confetti(), say: ['Woohoo!', '🎉', 'Yay!'] },
    wave:      { dur: 14, pose: t => ({ r: Math.sin(t * Math.PI * 6) * 8, y: 4 * Math.sin(t * Math.PI) }), start: p => p.fx('👋', { dy: -30 }) },
    nuzzle:    { dur: 18, pose: t => ({ r: Math.sin(t * Math.PI * 4) * 6, sy: 1 - .04 * Math.sin(t * Math.PI * 4) }), fx: (p, n) => n % 6 === 2 && p.fx('♥', { dx: rnd([-10, 10]) }) },
  };
  const EMOTES = ['?', '!', '♥', '♪', '…', '💭', '✨', '😊'];
  const THOUGHTS = ['Is it snack time?', 'I like it here.', 'What are you reading?', 'Nice weather on this line.', 'Psst… throw the ball.', 'Working hard?', '*sniff sniff*', 'Hmm…'];

  /* ---------------- pet model ---------------- */
  class Pet {
    constructor(spec, idx) {
      this.spec = spec; this.idx = idx;
      if (typeof spec.mood !== 'number') spec.mood = 70;
      this.def = MAN[spec.type];
      this.sprites = new Set((this.def.colors[spec.color] || []));
      this.speed = (this.def.speed ?? 3) * (0.35 + Math.random() * 0.2);   // about half the vscode-pets pace
      this.el = document.createElement('div'); this.el.className = 'pet';
      this.body = document.createElement('div'); this.body.className = 'pbody';
      this.img = document.createElement('img'); this.img.alt = spec.name || spec.type; this.img.draggable = false;
      this.shadow = document.createElement('div'); this.shadow.className = 'shadow';
      this.body.appendChild(this.img); this.el.append(this.shadow, this.body);
      bar.appendChild(this.el);
      this.w = this.size();
      this.el.style.setProperty('--pw', this.w + 'px');
      this.x = Math.random() * Math.max(0, bar.clientWidth * 0.6 - this.w);
      this.y = 0; this.vy = 0; this.left = false; this.act = null; this.napping = false; this.target = null;
      this.anims = (this.def.anims && this.def.anims[spec.color]) || {};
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
    show(spriteName) {
      const src = `${BASE}${this.spec.type}/${this.spec.color}_${spriteName}_8fps.gif`;
      if (!this.img.src.endsWith(src)) this.img.src = src;
    }
    go(state) {
      this.state = state; this.count = 0;
      this.hold = HOLD[state] ? between(HOLD[state]) : 50;
      this.walked = 0; this.walkDist = 50 + Math.random() * 200;
      if (state === 'walkLeft' || state === 'runLeft') this.left = true;
      if (state === 'walkRight' || state === 'runRight' || state === 'sitIdle' || state === 'lie' || state === 'standRight') this.left = state === 'standLeft' ? true : (state.endsWith('Right') ? false : this.left);
      this.show(this.sprite(state));
    }
    hasAnim(n) { return !!this.anims[n] && this.sprites.has(n); }
    /* play a hand-drawn animation once (or `loops` times), then settle */
    anim(name, after = 'sitIdle', loops = 1) {
      if (!this.hasAnim(name)) return false;
      this.napping = false; this.act = null; this.pose({});
      if (this.state === 'idleWithBall') { ball = null; restBall(); }
      const [n, ms] = this.anims[name];
      loops = Math.max(loops, Math.ceil(1400 / (n * ms)));      // short loops (wag, dig) repeat so they read
      this.state = 'anim'; this.count = 0; this.animName = name; this.animAfter = after;
      this.animStart = Date.now(); this.animEnd = this.animStart + n * ms * loops;
      this.img.src = '';                                    // restart the GIF from its first frame
      this.show(name);
      if (ANIM_SAY[name] && Math.random() < .6) this.say(rnd(ANIM_SAY[name]), 1500);
      return true;
    }
    tricks() { return Object.keys(this.anims).filter(n => !['sleep', 'eat', 'graze'].includes(n) && this.hasAnim(n)); }
    /* code-driven animation; after it ends the pet settles */
    play(name, after = 'sitIdle') {
      const a = ACTS[name]; if (!a) return;
      this.napping = false;
      if (reduce.matches) { if (a.say) this.say(rnd(a.say)); return; }
      if (this.state === 'idleWithBall') { ball = null; restBall(); }
      this.state = 'act'; this.count = 0;
      this.show(this.sprite('sitIdle'));
      this.act = { name, n: 0, dur: a.dur, after };
      if (a.start) a.start(this);
      if (a.say && Math.random() < .7) this.say(rnd(a.say), 1600);
    }
    nap() {
      if (reduce.matches) { this.say('Zzz'); }
      this.act = null; this.go(this.has('lie') ? 'lie' : 'sitIdle'); this.napping = true; this.hold = 600 + Math.random() * 400;
      if (this.sprites.has('sleep')) this.show('sleep');
      this.say('Zzz…', 1500);
    }
    wake() { this.napping = false; this.play('stretch'); }
    next() {
      const moving = !REST.includes(this.state) && this.state !== 'idleWithBall';
      // after a stroll, usually settle down again
      if (moving && Math.random() < 0.8) { this.go(this.has('lie') && Math.random() < 0.35 ? 'lie' : 'sitIdle'); return; }
      // now and then a little trick of its own; more naps at night and when the mood is low
      const h = new Date().getHours(), night = h >= 23 || h < 6;
      if (!reduce.matches && Math.random() < (night ? .25 : .06) * (this.spec.mood < 35 ? 1.6 : 1)) { this.nap(); return; }
      if (!reduce.matches && Math.random() < .14 && this.spec.mood > 35) {
        const own = this.tricks();
        if (own.length) { this.anim(rnd(own)); return; }
        this.play(rnd(['jump', 'stretch', 'happy'])); return;
      }
      const seq = (this.def.seq && this.def.seq[this.state]) || GENERIC[this.state] || ['sitIdle'];
      let opts = seq.filter(s => this.has(s) && s !== 'chase' && s !== 'swipe' && SPRITE[s]);
      if (opts.some(o => o.startsWith('walk')) && Math.random() < 0.75) opts = opts.filter(o => !o.startsWith('run'));
      if (!opts.length) opts = (GENERIC[this.state] || ['sitIdle']).filter(s => this.has(s));
      if (!opts.length) opts = ['sitIdle'];
      if (reduce.matches) opts = ['sitIdle'];
      this.go(rnd(opts));
    }
    walkTo(x, say) {
      this.napping = false; this.act = null;
      this.target = Math.max(0, Math.min(bar.clientWidth - this.w, x));
      this.go('toward'); this.state = 'toward';
      this.show(Math.abs(this.target - this.x) > 160 && this.sprites.has('walk_fast') ? 'walk_fast' : this.sprite('walkRight'));
      if (say) this.say(say, 1500);
    }
    pose(p) {
      const y = (p.y || 0) + this.y, r = p.r || 0, sx = p.sx ?? 1, sy = p.sy ?? 1;
      this.body.style.transform = (y || r || sx !== 1 || sy !== 1) ? `translateY(${(-y).toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})` : '';
      this.el.classList.toggle('air', y > 3);
    }
    frame() {
      const maxX = Math.max(0, bar.clientWidth - this.w);
      const st = this.state;
      this.count++;
      if (this.held) { this.pose({ r: Math.sin(Date.now() / 120) * 8 }); this.place(maxX); return; }
      if (this.y > 0 || this.vy) {                       // falling after being dropped
        this.vy -= 2.2; this.y += this.vy;
        if (this.y <= 0) { this.y = 0; this.vy = 0; this.play('land'); this.say(rnd(['Whoa!', 'Again!', 'Phew', '😵‍💫']), 1400); }
        this.pose({ r: this.vy * .6 }); this.place(maxX); return;
      }
      if (st === 'anim') {
        const t = Math.min(1, (Date.now() - this.animStart) / Math.max(1, this.animEnd - this.animStart));
        const arc = ARC[this.animName];
        this.pose(arc && t > .15 && t < .85 ? { y: arc * 4 * ((t - .15) / .7) * (1 - (t - .15) / .7) } : {});
        if (this.animName === 'eat' || this.animName === 'graze') { if (this.count % 6 === 3) this.fx('•', { cls: 'fall', dx: rnd([-10, 10]), size: 9, color: '#d9a25b' }); }
        if (Date.now() >= this.animEnd) { this.pose({}); const a = this.animAfter; this.animName = null; if (a === 'nap') this.nap(); else if (a === 'happy') { this.fx('♥'); this.go('sitIdle'); } else this.go(a); }
        this.place(maxX); return;
      }
      if (st === 'act' && this.act) {
        const a = ACTS[this.act.name], t = Math.min(1, this.act.n / a.dur);
        this.pose(a.pose(t, this));
        if (a.fx) a.fx(this, this.act.n);
        if (++this.act.n > a.dur) { const after = this.act.after; this.act = null; this.pose({}); if (after === 'nap') this.nap(); else this.go(after); }
        this.place(maxX); return;
      }
      if (this.napping) {
        if (this.count % 14 === 0) this.fx(rnd(['z', 'Z', 'z']), { dx: this.left ? -14 : 14, dy: -30, size: 11, color: '#cfe3ff' });
        if (this.count > this.hold) this.wake();
        this.place(maxX); return;
      }
      if (st === 'toward') {
        const step = Math.max(2.5, this.speed * (Math.abs(this.target - this.x) > 160 ? 2.4 : 1.4));
        this.left = this.target < this.x;
        this.x += Math.max(-step, Math.min(step, this.target - this.x));
        if (Math.abs(this.target - this.x) < 3) { this.target = null; this.go('sitIdle'); this.left = cursorX != null ? cursorX < this.x + this.w / 2 : this.left; }
      } else if (st === 'chase') {
        if (!ball || ball.caught) { this.go('sitIdle'); return; }
        const target = ball.x - this.w / 2 + 6;
        const step = Math.max(4, this.speed * 2.6);
        this.left = target < this.x;
        this.x += Math.max(-step, Math.min(step, target - this.x));
        if (Math.abs(target - this.x) < 4 && ball.y < 18) { ball.caught = this; ball.el.remove(); this.say('Got it! ' + (this.def.emoji || '')); this.mood(4); if (this.has('idleWithBall')) this.go('idleWithBall'); else { this.go('sitIdle'); setTimeout(() => { ball = null; restBall(); }, 1500); } }
      } else if (st === 'treat') {
        if (!this.treat || !this.treat.el.isConnected) { this.go('sitIdle'); return; }
        const target = this.treat.x - this.w / 2 + 6;
        const step = Math.max(3, this.speed * 2.2);
        this.left = target < this.x;
        this.x += Math.max(-step, Math.min(step, target - this.x));
        if (Math.abs(target - this.x) < 4 && this.treat.y <= 0) { this.treat.el.remove(); this.treat = null; this.mood(12); if (!this.anim(this.hasAnim('eat') ? 'eat' : 'graze', 'happy', 2)) this.play('eat', Math.random() < .5 ? 'sitIdle' : 'happyAfter'); }
      } else if (st === 'walkRight' || st === 'runRight' || st === 'walkLeft' || st === 'runLeft') {
        const dir = st.endsWith('Right') ? 1 : -1, mult = st.startsWith('run') ? 1.6 : 1;
        if (this.speed > 0 && !reduce.matches) {
          this.x += dir * this.speed * mult; this.walked += this.speed * mult;
          if ((dir > 0 && this.x >= maxX) || (dir < 0 && this.x <= 0)) { this.x = Math.max(0, Math.min(maxX, this.x)); this.next(); }
          else if (this.walked >= this.walkDist * (st.startsWith('run') ? 1.6 : 1)) this.next();
        } else if (this.count > 60) this.next();
      } else if (st === 'happyAfter') {
        this.play('happy');
      } else {
        // resting: follow the cursor if asked, otherwise turn to look at it when it is close
        if (cfg.follow && cursorX != null && REST.includes(st) && Math.abs(cursorX - (this.x + this.w / 2)) > 60 && this.speed > 0) { this.walkTo(cursorX - this.w / 2); return; }
        if (cursorX != null && REST.includes(st) && Math.abs(cursorX - (this.x + this.w / 2)) < 200) this.left = cursorX < this.x + this.w / 2;
        if (this.count > this.hold) {
          if (st === 'idleWithBall') { ball = null; restBall(); }
          this.next();
        }
      }
      this.pose({});
      this.place(maxX);
    }
    place(maxX) {
      this.x = Math.max(0, Math.min(maxX, this.x));
      this.el.style.transform = `translateX(${this.x.toFixed(1)}px)`;
      this.el.classList.toggle('left', this.left);
    }
    poke() {
      if (this.napping) { this.say('Huh? I was napping…'); this.wake(); return; }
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
    mood(d) { this.spec.mood = Math.max(0, Math.min(100, this.spec.mood + d)); save(); }
    feed() {
      if (this.treat) return;
      const el = document.createElement('div'); el.className = 'pettreat'; el.textContent = TREATS[this.spec.type] || '🍪';
      bar.appendChild(el);
      const tx = Math.max(10, Math.min(bar.clientWidth - 20, this.x + this.w / 2 + (this.left ? -1 : 1) * (40 + Math.random() * 60)));
      this.treat = { el, x: tx, y: 70, vy: 0 };
      this.napping = false; this.act = null; this.go('treat'); this.state = 'treat';
      this.show(this.sprites.has('walk_fast') ? 'walk_fast' : this.sprite('walkRight'));
      this.say(rnd(['A treat!', 'For me?', '😋']), 1400);
    }
    pet() {
      this.mood(8);
      if (this.napping) { this.fx('♥'); this.say('*happy snore*', 1600); return; }
      for (let k = 0; k < 3; k++) setTimeout(() => this.fx(rnd(['♥', '❤️', '💕']), { dx: rnd([-14, -4, 6, 14]) }), k * 260);
      if (!this.anim(LOVE[this.spec.type])) this.play('happy');
      this.say(rnd(['Purr…', '♥', 'More please', 'Hehe']), 1600);
    }
    fx(text, o = {}) {
      const s = document.createElement('span'); s.className = 'pfx' + (o.cls ? ' ' + o.cls : '');
      s.textContent = text;
      s.style.setProperty('--dx', (o.dx ?? 0) + 'px'); s.style.setProperty('--dy', (o.dy ?? -38) + 'px');
      s.style.setProperty('--r', (o.r ?? (Math.random() * 40 - 20)) + 'deg'); s.style.setProperty('--d', (o.d ?? 1.4) + 's');
      if (o.size) s.style.fontSize = o.size + 'px'; if (o.color) s.style.color = o.color;
      if (o.bg) { s.textContent = ''; s.classList.add('conf'); s.style.background = o.bg; }
      this.el.appendChild(s);
      setTimeout(() => s.remove(), (o.d ?? 1.4) * 1000 + 100);
    }
    confetti() {
      const cols = ['#FF453A', '#FFD60A', '#30D158', '#64D2FF', '#BF5AF2', '#FF9F0A'];
      for (let i = 0; i < 18; i++) this.fx('', { cls: 'burst', bg: rnd(cols), dx: Math.random() * 120 - 60, dy: -30 - Math.random() * 50, r: Math.random() * 720 - 360, d: 1.1 + Math.random() * .6 });
    }
    say(text, ms = 2200) {
      clearTimeout(this.bt);
      let b = this.el.querySelector('.bubble');
      if (!b) { b = document.createElement('div'); b.className = 'bubble'; this.el.appendChild(b); }
      b.classList.remove('out'); b.textContent = text;
      this.bt = setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 260); }, ms);
    }
    bind() {
      let downX = null, downY = 0, startX = 0, moved = false, lp = 0, opened = false;
      this.el.addEventListener('pointerdown', e => {
        if (e.button === 2) return;
        downX = e.clientX; downY = e.clientY; startX = this.x; moved = false; opened = false; this.el.setPointerCapture(e.pointerId);
        clearTimeout(lp); lp = setTimeout(() => { if (!moved && downX != null) { opened = true; openMenu(this); } }, 480);   // long-press = menu
      });
      this.el.addEventListener('pointermove', e => {
        if (downX == null) return;
        const dx = e.clientX - downX, dy = e.clientY - downY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) { moved = true; clearTimeout(lp); }
        if (!moved) return;
        this.napping = false; this.act = null;
        if (dy < -14 || this.held) {                    // lifted off the line
          if (!this.held) { this.held = true; this.el.classList.add('held'); this.show(this.sprite('sitIdle')); this.say(rnd(['Hey!', 'Whee!', 'Put me down!', '😮']), 1400); }
          this.y = Math.max(0, Math.min(90, -dy)); this.x = startX + dx;
        } else { this.x = startX + dx; this.left = dx < 0; if (this.state !== 'sitIdle') this.go('sitIdle'); this.count = 0; }
      });
      const up = () => {
        clearTimeout(lp);
        if (this.held) { this.held = false; this.el.classList.remove('held'); this.vy = 2; this.go('sitIdle'); }
        else if (downX != null && !moved && !opened) this.poke();
        downX = null;
      };
      this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
      this.el.addEventListener('dblclick', e => { e.preventDefault(); if (this.def.hello) this.say(this.def.hello, 6000); this.play('wave'); });
      this.el.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(lp); openMenu(this); });
    }
    destroy() { this.el.remove(); if (this.treat) this.treat.el.remove(); }
  }

  /* ---------------- action menu (right-click or long-press a pet) ---------------- */
  const CARE = [['pet', '🤚', 'Pet'], ['feed', '🍪', 'Give a treat'], ['ball', '🎾', 'Throw the ball'], ['nap', '💤', 'Nap time']];
  const MOVE = [['come', '📍', 'Come here'], ['follow', '🐾', 'Follow me'], ['all', '🎊', 'Everyone show off']];
  const FALLBACK_TRICKS = [['jump', '⤴️', 'Jump'], ['wave', '👋', 'Wave'], ['dance', '💃', 'Dance'], ['stretch', '🙆', 'Stretch']];
  function menuFor(p) {
    const own = p.tricks().map(n => ['anim:' + n, ...(ANIM_LABEL[n] || ['✨', n])]);
    return [['Care', CARE], ['Tricks', own.length ? own : FALLBACK_TRICKS], ['Move', MOVE]];
  }
  function closeMenu() {
    if (!menu) return;
    const m = menu; menu = null; m.classList.add('out'); setTimeout(() => m.remove(), 170);
  }
  function openMenu(p) {
    closeMenu();
    const m = document.createElement('div'); m.className = 'petmenu'; m.setAttribute('role', 'menu');
    const moodTxt = p.spec.mood > 75 ? 'Very happy' : p.spec.mood > 45 ? 'Content' : p.spec.mood > 20 ? 'A bit bored' : 'Lonely';
    m.innerHTML = `<div class="pm-head"><img src="${BASE}${p.spec.type}/${p.spec.color}_idle_8fps.gif" alt=""><div><div class="pm-name">${(p.spec.name || p.spec.type).replace(/</g, '&lt;')}</div>
      <div class="pm-mood"><i><b style="width:${p.spec.mood}%"></b></i>${moodTxt}</div></div></div>` +
      menuFor(p).map(([sec, items]) => `<div class="pm-sec">${sec}</div><div class="pm-grid">${items.map(([k, ic, l]) => `<button type="button" role="menuitem" data-k="${k}" class="${k === 'follow' && cfg.follow ? 'on' : ''}"><span>${ic}</span><span>${k === 'follow' && cfg.follow ? 'Stop following' : l}</span></button>`).join('')}</div>`).join('') +
      `<div class="pm-rename"><input type="text" maxlength="24" placeholder="Rename" aria-label="Rename this pet" value=""><button type="button" data-k="rename"><span>✏️</span><span>Save</span></button></div>`;
    document.body.appendChild(m);
    const r = p.el.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    let left = Math.min(innerWidth - mw - 8, Math.max(8, r.left + r.width / 2 - mw / 2));
    let top = r.top - mh - 10; if (top < 8) top = Math.min(innerHeight - mh - 8, r.bottom + 10);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.style.setProperty('--ox', Math.max(10, Math.min(mw - 10, r.left + r.width / 2 - left)) + 'px');
    menu = m;
    m.addEventListener('click', e => {
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const k = b.dataset.k;
      if (k === 'rename') { const v = m.querySelector('input').value.trim(); if (v) { p.spec.name = v; p.img.alt = v; save(); p.say(`I'm ${v} now!`); } closeMenu(); return; }
      closeMenu(); doAct(p, k);
    });
    m.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') m.querySelector('[data-k="rename"]').click(); e.stopPropagation(); });
    setTimeout(() => m.querySelector('button').focus({ preventScroll: true }), 30);
  }
  function doAct(p, k) {
    if (k === 'pet') p.pet();
    else if (k === 'feed') p.feed();
    else if (k === 'ball') throwBall();
    else if (k === 'nap') p.nap();
    else if (k === 'come') p.walkTo(cursorX != null ? cursorX - p.w / 2 : bar.clientWidth / 2 - p.w / 2, rnd(['Coming!', 'On my way', '🐾']));
    else if (k === 'follow') { cfg.follow = !cfg.follow; save(); p.say(cfg.follow ? 'I will follow you!' : 'OK, staying here.'); }
    else if (k === 'all') pets.forEach((q, i) => setTimeout(() => { const own = q.tricks(); if (!(own.length && q.anim(rnd(own)))) q.play(rnd(['dance', 'celebrate', 'jump'])); }, i * 260));
    else if (k.startsWith('anim:')) { p.anim(k.slice(5)); p.mood(2); }
    else if (ACTS[k]) { p.play(k); if (k !== 'stretch') p.mood(2); }
  }
  document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target) && !e.target.closest('.pet')) closeMenu(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('scroll', () => closeMenu(), { passive: true });
  addEventListener('pointermove', e => { if (!bar) return; const r = bar.getBoundingClientRect(); cursorX = Math.abs(e.clientY - r.top) < 260 ? e.clientX - r.left : null; }, { passive: true });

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
    for (const p of pets) if (p.speed > 0 && !p.held && (p.sprites.has('run') || p.sprites.has('walk_fast') || p.sprites.has('walk'))) { p.napping = false; p.act = null; p.pose({}); p.go('chase'); p.say(rnd(['!', '!!', 'Ball!', '👀'])); }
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
  function treatFrame() {
    for (const p of pets) {
      const t = p.treat; if (!t || t.y <= 0) continue;
      t.vy -= 1.3; t.y = Math.max(0, t.y + t.vy);
      t.el.style.transform = `translate(${t.x.toFixed(1)}px, ${(-t.y).toFixed(1)}px) rotate(${(t.y * 4).toFixed(0)}deg)`;
    }
  }

  /* ---------------- loop ---------------- */
  function loop() {
    if (document.hidden) return;
    ballFrame(); treatFrame();
    for (const p of pets) {
      if (p.state === 'swipe' && p.count > p.hold) { p.go(p.after && p.after !== 'swipe' ? p.after : 'sitIdle'); continue; }
      p.frame();
    }
    // two pets that meet: swipe, nuzzle, or a short game of tag
    for (let i = 0; i < pets.length; i++) for (let j = i + 1; j < pets.length; j++) {
      const a = pets[i], b = pets[j];
      if (Math.abs(a.x - b.x) > 12 || a.held || b.held || a.state === 'chase' || b.state === 'chase' || a.state === 'act' || b.state === 'act' || Math.random() > .05) continue;
      const roll = Math.random();
      if (roll < .4 && a.has('swipe')) { a.after = 'sitIdle'; a.go('swipe'); a.left = b.x < a.x; }
      else if (roll < .75) { a.left = b.x < a.x; b.left = !a.left; a.play('nuzzle'); b.play('nuzzle'); }
      else if (!reduce.matches && a.speed > 0 && b.speed > 0) { const dir = a.x < bar.clientWidth / 2 ? 1 : -1; a.walkTo(a.x + dir * 180, 'Tag!'); setTimeout(() => b.walkTo(a.target ?? a.x, 'Hey!'), 500); }
    }
    // ambient: an emote or a thought now and then
    if (Date.now() - lastEmote > 45000 + Math.random() * 60000 && pets.length && cfg.emotes !== false) {
      lastEmote = Date.now();
      const p = rnd(pets);
      if (!p.napping && p.state !== 'act' && !p.held) { if (Math.random() < .55) p.fx(rnd(EMOTES), { dy: -34, size: 15 }); else p.say(p.spec.mood < 30 ? 'Play with me?' : rnd(THOUGHTS), 2600); }
    }
    // mood drifts down slowly (about 1 point every 3 minutes)
    if (Math.random() < TICK / 180000) pets.forEach(p => p.mood(-1));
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
    clearInterval(timer); closeMenu();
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
    return `<div class="pets-settings"><div class="srow2"><div class="grow"><div class="ttl">Show pets</div><div class="sub">They live on the line under the header. Click one to get it moving, double-click to wave, drag to move it, lift it up and let go to drop it, and right-click or long-press for the menu: pet, treats, nap, tricks, follow you. Tap the ball at the left end of the line to throw it.</div></div><input type="checkbox" class="switch" data-pets="on" ${cfg.on ? 'checked' : ''}></div>
      <div class="srow2"><div class="grow"><div class="ttl">Follow my cursor</div><div class="sub">Pets walk to wherever your pointer is along the line.</div></div><input type="checkbox" class="switch" data-pets="follow" ${cfg.follow ? 'checked' : ''}></div>
      <div class="srow2"><div class="grow"><div class="ttl">Little emotes and thoughts</div><div class="sub">Now and then a pet shows a ♥, ♪ or a short thought.</div></div><input type="checkbox" class="switch" data-pets="emotes" ${cfg.emotes !== false ? 'checked' : ''}></div>
      ${cfg.pets.map((p, i) => `<div class="srow2"><img src="${BASE}${p.type}/${p.color}_idle_8fps.gif" alt="" style="width:36px;height:36px;object-fit:contain;image-rendering:pixelated"><div class="grow"><div class="ttl">${(p.name || label(p.type)).replace(/</g, '&lt;')}</div><div class="sub">${label(p.type)} · ${label(p.color)} · mood ${Math.round(p.mood ?? 70)}%</div></div><button type="button" class="btn danger" data-pets="rm" data-i="${i}">Remove</button></div>`).join('')}
      <div class="form-row"><select class="sel" data-pets="type" style="flex:1">${types.map(t => `<option value="${t}">${(MAN[t].emoji ? MAN[t].emoji + ' ' : '') + label(t)}</option>`).join('')}</select>
        <select class="sel" data-pets="color" style="flex:1">${Object.keys(MAN[types[0]].colors).map(c => `<option value="${c}">${label(c)}</option>`).join('')}</select>
        <button type="button" class="btn primary" data-pets="add">Add pet</button><button type="button" class="btn glassy" data-pets="ball">🎾 Throw ball</button><button type="button" class="btn glassy" data-pets="party">🎊 Party</button></div></div>`;
  }
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-pets]'); if (!t) return;
    if (t.dataset.pets === 'on') { cfg.on = t.checked; save(); mount(); }
    if (t.dataset.pets === 'follow') { cfg.follow = t.checked; save(); }
    if (t.dataset.pets === 'emotes') { cfg.emotes = t.checked; save(); }
    if (t.dataset.pets === 'type') { const c = t.parentElement.querySelector('[data-pets="color"]'); c.innerHTML = Object.keys(MAN[t.value].colors).map(x => `<option value="${x}">${label(x)}</option>`).join(''); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('button[data-pets]'); if (!t) return;
    const box = t.closest('[data-pets-box]');
    if (t.dataset.pets === 'add') {
      const row = t.parentElement, type = row.querySelector('[data-pets="type"]').value, color = row.querySelector('[data-pets="color"]').value;
      if (cfg.pets.length >= 6) return;
      cfg.pets.push({ type, color, name: rnd(MAN[type].names && MAN[type].names.length ? MAN[type].names : [label(type)]), mood: 70 }); cfg.on = true; save(); mount();
    } else if (t.dataset.pets === 'rm') { cfg.pets.splice(+t.dataset.i, 1); save(); mount(); }
    else if (t.dataset.pets === 'ball') { throwBall(); return; }
    else if (t.dataset.pets === 'party') { doAct(pets[0] || null, 'all'); return; }
    if (box) box.innerHTML = settings();
  });

  window.Pets = { settings, throwBall, mount, list: () => cfg.pets, act: (i, name) => pets[i] && doAct(pets[i], name) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
