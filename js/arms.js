// New script approved by Stephen O'Connell 2026-12-18: stylized weapons and enemy hit points (arms); engine.js is already too large.
// Stylized weapons, enemy hit points and the cartoon exit. A weapon is bought at the Workbench (rows `w_*` in learning.js) and
// acts on enemies only: never on a player, a friend, an item, a barrier or a goal. Nothing here calls Learn: engine.js passes
// in what is owned and equipped, so no weapon use can reach an answer, a star, a coin, a rating or the save.
// An enemy at 0 hp plays a 40 frame cartoon exit (state 'out', style spin, confetti, zzz, bubble, bounce or poof) and is removed.
// No blood, no body, no counter, no coins for removals. The story never needs a removal or a purchase.
// Positions are in pixels (16 per tile) and frames (60 per second), as in engine.js.
(() => {
  const T = 16, OUT = 40;
  // kind: how it acts. cool: frames before it can be used again. charges: uses per mission (refilled by Arms.refill).
  const W = {
    w_beanbag:    { name: 'Heavy Beanbag',        kind: 'shot',     dmg: 2, speed: 2.6, life: 37, rad: 4, style: 'spin',     cool: 40,   col: 0xd9a441, size: .26 },
    w_drum:       { name: 'Thunder Drum',         kind: 'ring',     dmg: 1, R: 64, grow: 20, knock: 32, style: 'bounce',       cool: 900 },
    w_confetti:   { name: 'Confetti Launcher',    kind: 'shell',    dmg: 2, speed: 2, life: 56, R: 48, style: 'confetti',      charges: 3, col: 0xff7a9c, size: .22 },
    w_sandbag:    { name: 'Sandbag Drop',         kind: 'drop',     dmg: 3, R: 24, ahead: 64, delay: 90, style: 'bounce',     charges: 2 },
    w_slingshot:  { name: 'Slingshot',            kind: 'shot',     dmg: 1, speed: 5, life: 45, rad: 0, style: 'poof',       cool: 15,   col: 0x6a8cff, size: .11 },
    w_smoke:      { name: 'Dream Smoke Canister', kind: 'canister', dmg: 1, speed: 2, life: 40, R: 32, stay: 300, tick: 30, style: 'zzz', cool: 1200, col: 0xb9a0e8, size: .2 },
    w_net:        { name: 'Net Launcher',         kind: 'netshot',  dmg: 1, speed: 3, life: 35, R: 32, hold: 360, style: 'poof', cool: 720,  col: 0xf2f2f2, size: .16 },
    w_catapult:   { name: 'Catapult Lob',         kind: 'lob',      dmg: 2, R: 32, delay: 60, maxAim: 144, style: 'confetti', charges: 3 },
    w_ricochet:   { name: 'Ricochet Ball',        kind: 'shot',     dmg: 1, speed: 3.2, life: 120, rad: 0, bounce: 4, style: 'spin', cool: 30, col: 0xe0523a, size: .17 },
    w_pad:        { name: 'Bounce Pad',           kind: 'pad',      dmg: 3, arm: 60, trig: 16, style: 'bounce', charges: 2, maxPads: 2 },
    w_hoop:       { name: 'Boomerang Hoop',       kind: 'hoop',     dmg: 1, speed: 3, out: 32, style: 'spin', col: 0x3bc9a0 },
    w_flare:      { name: 'Dazzle Flare',         kind: 'flare',    dmg: 0, speed: 4, life: 32, R: 80, burn: 300, cool: 900, col: 0xfff2a0, size: .14 },
    w_bubble:     { name: 'Time Bubble',          kind: 'bubble',   dmg: 2, R: 48, grow: 30, style: 'bubble', charges: 2 },
  };
  const ORDER = Object.keys(W);
  const mkPl = () => ({ cd: {}, ch: {}, aim: null });
  const A = { W, ORDER, OUT, fx: [], proj: [], parts: [], pl: { 1: mkPl(), 2: mkPl() }, eq: '' };

  const rnd = () => Math.random();
  const PAL = [0xff5a5a, 0xffd24a, 0x5ac8ff, 0x7be07b, 0xc78bff, 0xffffff];
  const dist = (a, x, y) => Math.hypot(a.x - x, a.y - y);
  const facing = p => { const m = Math.hypot(p.dx, p.dy) || 1; return { x: p.dx / m, y: p.dy / m }; };
  // An enemy a weapon can still act on: in the world, not retreating with a flag, not already leaving.
  const alive = (env, e) => e.kind === 'enemy' && env.live(e) && e.state !== 'flee' && e.state !== 'out' && !e.gone;
  const near = (env, x, y, r) => env.ents.filter(e => alive(env, e) && dist(e, x, y) <= r);

  // ---------- state ----------
  A.reset = () => { A.fx = []; A.proj = []; A.parts = []; A.pl = { 1: mkPl(), 2: mkPl() }; };
  // A finished mission, a return to the checkpoint and a level load fill every charge and clear every cooldown.
  A.refill = () => { for (const n of [1, 2]) { A.pl[n].ch = {}; A.pl[n].cd = {}; A.pl[n].aim = null; } };
  A.left = (n, id) => { const w = W[id], c = A.pl[n].ch[id]; return !w ? 0 : !w.charges ? Infinity : c === undefined ? w.charges : c; };
  A.aiming = n => !!A.pl[n].aim;
  A.ready = (n, id) => (A.pl[n].cd[id] || 0) <= 0 && A.left(n, id) > 0;

  // ---------- particles: bits of paper, stars, puffs and sparkles (tile units) ----------
  function bits(x, z, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.2832, sp = (o.sp === undefined ? .04 : o.sp) * (.4 + rnd() * .8), s = o.spread || 0;
      A.parts.push({ x: x + (rnd() - .5) * 2 * s, y, z: z + (rnd() - .5) * 2 * s, vx: Math.cos(a) * sp, vy: (o.up === undefined ? .05 : o.up) * (.5 + rnd()), vz: Math.sin(a) * sp,
        g: o.g === undefined ? .003 : o.g, life: o.life || 40, max: o.life || 40, c: o.pal ? PAL[(rnd() * PAL.length) | 0] : o.c, s: o.s || .08, d: o.d || 0 });
    }
    if (A.parts.length > 160) A.parts.splice(0, A.parts.length - 160);
  }
  function exitBits(e, style) {
    const x = e.x / T, z = e.y / T;
    if (style === 'confetti') bits(x, z, .7, 22, { pal: 1, up: .07, sp: .04, g: .004, life: 45, s: .11 });
    else if (style === 'spin') bits(x, z, .6, 10, { c: 0xffe066, up: .05, sp: .05, g: 0, life: 20, s: .1, d: 32 });
    else if (style === 'zzz') bits(x, z, .8, 8, { c: 0xcdb7ff, up: .02, sp: .01, g: -.0004, life: 40, s: .06 });
    else if (style === 'bubble') bits(x, z, 2, 14, { c: 0xbff1ff, up: .02, sp: .05, g: .001, life: 25, s: .05, d: 34 });
    else if (style === 'bounce') bits(x, z, .7, 8, { c: 0xffd24a, up: .04, sp: .03, g: .002, life: 30, s: .08 });
    else bits(x, z, .6, 10, { c: 0xeeeeee, up: .01, sp: .03, g: 0, life: 30, s: .2 });   // poof
  }

  // ---------- hit points and the cartoon exit ----------
  // One entry for every hurt an enemy takes from a weapon. A dazzled enemy takes double; a netted enemy hit again is removed.
  A.hit = (e, dmg, style, fromX, fromY, by) => {
    if (e.state === 'out' || e.state === 'flee' || e.gone) return false;
    let d = dmg * (e.dazzle > 0 ? 2 : 1);
    if (e.netted > 0 && by !== 'net') d = Math.max(d, e.hp);
    e.hp -= d; e.stun = Math.max(e.stun || 0, 20);
    e.outA = Math.atan2(e.y - fromY, e.x - fromX);
    if (e.hp <= 0) { e.hp = 0; e.state = 'out'; e.style = style; e.t = 0; e.stun = 0; e.netted = e.sleep = e.dazzle = 0; e.kb = null; exitBits(e, style); }
    return true;
  };
  // Called by the enemy loop in engine.js each frame, after e.t++. True means this enemy does nothing else this frame
  // (leaving, held in a net, asleep or dazzled).
  A.hold = e => {
    if (e.state === 'out') { if (e.t >= OUT) e.gone = true; return true; }
    let h = false;
    for (const k of ['netted', 'sleep', 'dazzle']) if (e[k] > 0) { e[k]--; h = true; }
    return h;
  };

  // ---------- area effects ----------
  function flash(x, y, r, col) { A.fx.push({ type: 'flash', x, y, R: r, col, t: 0 }); }
  function burst(env, x, y, w, from) {
    for (const e of near(env, x, y, w.R)) A.hit(e, w.dmg, w.style, x, y);
    flash(x, y, w.R, w.style === 'confetti' ? 0xffd24a : 0xd9c9a0);
    if (w.style === 'confetti') bits(x / T, y / T, .3, 34, { pal: 1, up: .08, sp: .05, g: .004, life: 40, s: .12, spread: w.R / T * .6 });
    else bits(x / T, y / T, .2, 14, { c: 0xd9c9a0, up: .03, sp: .05, g: .002, life: 25, s: .12, spread: w.R / T * .5 });
  }

  // ---------- firing ----------
  function launch(env, n, id, p) {
    const w = W[id], st = A.pl[n], d = facing(p), x = p.x, y = p.y - 4;
    const shot = o => A.proj.push(Object.assign({ n, id, x, y, vx: d.x * w.speed, vy: d.y * w.speed, life: w.life, hit: [], bounce: w.bounce || 0, t: 0 }, o));
    switch (w.kind) {
      case 'shot': case 'shell': case 'netshot': case 'canister': case 'flare': shot({}); break;
      case 'hoop': shot({ k: 0, phase: 0, life: 1e9 }); break;
      case 'ring': A.fx.push({ type: 'ring', n, id, x: p.x, y: p.y, t: 0, hit: [] }); break;
      case 'bubble': A.fx.push({ type: 'bubble', n, id, x: p.x, y: p.y, t: 0, hit: [] }); break;
      case 'drop': A.fx.push({ type: 'drop', n, id, x: p.x + d.x * w.ahead, y: p.y + d.y * w.ahead, t: 0 }); break;
      case 'pad': A.fx.push({ type: 'pad', n, id, x: p.x, y: p.y, t: 0 }); break;
    }
    if (w.charges) st.ch[id] = A.left(n, id) - 1;
    st.cd[id] = w.cool || 0;
  }
  function canFire(n, id) {
    const w = W[id]; if (!w || !A.ready(n, id)) return false;
    if (w.kind === 'hoop' && A.proj.some(s => s.n === n && s.id === id)) return false;                       // ready again when the hoop is back
    if (w.kind === 'pad' && A.fx.filter(f => f.type === 'pad' && f.n === n).length >= w.maxPads) return false;
    return true;
  }
  // One player's weapon input for one frame. pl: { n, p, fire (pressed now), held, mx, my (stick), cycle }.
  function playerStep(env, pl, owned, eq) {
    const n = pl.n, st = A.pl[n], p = pl.p;
    for (const k in st.cd) if (st.cd[k] > 0) st.cd[k]--;
    if (pl.cycle && n === 1 && !st.aim && owned.length > 1) { eq = owned[(owned.indexOf(eq) + 1) % owned.length]; env.setEquipped(eq); A.eq = eq; }
    const w = W[eq]; if (!w) { st.aim = null; return; }
    if (w.kind === 'lob') {
      if (pl.fire && !st.aim && canFire(n, eq)) { const d = facing(p); st.aim = { x: p.x + d.x * 64, y: p.y + d.y * 64 }; }
      if (st.aim) {
        const m = Math.hypot(pl.mx, pl.my) || 1; st.aim.x += pl.mx / m * 1.8; st.aim.y += pl.my / m * 1.8;
        const dx = st.aim.x - p.x, dy = st.aim.y - p.y, r = Math.hypot(dx, dy); if (r > w.maxAim) { st.aim.x = p.x + dx / r * w.maxAim; st.aim.y = p.y + dy / r * w.maxAim; }
        if (!pl.held) {   // released: the bundle goes up and comes down after one second
          A.fx.push({ type: 'lob', n, id: eq, sx: p.x, sy: p.y, x: st.aim.x, y: st.aim.y, t: 0 });
          st.ch[eq] = A.left(n, eq) - 1; st.cd[eq] = w.cool || 0; st.aim = null;
        }
      }
    } else if (pl.fire && canFire(n, eq)) launch(env, n, eq, p);
  }

  // env: { ents, live, solidAt, blocked, up, owned(id), equipped(), setEquipped(id), players: [...] }
  A.step = env => {
    const owned = ORDER.filter(env.owned);
    let eq = env.equipped(); if (!owned.includes(eq)) { eq = owned[0] || ''; if (eq !== env.equipped()) env.setEquipped(eq); }
    A.eq = eq;
    for (const pl of env.players) playerStep(env, pl, owned, eq);
    eq = A.eq;
    stepProj(env); stepFx(env);
    for (const e of env.ents) if (e.kb && e.kb.n > 0) {   // thrown back by the drum: a straight slide, stopped by walls
      e.kb.n--; const nx = e.x + e.kb.vx, ny = e.y + e.kb.vy;
      if (!env.blocked(nx, e.y)) e.x = nx; if (!env.blocked(e.x, ny)) e.y = ny;
    }
    if (A.parts.length) {
      for (const q of A.parts) { if (q.d > 0) { q.d--; continue; } q.x += q.vx; q.y += q.vy; q.z += q.vz; q.vy -= q.g; if (q.y < 0) { q.y = 0; q.vy = 0; q.vx *= .8; q.vz *= .8; } q.life--; }
      A.parts = A.parts.filter(q => q.life > 0);
    }
  };

  function stepProj(env) {
    for (const s of A.proj) {
      const w = W[s.id]; s.t++;
      if (s.id === 'w_hoop') {   // out and back along one path; each enemy is hit once on the way out and once on the way back
        s.x += s.vx; s.y += s.vy; s.k += s.phase ? -1 : 1;
        const wall = env.solidAt(s.x, s.y);
        if (wall) { s.x -= s.vx; s.y -= s.vy; s.k += s.phase ? 1 : -1; }
        if (!s.phase && (wall || s.k >= w.out)) { s.phase = 1; s.vx = -s.vx; s.vy = -s.vy; s.hit = []; }
        else if (s.phase && s.k <= 0) s.life = 0;
      } else {
        s.x += s.vx; s.y += s.vy; s.life--;
        if (env.solidAt(s.x, s.y)) {
          if (s.bounce > 0) { s.bounce--; s.x -= s.vx; s.y -= s.vy; if (env.solidAt(s.x + s.vx, s.y)) s.vx = -s.vx; else s.vy = -s.vy; }
          else { s.x -= s.vx; s.y -= s.vy; s.life = 0; }
        }
      }
      if (s.life > 0 && (w.kind === 'shot' || w.kind === 'hoop' || w.kind === 'shell' || w.kind === 'netshot')) {
        const r = env.up('wide') + (w.rad || 0);
        for (const e of env.ents) {
          if (!alive(env, e) || s.hit.includes(e) || dist(e, s.x, s.y) >= r) continue;
          s.hit.push(e);
          if (w.kind === 'shot' || w.kind === 'hoop') A.hit(e, w.dmg, w.style, s.x - s.vx, s.y - s.vy);
          if (w.kind !== 'hoop' && s.id !== 'w_ricochet') s.life = 0;
          if (w.kind === 'shell' || w.kind === 'netshot') { s.life = 0; break; }
        }
      }
      if (s.life <= 0) {   // end of flight
        if (w.kind === 'shell') burst(env, s.x, s.y, w);
        else if (w.kind === 'netshot') {
          for (const e of near(env, s.x, s.y, w.R)) { A.hit(e, w.dmg, w.style, s.x, s.y, 'net'); if (e.state !== 'out') e.netted = w.hold; }
          A.fx.push({ type: 'net', x: s.x, y: s.y, R: w.R, t: 0 });
        } else if (w.kind === 'canister') A.fx.push({ type: 'cloud', x: s.x, y: s.y, R: w.R, t: 0, id: s.id });
        else if (w.kind === 'flare') A.fx.push({ type: 'flare', x: s.x, y: s.y, R: w.R, t: 0, id: s.id });
      }
    }
    A.proj = A.proj.filter(s => s.life > 0);
  }

  function stepFx(env) {
    for (const f of A.fx) {
      f.t++; const w = W[f.id];
      if (f.type === 'ring') {
        const r = w.R * Math.min(1, f.t / w.grow);
        for (const e of near(env, f.x, f.y, r)) if (!f.hit.includes(e)) {
          f.hit.push(e); A.hit(e, w.dmg, w.style, f.x, f.y);
          if (e.state !== 'out') { const a = Math.atan2(e.y - f.y, e.x - f.x), k = 12; e.kb = { vx: Math.cos(a) * w.knock / k, vy: Math.sin(a) * w.knock / k, n: k }; }
        }
        f.R = r; if (f.t >= w.grow + 4) f.done = true;
      } else if (f.type === 'bubble') {
        const r = w.R * Math.min(1, f.t / w.grow);
        for (const e of near(env, f.x, f.y, r)) if (!f.hit.includes(e)) { f.hit.push(e); A.hit(e, e.hp <= 3 ? e.hp : w.dmg, w.style, f.x, f.y); }
        f.R = r; if (f.t >= w.grow + 10) f.done = true;
      } else if (f.type === 'lob' || f.type === 'drop') {
        if (f.t >= w.delay) { burst(env, f.x, f.y, w); f.done = true; }
      } else if (f.type === 'cloud') {
        for (const e of near(env, f.x, f.y, f.R)) { e.sleep = 40; if (f.t % w.tick === w.tick - 1) A.hit(e, w.dmg, w.style, f.x, f.y); }
        if (f.t % 20 === 0) bits(f.x / T, f.y / T, .5, 2, { c: 0xcdb7ff, up: .015, sp: .01, g: -.0003, life: 40, s: .07, spread: f.R / T * .7 });
        if (f.t >= w.stay) f.done = true;
      } else if (f.type === 'pad') {
        if (f.t >= w.arm) { const e = near(env, f.x, f.y, w.trig)[0]; if (e) { A.hit(e, w.dmg, w.style, f.x, f.y); f.done = true; } }
      } else if (f.type === 'flare') {
        for (const e of near(env, f.x, f.y, f.R)) e.dazzle = Math.max(e.dazzle || 0, w.burn - f.t);
        if (f.t >= w.burn) f.done = true;
      } else if (f.type === 'flash') { if (f.t >= 12) f.done = true; }
      else if (f.type === 'net') { if (f.t >= 40) f.done = true; }
    }
    A.fx = A.fx.filter(f => !f.done);
  }

  // ---------- HUD text ----------
  const pips = (n, id) => { const w = W[id], c = A.left(n, id); return '●'.repeat(c) + '○'.repeat(w.charges - c); };
  const one = (n, id) => { const w = W[id]; return w.charges ? pips(n, id) : A.ready(n, id) && !(w.kind === 'hoop' && A.proj.some(s => s.n === n)) ? 'ready' : Math.ceil((A.pl[n].cd[id] || 0) / 60) + 's'; };
  A.hud = (owned, eq, twoPlayers) => {
    if (!owned.length || !W[eq]) return '';
    return '▲ ' + W[eq].name + '  ' + one(1, eq) + (twoPlayers ? '   P2 ' + one(2, eq) : '') + (owned.length > 1 ? '   R1 next' : '');
  };

  // ---------- drawing (called by render3d.js once a frame; keeps its own pools in the scene) ----------
  const D = { scene: null };
  function mk(THREE, scene) {
    D.scene = scene; D.THREE = THREE;
    const mat = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
    const pool = (n, geo, flat) => { const a = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat(0xffffff)); if (flat) m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); a.push(m); } return a; };
    D.rings = pool(22, new THREE.RingGeometry(.9, 1, 40), true); D.discs = pool(14, new THREE.CircleGeometry(1, 32), true);
    D.balls = pool(16, new THREE.SphereGeometry(1, 14, 10)); D.boxes = pool(10, new THREE.BoxGeometry(1, 1, 1));
    D.parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 160);
    D.parts.frustumCulled = false; D.parts.count = 160; scene.add(D.parts);
    D.dummy = new THREE.Object3D(); D.col = new THREE.Color(0xffffff);
    for (let i = 0; i < 160; i++) { D.dummy.scale.set(0, 0, 0); D.dummy.updateMatrix(); D.parts.setMatrixAt(i, D.dummy.matrix); D.parts.setColorAt(i, D.col); }   // colors set once so the shader is not rebuilt at the first burst
    D.zz = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    if (g) { g.font = 'bold 40px Verdana, sans-serif'; g.fillStyle = '#e9ddff'; g.strokeStyle = '#6a4aa8'; g.lineWidth = 5; g.strokeText('Zz', 8, 46); g.fillText('Zz', 8, 46); }
    const tex = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); sp.scale.set(.55, .55, 1); sp.visible = false; scene.add(sp); D.zz.push(sp); }
  }
  A.draw = (THREE, scene, st) => {
    if (!scene) return;
    if (D.scene !== scene) mk(THREE, scene);
    const use = { ring: 0, disc: 0, ball: 0, box: 0, zz: 0 };
    const put = (kind, pool, x, y, z, sx, sy, sz, col, op) => {
      const m = pool[use[kind]++]; if (!m) return null;
      m.visible = true; m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.material.color.setHex(col); m.material.opacity = op; return m;
    };
    const ring = (x, z, r, col, op, y) => put('ring', D.rings, x / T, y || .06, z / T, r / T, r / T, r / T, col, op);
    const disc = (x, z, r, col, op) => put('disc', D.discs, x / T, .05, z / T, r / T, r / T, r / T, col, op);
    const ball = (x, y, z, r, col, op, sy) => put('ball', D.balls, x, y, z, r, r * (sy || 1), r, col, op);
    const sleepZ = (x, y, z) => { const sp = D.zz[use.zz++]; if (sp) { sp.visible = true; sp.position.set(x, y, z); } };
    const t = (st.frame || 0) / 60;
    for (const s of A.proj) {
      const w = W[s.id];
      if (s.id === 'w_hoop') { const m = ring(s.x, s.y, 6, w.col, 1, .6); if (m) { m.rotation.x = -Math.PI / 2 + Math.sin(t * 14) * .5; m.rotation.y = t * 9; } ball(s.x / T, .6, s.y / T, .06, w.col, .9); }
      else if (w.kind === 'canister') { const m = put('box', D.boxes, s.x / T, .25, s.y / T + .25, .3, .22, .22, w.col, 1); if (m) m.rotation.y = t * 8; }
      else ball(s.x / T, .6, s.y / T + .25, w.size, w.col, 1);
    }
    for (const f of A.fx) {
      const w = W[f.id], u = w && w.delay ? f.t / w.delay : 0;
      if (f.type === 'ring') { ring(f.x, f.y, f.R, 0xe8d3a0, .85 * (1 - Math.max(0, f.t - w.grow) / 4), .08); disc(f.x, f.y, f.R, 0xe8d3a0, .18); }
      else if (f.type === 'bubble') { const op = .3 * (1 - Math.max(0, f.t - w.grow) / 10); ball(f.x / T, .5, f.y / T, f.R / T, 0x9fe8ff, op, .55); ring(f.x, f.y, f.R, 0xffffff, op * 2); }
      else if (f.type === 'lob') {
        ring(f.x, f.y, w.R * (.9 + .1 * Math.sin(t * 12)), 0xffd24a, .9); disc(f.x, f.y, w.R * u, 0xffd24a, .25);
        put('box', D.boxes, (f.sx + (f.x - f.sx) * u) / T, .5 + Math.sin(Math.PI * u) * 4, (f.sy + (f.y - f.sy) * u) / T, .3, .3, .3, 0xff7a9c, 1);
      } else if (f.type === 'drop') {
        ring(f.x, f.y, w.R, 0xffd24a, .9); disc(f.x, f.y, w.R * Math.min(1, u * 1.2), 0x222222, .35);
        const fall = Math.max(0, (f.t - (w.delay - 24)) / 24); put('box', D.boxes, f.x / T, .25 + (1 - fall) * 9, f.y / T, .7, .4, .5, 0xb8a67a, 1);
      } else if (f.type === 'cloud') { const k = Math.min(1, f.t / 12) * Math.min(1, (w.stay - f.t) / 30); ball(f.x / T, .35, f.y / T, f.R / T * Math.max(.05, k), 0xb9a0e8, .5, .55); ring(f.x, f.y, f.R * Math.max(.05, k), 0xe6dcff, .6); }
      else if (f.type === 'net') { const k = 1 - f.t / 40; ring(f.x, f.y, f.R, 0xffffff, k); ring(f.x, f.y, f.R * .6, 0xffffff, k); disc(f.x, f.y, f.R, 0xffffff, .2 * k); }
      else if (f.type === 'pad') { const armed = f.t >= w.arm; put('box', D.boxes, f.x / T, .06, f.y / T, .55, .1, .55, armed ? 0x7be07b : 0xffd24a, 1); ring(f.x, f.y, w.trig, armed ? 0x7be07b : 0xffd24a, .5); }
      else if (f.type === 'flare') { const k = Math.min(1, (w.burn - f.t) / 40); ball(f.x / T, .5, f.y / T, .22 + Math.sin(t * 20) * .04, 0xfff2a0, 1); disc(f.x, f.y, f.R, 0xfff2a0, .16 * k); ring(f.x, f.y, f.R, 0xfff2a0, .5 * k); }
      else if (f.type === 'flash') { const k = f.t / 12; disc(f.x, f.y, f.R * (.5 + .5 * k), f.col, .5 * (1 - k)); }
    }
    for (const n of [1, 2]) { const a = A.pl[n].aim; if (a) { const w = W[A.eq]; const c = n === 1 ? 0xffd24a : 0x8fe0d2; ring(a.x, a.y, w.R * (.9 + .1 * Math.sin(t * 12)), c, .95); disc(a.x, a.y, w.R, c, .22); } }
    for (const e of st.ents) {
      if (e.kind !== 'enemy') continue;
      const x = e.x / T, z = e.y / T;
      if (e.netted > 0) { ring(e.x, e.y, 9, 0xffffff, .95, .12); ring(e.x, e.y, 5, 0xffffff, .8, .12); }
      if (e.sleep > 0 && e.state !== 'out') sleepZ(x + .25, 1.6 + Math.sin(t * 3 + x) * .08, z);
      if (e.dazzle > 0) { const m = ring(e.x, e.y, 6, 0xfff2a0, .9, 1.5); if (m) m.rotation.z = t * 6; }
      if (e.state !== 'out') continue;
      const u = e.t / OUT;
      if (e.style === 'bubble' && e.t < 34) ball(x, .55 + u * 2.2, z, .5, 0x9fe8ff, .35);
      else if (e.style === 'poof' && e.t < 36) ball(x, .4, z, .12 + Math.min(1, e.t / 8) * .6 * (1 - Math.max(0, e.t - 12) / 24), 0xeeeeee, .85, .8);
      else if (e.style === 'zzz' && e.t > 8) sleepZ(x, 1 + (e.t - 8) * .05, z);
    }
    for (let i = use.ring; i < D.rings.length; i++) D.rings[i].visible = false;
    for (let i = use.disc; i < D.discs.length; i++) D.discs[i].visible = false;
    for (let i = use.ball; i < D.balls.length; i++) D.balls[i].visible = false;
    for (let i = use.box; i < D.boxes.length; i++) D.boxes[i].visible = false;
    for (let i = use.zz; i < D.zz.length; i++) D.zz[i].visible = false;
    // paper, stars, puffs and sparkles: one instanced mesh
    const d = D.dummy, n = Math.min(160, A.parts.length);
    if (n || D.hadParts) {
      for (let i = 0; i < 160; i++) {
        const q = i < n ? A.parts[i] : null, on = q && q.d <= 0, fade = q ? Math.min(1, q.life / (q.max * .4)) : 0;
        d.position.set(q ? q.x : 0, q ? q.y : -9, q ? q.z : 0); const s = on ? q.s * fade : 0; d.scale.set(s, s, s); d.rotation.set(0, q ? q.life * .3 : 0, 0); d.updateMatrix();
        D.parts.setMatrixAt(i, d.matrix); if (q) D.parts.setColorAt(i, D.col.setHex(q.c));
      }
      D.parts.instanceMatrix.needsUpdate = true; if (D.parts.instanceColor) D.parts.instanceColor.needsUpdate = true; D.hadParts = n > 0;
    }
  };
  // render3d.js calls this for an enemy after animating it: the scale, spin and lift of the cartoon exit, and a sleeper's tilt.
  A.pose = (e, m) => {
    if (e.state !== 'out') {
      if (e._p || e.sleep > 0) { const tilt = e.sleep > 0; m.rotation.x = tilt ? .5 : 0; m.scale.set(1, tilt ? .9 : 1, 1); if (tilt) m.position.y = 0; e._p = tilt; }
      return;
    }
    e._p = true; const t = e.t, k = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    m.visible = true; m.scale.set(1, 1, 1); m.rotation.x = 0;
    switch (e.style) {
      case 'spin': { const s = 1 - k(20, 34); m.rotation.y = t * .37; m.scale.set(s, s, s); if (t >= 34) m.visible = false; break; }
      case 'confetti': { const s = 1 - k(0, 6); m.scale.set(s, s, s); if (t >= 6) m.visible = false; break; }
      case 'zzz': { const c = k(0, 10), s = 1 - k(24, 40); m.scale.set((1 + .2 * c) * s, (1 - .4 * c) * s, (1 + .2 * c) * s); m.position.y = Math.max(0, t - 10) * .05; break; }
      case 'bubble': { m.position.y = (.1 + t * .055); const s = t >= 34 ? 0 : 1; m.scale.set(s, s, s); if (t >= 34) m.visible = false; break; }
      case 'bounce': { const a = e.outA || 0, d = t * .13; m.position.x += Math.cos(a) * d; m.position.z += Math.sin(a) * d; m.position.y = Math.max(0, t * .36 - .0095 * t * t);
        m.rotation.x = t * .5; m.rotation.y = t * .3; const s = 1 - k(28, 40); m.scale.set(s, s, s); if (t >= 40) m.visible = false; break; }
      default: if (t >= 8) m.visible = false;   // poof: a cloud covers the enemy and clears
    }
  };
  window.Arms = A;
})();
