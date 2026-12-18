// New script approved by Stephen O'Connell 2026-12-18: two-player co-op (second pad, companion character, shared camera); engine.js is already too large.
// Two-player co-op on one screen. Player 1 is the only learner: every answer, star, rating and save belongs to player 1.
// Player 2 is a companion (Dad or a friend). This file never calls Learn: it moves, tosses, picks up and takes hits, nothing else.
// Player 2 cannot start a dialog, quiz, task, writing desk or exit, and its buttons are ignored in every menu and screen.
// engine.js owns the world (map, entities, flags, shots) and passes what is needed in; see "co-op" in engine.js.
(() => {
  const T = 16;
  const MAX_X = 9 * T, MAX_Y = 6 * T;          // farthest player 2 may stand from player 1 (pixels): both stay on the screen
  const HARD = 2 * T;                          // beyond the box by this much, player 2 is put back beside player 1
  const PULL = 2.4;                            // pixels a frame when player 1 walks off and drags player 2 along
  const SIT_OUT = 300;                         // frames (5 seconds) player 2 sits out at zero hearts
  const LOOKS = [                              // player 2's coat; the one farthest in color from player 1's coat is used
    { coat: '#1f9e8f', trim: '#f2d16b', hat: '#17504a', pants: '#2c3440', skin: '#c98f64' },
    { coat: '#e07a1f', trim: '#fff1c9', hat: '#5a2d0c', pants: '#2c3440', skin: '#c98f64' },
    { coat: '#8a4fd1', trim: '#f2d16b', hat: '#3a1f63', pants: '#2c3440', skin: '#c98f64' }];
  const rgb = h => { const s = String(h || '#000000').replace('#', ''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) || 0); };
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const lookFor = p1 => { const c = (p1 && p1.coat) || '#000000'; return LOOKS.map(l => ({ l, d: dist(l.coat, c) })).sort((a, b) => b.d - a.d)[0].l; };

  const C = { p: null, hit: {}, held: {}, prev: {} };
  const inBox = (p, q) => Math.abs(q.x - p.x) <= MAX_X && Math.abs(q.y - p.y) <= MAX_Y;

  // Called every frame by pollPad with the second controller's state (directions, x, b, start), or null when there is none.
  C.input = now => {
    const n = now || {}; C.hit = {};
    for (const k in n) if (n[k] && !C.prev[k]) C.hit[k] = true;
    C.held = n; C.prev = n;
  };
  C.on = () => !!C.p;
  C.active = () => !!C.p && C.p.out === 0;     // in the world and not sitting out
  C.look = p1 => lookFor(p1);

  // Put player 2 beside player 1 on the first free spot.
  C.place = (P, blocked) => {
    const p = C.p; if (!p) return;
    for (const [dx, dy] of [[18, 0], [-18, 0], [0, 18], [0, -18], [18, 18], [-18, 18], [18, -18], [-18, -18], [30, 0], [-30, 0], [0, 30], [0, -30]])
      if (!blocked(P.x + dx, P.y + dy)) { p.x = P.x + dx; p.y = P.y + dy; return; }
    p.x = P.x; p.y = P.y;
  };
  C.join = (P, blocked, hearts, look) => {
    C.p = { x: P.x, y: P.y, dx: 0, dy: 1, hearts, inv: 0, cool: 0, step: 0, out: 0, look };
    C.place(P, blocked);
  };
  C.leave = () => { C.p = null; };

  // Hit by an enemy: its own hearts, nothing for player 1.
  C.hurt = (env, fromX, fromY, by) => {
    const p = C.p; if (!p || p.out > 0 || p.inv > 0) return;
    p.hearts--; p.inv = env.up('shield');
    if (by && env.has('bounce')) by.stun = 40;
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    for (let i = 0; i < 10; i++) { const nx = p.x + Math.cos(a) * 2, ny = p.y + Math.sin(a) * 2; if (!env.blocked(nx, ny)) { p.x = nx; p.y = ny; } }
    if (p.hearts <= 0) { p.out = SIT_OUT; p.hearts = 0; }
  };

  // One frame of player 2, called from stepPlay. env: { P, blocked, up, has, toss, hasTool, hearts }.
  C.step = env => {
    const p = C.p, P = env.P; if (!p) return;
    if (p.out > 0) {   // sitting out: returns beside player 1 after a few seconds, with full hearts
      if (--p.out === 0) { p.hearts = env.hearts; p.inv = 120; C.place(P, env.blocked); }
      return;
    }
    const h = C.held;
    if (C.hit.b) { C.place(P, env.blocked); }   // Circle: back beside player 1
    let mx = (h.right ? 1 : 0) - (h.left ? 1 : 0), my = (h.down ? 1 : 0) - (h.up ? 1 : 0);
    if (env.aiming && env.aiming(2)) { mx = 0; my = 0; }   // aiming the Catapult Lob: the stick moves the marker (js/arms.js), not player 2
    if (env.hopStep(p)) { mx = my = 0; }   // a Hurdle Step hop moves the player by itself
    else if (mx || my) {
      p.dx = mx; p.dy = my; const sp = env.up('boots') * (mx && my ? .707 : 1) * env.speedAt(p.x, p.y);
      const nx = p.x + mx * sp, ny = p.y + my * sp;
      // Moves that would leave the shared screen are refused; moves back toward player 1 are always allowed.
      const okX = !env.blocked(nx, p.y) && (Math.abs(nx - P.x) <= MAX_X || Math.abs(nx - P.x) < Math.abs(p.x - P.x));
      if (okX) p.x = nx;
      const okY = !env.blocked(p.x, ny) && (Math.abs(ny - P.y) <= MAX_Y || Math.abs(ny - P.y) < Math.abs(p.y - P.y));
      if (okY) p.y = ny;
      env.hurdle(p, mx, my);
      p.step++;
    }
    env.tend(p, P, !(mx || my));   // Medic Satchel: standing still beside player 1 brings back player 1's hearts
    if (p.inv > 0) p.inv--;
    if (p.cool > 0) p.cool--;
    if ((C.hit.x) && p.cool === 0 && env.hasTool) env.toss(p);
    // Player 1 walked away: drag player 2 along; if it cannot follow (a wall), put it back beside player 1.
    if (!inBox(P, p)) {
      const tx = P.x + Math.max(-MAX_X, Math.min(MAX_X, p.x - P.x)), ty = P.y + Math.max(-MAX_Y, Math.min(MAX_Y, p.y - P.y));
      const sx = Math.max(-PULL, Math.min(PULL, tx - p.x)), sy = Math.max(-PULL, Math.min(PULL, ty - p.y));
      if (!env.blocked(p.x + sx, p.y)) p.x += sx;
      if (!env.blocked(p.x, p.y + sy)) p.y += sy;
      if (Math.abs(p.x - P.x) > MAX_X + HARD || Math.abs(p.y - P.y) > MAX_Y + HARD) C.place(P, env.blocked);
    }
  };

  // Where the camera looks: the midpoint, but never more than 4.5 tiles sideways or 3 tiles up or down from player 1,
  // so player 1 is always on the screen however far player 2 is.
  C.focus = P => {
    const p = C.p; if (!p || p.out > 0) return { x: P.x, y: P.y };
    const cl = (v, m) => Math.max(-m, Math.min(m, v));
    return { x: P.x + cl((p.x - P.x) / 2, 4.5 * T), y: P.y + cl((p.y - P.y) / 2, 3 * T) };
  };

  window.Coop = C;
})();
