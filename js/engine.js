// Adventure engine: input, tile world logic, characters, stylized action, dialogue, quiz, menus.
// Drawing is in render3d.js.
// Levels are data (see data/level_*.js). Text UI is HTML so it stays sharp on a TV.
(() => {
  const W = 480, H = 270, T = 16;
  const $ = id => document.getElementById(id);

  // ---------- input: PlayStation controller (standard mapping) and keyboard ----------
  const keys = {}, pressed = {};
  let pad = {}, padPrev = {};
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Enter: 'a', Space: 'a', KeyJ: 'x', KeyK: 'b', KeyL: 'gear', KeyG: 'cyc', KeyI: 'fire', KeyO: 'cycle', PageUp: 'sup', PageDown: 'sdn', Escape: 'start', KeyP: 'start',
    Digit1: 'n1', Digit2: 'n2', Digit3: 'n3', Digit4: 'n4', Numpad1: 'n1', Numpad2: 'n2', Numpad3: 'n3', Numpad4: 'n4' };
  let secret = '', comboT = 0;
  addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;   // typing a letter on the parent screen
    // Dad's Dispatch, one letter open: Space records or stops, Enter keeps the take, Backspace redoes it, P plays it.
    if (mode === 'menu' && M.view === 'dadone' && DX_KEYS.includes(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey) { if (!e.repeat) pressed['raw' + e.code] = true; e.preventDefault(); return; }
    // Parent screen: hold Shift and type P A R E N T (see LEVEL_FORMAT.md). Shifted letters do nothing else in the game.
    if (e.shiftKey && /^Key[A-Z]$/.test(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      secret = (secret + e.code[3]).slice(-6); if (secret === 'PARENT') { secret = ''; pressed.parent = true; }
      e.preventDefault(); return;
    }
    if (e.code === 'KeyF') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;   // leave system shortcuts alone (macOS sends no keyup for keys released under Cmd)
    const k = KEYMAP[e.code]; if (!k) return;
    if (!e.repeat) pressed[k] = true; keys[k] = true; e.preventDefault();
  });
  addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  function pollPad() {
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected), p = pads[0];   // first connected pad = player 1, second = player 2 (co-op)
    const now = {};
    if (p) {
      const b = i => p.buttons[i] && p.buttons[i].pressed, ax = p.axes;
      now.up = b(12) || ax[1] < -.5; now.down = b(13) || ax[1] > .5; now.left = b(14) || ax[0] < -.5; now.right = b(15) || ax[0] > .5;
      now.a = b(0); now.b = b(1); now.x = b(2) || b(7); now.fire = b(3); now.cycle = b(5); now.start = b(9); now.gear = b(4); now.cyc = b(11); now.sup = ax[3] < -.4 || b(6); now.sdn = ax[3] > .4;   // L1 uses gear, R3 changes it. Cross, Circle, Square and R2 toss, Triangle fires the weapon, R1 changes it, Options
      // Parent screen: hold L1 + R1 + Share (Create) together for two seconds.
      if (b(4) && b(5) && b(8)) { if (++comboT === 120) pressed.parent = true; } else comboT = 0;
    }
    for (const k in now) if (now[k] && !padPrev[k]) pressed[k] = true;
    pad = padPrev = now;
    if (window.Coop) {   // the second pad feeds player 2 only; it never reaches pressed, so menus, dialogs, quizzes and tasks ignore it
      const q = pads[1], b2 = i => q && q.buttons[i] && q.buttons[i].pressed, n2 = {};
      if (q) { const ax = q.axes; n2.up = b2(12) || ax[1] < -.5; n2.down = b2(13) || ax[1] > .5; n2.left = b2(14) || ax[0] < -.5; n2.right = b2(15) || ax[0] > .5;
        n2.x = b2(2) || b2(7); n2.fire = b2(3); n2.b = b2(1); n2.start = b2(9); n2.gear = b2(4); }   // Square and R2 toss, Triangle fires the party's weapon (as for player 1); Circle returns to player 1; Options joins or leaves
      window.Coop.input(q ? n2 : null);
    }
  }
  const down = k => keys[k] || pad[k], hit = k => pressed[k];
  // Upgrades and badges (tables in learning.js): up('reach') is the number in use now, has('twin') whether a badge is unlocked.
  const up = id => Learn.up(id), has = id => Learn.hasBadge(id);

  const SOLID = new Set(['~', 'T', '#', 'F', 'A', 'H', 'R', 'C', 'S', 'J']);
  let frame = 0;

  // ---------- world ----------
  let mode = 'menu', L = null, map = [], ents = [], shots = [], flags = {}, P = null, cam = { x: 0, y: 0 };
  // A level with `rounds` (the Archive Trials) opens its Examiners a round at a time: round 1 at once, then one more for each story chapter finished.
  // Each round is one math and one reading Trial. rounds: [[entity letters], ...]; an Examiner outside the open rounds is not in the world.
  const roundsOpen = () => !L || !L.rounds ? 99 : Math.min(L.rounds.length, 1 + window.LEVELS.filter(l => !l.rounds && l.id !== 'training_camp' && Learn.levelDone(l.id)).length);
  const roundOf = letter => L && L.rounds ? L.rounds.findIndex(r => r.includes(letter)) : -1;
  const closedRound = e => L && L.rounds && roundOf(e.id) >= roundsOpen();
  const goalClosed = gl => { if (!L.rounds) return false; const k = Object.keys(L.ents).find(c => L.ents[c].flag === gl.flag); return k !== undefined && roundOf(k) >= roundsOpen(); };
  const goalsOpen = () => L.goals.filter(gl => !flags[gl.flag] && !goalClosed(gl));
  const live = e => (!e.appears || flags[e.appears]) && !closedRound(e);   // an entity with `appears` stays out of the world until that flag is set
  const tileAt = (tx, ty) => (map[ty] && map[ty][tx]) || '#';
  function solidAt(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (SOLID.has(tileAt(tx, ty))) return true;
    return ents.some(e => e.kind === 'barrier' && live(e) && !flags[e.requires] && !e.open && e.tx === tx && e.ty === ty);
  }
  const blocked = (x, y) => solidAt(x - 4, y - 2) || solidAt(x + 4, y - 2) || solidAt(x - 4, y + 6) || solidAt(x + 4, y + 6);

  // ---------- tools, terrain and gear (the non-weapon catalog in learning.js; fields in LEVEL_FORMAT.md, "Terrain and tool barriers") ----------
  // Nothing here touches a question, a goal, the save or the ratings. Player 2 uses the same rules through coopEnv.
  // Slowing terrain: the level's `slow` table maps a tile letter to a speed multiplier. Winter Boots cancel mud (M) and snow (w).
  function slowAt(x, y) {
    const t = L && L.slow; if (!t) return 1;
    const ch = tileAt(Math.floor(x / T), Math.floor(y / T)), m = t[ch];
    return !m || ((ch === 'M' || ch === 'w') && up('wboots')) ? 1 : m;
  }
  // Hurdle Step: pushing into a fence, a row of sandbags or a crate hops it when the tile beyond is open. Tiles only, never a barrier.
  function hurdle(p, mx, my) {
    if (!up('hurdle') || p.hop || !(mx || my) || (mx && my) || !blocked(p.x + mx * 2, p.y + my * 2)) return false;
    const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T), bx = (tx + 2 * mx) * T + 8, by = (ty + 2 * my) * T + 8;
    if (!'FSC'.includes(tileAt(tx + mx, ty + my)) || blocked(bx, by)) return false;
    p.hop = { x0: p.x, y0: p.y, x1: bx, y1: by, t: 0 }; return true;
  }
  function hopStep(p) {   // true while a hop is under way
    const h = p.hop; if (!h) return false;
    h.t++; const k = Math.min(1, h.t / 14); p.x = h.x0 + (h.x1 - h.x0) * k; p.y = h.y0 + (h.y1 - h.y0) * k; p.step++;
    if (k >= 1) p.hop = null;
    return true;
  }
  // Medic Satchel: standing still within two tiles of the partner brings back one of the partner's hearts every three seconds.
  function tendPartner(p, q, still) {
    if (!up('medic') || !still || !q || q.out > 0 || q.hearts >= up('heart') || Math.hypot(p.x - q.x, p.y - q.y) > 32) { p.tend = 0; return; }
    p.tend = (p.tend | 0) + 1; if (p.tend >= 180) { p.tend = 0; q.hearts++; }
  }
  // Scout's Colors and Pulse Colors (looks only). Settings 'look' and 'pulse' hold the choice; 0 is the chapter's own coat and the gold pulse.
  const COATS = [['Red', '#b3262b', '#f2efe6', '#3a1010'], ['Blue', '#24407a', '#e8d9a8', '#1a2236'], ['Green', '#2f6f3a', '#e8d9a8', '#16301c'], ['Purple', '#6a3ca8', '#f2d16b', '#2a1a48'],
    ['Orange', '#d9731f', '#fff1c9', '#5a2d0c'], ['Teal', '#1f9e8f', '#f2d16b', '#17504a'], ['Gray', '#5d636b', '#e6e6e6', '#25282c'], ['Yellow', '#d4b21f', '#3a3a3a', '#5a4a0c']];
  const PULSES = [['Gold', 0xffe066], ['Amber', 0xffa23a], ['Blue', 0x4aa8ff], ['Green', 0x55d66b], ['White', 0xffffff]];
  const playerLook = () => { const i = up('scout') ? (Learn.setting('look', 0) | 0) : 0, c = COATS[i - 1]; return c ? { ...L.player, coat: c[1], trim: c[2], hat: c[3] } : L.player; };
  const pulseHex = () => up('pulsecolor') ? (PULSES[Learn.setting('pulse', 0) | 0] || PULSES[0])[1] : PULSES[0][1];
  // Gear: owned gear is chosen with R3 (key G) and used with L1 (key L). One shared cooldown for both players.
  const G = { lamps: [], rope: null, mark: null, cool: 0, tick: 0, near: false, mapOn: false };
  const GEAR = ['lantern', 'spyglass', 'rope', 'waypoint', 'bluemap'];
  const gearOwned = () => GEAR.filter(id => up(id) > 0);
  const gearSel = () => { const o = gearOwned(), s = Learn.setting('gear', ''); return o.includes(s) ? s : o[0] || ''; };
  const toolName = id => (Learn.UPGRADES.find(u => u.id === id) || {}).name || id;
  // A tool barrier (`needs: 'lantern'` or `'rope'`) guards an optional side room and opens for the rest of the visit once the tool is used within reach.
  function openNeeds(tool, x, y, reach) {
    let n = 0;
    for (const e of ents) if (e.kind === 'barrier' && e.needs === tool && !e.open && live(e) && Math.hypot(e.x - x, e.y - y) <= reach) { e.open = true; n++; }
    return n;
  }
  function clearLine(x0, y0, x1, y1) {   // no solid tile or closed barrier between two points
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
    for (let i = 1; i < n; i++) if (solidAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  function useGear(p, who) {
    const id = gearSel(); if (!id || G.cool > 0) return;
    const m = Math.hypot(p.dx, p.dy) || 1, fx = p.dx / m, fy = p.dy / m;
    if (id === 'lantern') { G.lamps.push({ x: p.x, y: p.y, t: 1200 }); if (G.lamps.length > 3) G.lamps.shift(); openNeeds('lantern', p.x, p.y, 48); G.cool = 60; }
    else if (id === 'rope') { G.rope = { x: p.x, y: p.y, x2: p.x + fx * 64, y2: p.y + fy * 64, t: 90 }; openNeeds('rope', p.x + fx * 32, p.y + fy * 32, 40); G.cool = 60; }
    else if (who === 'p1' && id === 'waypoint') {
      if (!G.mark || Math.hypot(P.x - G.mark.x, P.y - G.mark.y) < 32) { G.mark = { x: P.x, y: P.y }; G.cool = 20; }
      else if (!blocked(G.mark.x, G.mark.y)) { P.x = G.mark.x; P.y = G.mark.y; P.inv = Math.max(P.inv, 60); G.cool = 600; }
    } else if (who === 'p1' && id === 'bluemap') { G.mapOn = !G.mapOn; G.cool = 15; }
  }
  function gearStep() {
    if (G.cool > 0) G.cool--;
    if (G.lamps.length) G.lamps = G.lamps.filter(l => --l.t > 0);
    if (G.rope && --G.rope.t <= 0) G.rope = null;
    if (hit('cyc')) { const o = gearOwned(); if (o.length > 1) Learn.setSetting('gear', o[(o.indexOf(gearSel()) + 1) % o.length]); }
    if (hit('gear') && gearSel() !== 'spyglass') useGear(P, 'p1');
    if (window.Coop && Coop.active() && Coop.hit.gear && gearSel() !== 'spyglass') useGear(Coop.p, 'p2');
    if (++G.tick % 10 === 0) G.near = !!up('tock') && ents.some(e => e.kind === 'item' && live(e) && !flags[e.flag] && Math.hypot(e.x - P.x, e.y - P.y) < 96);   // Tock's Ear: close, never where
    if (G.tick % 6 === 0) blueMap();
  }
  const spying = () => mode === 'play' && gearSel() === 'spyglass' && down('gear');
  // Spyglass: the camera looks five tiles ahead and a ring shows how far each opponent in view notices you.
  function spyView() {
    const m = Math.hypot(P.dx, P.dy) || 1, rings = [], r = has('quiet') ? 60 : 80;
    for (const e of ents) if (e.kind === 'enemy' && live(e) && e.state !== 'flee' && Math.hypot(e.x - P.x, e.y - P.y) < 176) rings.push({ x: e.x, y: e.y, r });
    return { dx: P.dx / m * 80, dy: P.dy / m * 80, rings };
  }
  // Blue Map: a small map in the corner with player 2, people who have an open mission, and the exit once it opens. No opponents.
  function blueMap() {
    const cv = $('bmap'); if (!cv || !cv.getContext) return;
    const on = G.mapOn && up('bluemap') > 0 && mode === 'play'; if (cv.style.display !== (on ? 'block' : 'none')) cv.style.display = on ? 'block' : 'none';
    if (!on) return;
    const w = map[0].length, h = map.length, k = 2;
    if (cv.width !== w * k) { cv.width = w * k; cv.height = h * k; }
    const c = cv.getContext('2d'); if (!c) return;
    c.fillStyle = '#10182c'; c.fillRect(0, 0, w * k, h * k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = map[y][x]; c.fillStyle = ch === '~' ? '#27456e' : SOLID.has(ch) ? '#2c3552' : '#8f9bb8'; c.fillRect(x * k, y * k, k, k); }
    const dot = (x, y, col, s) => { c.fillStyle = col; c.fillRect(Math.floor(x / T) * k - 1, Math.floor(y / T) * k - 1, k + 2 * (s || 0) + 1, k + 2 * (s || 0) + 1); };
    const open = new Set(goalsOpen().map(gl => gl.flag));
    for (const e of ents) {
      if (!live(e)) continue;
      if (e.flag && open.has(e.flag) && (!e.requires || flags[e.requires])) dot(e.x, e.y, '#4aa8ff');
      else if (e.kind === 'exit' && !open.size) dot(e.x, e.y, '#4aa8ff', 1);
    }
    if (window.Coop && Coop.active()) dot(Coop.p.x, Coop.p.y, '#4aa8ff'); dot(P.x, P.y, '#ffffff', 1);
  }
  function gearHud() {
    const el = $('gear'); if (!el) return;
    const id = gearSel(), parts = [];
    if (id) parts.push(`${toolName(id)}${G.cool > 0 && id !== 'spyglass' ? ' (wait)' : ''}  L1${gearOwned().length > 1 ? ', R3 changes' : ''}`);
    if (G.near) parts.push('Tock: something is close');
    const txt = parts.join('   ·   '); if (el.textContent !== txt) el.textContent = txt;
  }

  function loadLevel(i) {
    L = window.LEVELS[i]; L.index = i; flags = {}; ents = []; shots = []; if (window.Arms) Arms.reset();
    const width = Math.max(...L.map.map(r => r.length));
    map = L.map.map((row, ty) => [...row.padEnd(width, 'T')].map((ch, tx) => {
      if (ch === '@') { P = { x: tx * T + 8, y: ty * T + 8, dx: 0, dy: 1, hearts: up('heart'), inv: 0, still: 0, dash: 0, dashCool: 0, cool: 0, step: 0, home: null }; P.home = { x: P.x, y: P.y }; return '.'; }
      const def = L.ents[ch];
      if (!def) return ch;
      ents.push({ ...def, id: ch, tx, ty, x: tx * T + 8, y: ty * T + 8, hx: tx * T + 8, hp: def.hp || 2, t: 0 });
      return def.ground || '.';
    }));
    G.lamps = []; G.rope = null; G.mark = null; G.cool = 0; G.tick = 0; G.near = false;
    R3D.build({ ...L, player: playerLook() }, map, ents);
    const sv = Learn.progress(L.id), resume = sv && Object.keys(sv.flags).length > 0;
    if (resume) { flags = { ...sv.flags }; if (!blocked(sv.home.x, sv.home.y)) { P.x = sv.home.x; P.y = sv.home.y; P.home = { ...sv.home }; } }
    if (window.Coop) { Coop.leave(); if (coopOn()) joinCoop(); }
    $('hud').style.display = $('prog').style.display = 'block'; hud();
    const first = !welcomed; welcomed = true;   // the first level opened in this visit counts as coming back to the game
    const opening = resume ? [...(first ? letter('return') : []), { who: 'Tock', text: 'Welcome back, {name}. I kept your place. ' + ((goalsOpen()[0] || {}).text || '') }]
      : [...letter('start'), ...(story().before || []), ...L.intro];
    const go = () => say(opening, () => { mode = 'play'; });
    // A save from before codenames that is past Training Camp holds the ceremony now.
    if (!Learn.codename() && Learn.levelDone('training_camp') && L.id !== 'training_camp' && SD().codenames) say(SD().codenameIntro, () => namingCeremony(() => say(SD().codenameDone, go)));
    else go();
  }
  let welcomed = false;
  const SD = () => window.STORY || {};
  // ---------- co-op: player 2 (js/coop.js) ----------
  // Player 1 owns the save. Player 2 is a companion: it moves, tosses, picks up items and takes hits on its own hearts, and
  // never reaches Learn, a dialog, a quiz, a task, a writing desk or an exit. ?coop=1 or ?coop=0 overrides the setting for one visit.
  const coopParam = new URLSearchParams(location.search).get('coop');
  let coopOverride = coopParam === '1' ? true : coopParam === '0' ? false : null;
  const coopOn = () => !!window.Coop && (coopOverride !== null ? coopOverride : Learn.setting('coop', false) === true);
  const joinCoop = () => Coop.join(P, blocked, up('heart'), Coop.look(L && playerLook()));
  function setCoop(on) {
    if (!window.Coop) return;
    coopOverride = null; Learn.setSetting('coop', on);
    if (on && mode === 'play' && P) joinCoop(); else if (!on) Coop.leave();
    if (mode === 'play') hud();
  }
  const coopEnv = () => ({ P, blocked, up, has, toss, hasTool: !!L.tool, hearts: up('heart'), speedAt: slowAt, hurdle, hopStep, tend: tendPartner, aiming: n => !!window.Arms && Arms.aiming(n) });
  // ---------- letters from Dad (defaults in data/story.js; a parent's own letters, typed on the parent screen, come first) ----------
  let hardAt = -1e9;
  function letter(kind) {
    if (kind === 'hard') { if (Date.now() - hardAt < 180000) return []; hardAt = Date.now(); }   // at most one every three minutes
    // A note from Dad on something he wrote (parent screen, His writing) comes once, in place of the usual letter, with the piece quoted.
    const wn = kind === 'return' || kind === 'start' ? Learn.takeWritingNote() : null;
    if (wn) return [{ who: 'A letter from Dad', text: wn.text, letter: true }, ...(wn.about ? [{ who: 'About your writing', text: wn.about }] : [])];
    const lt = Learn.pickLetter(kind, (SD().letters || {})[kind]);
    return lt ? [{ who: 'A letter from Dad', text: lt.text, letter: true }] : [];   // text unfilled: Dad's recording is found by these words
  }
  // {name}: the short codename (adjective and animal); {fullname}: the whole codename. "Scout" until one is chosen.
  const fill = s => String(s || '').replace(/\{name\}/g, Learn.codeShort() || 'Scout').replace(/\{fullname\}/g, Learn.codeFull() || 'Scout');
  // Story chapter for this level (data/story.js): before, beats (keyed by number of missions done), outroPre, after.
  const story = () => (window.STORY && window.STORY.chapters[L.id]) || {};
  const goalsDone = () => L.goals.filter(gl => flags[gl.flag]).length;
  // Set a flag: the place becomes the checkpoint, progress is saved, and a story beat plays if this finished the right mission.
  function setFlag(f, at, room) {   // at: where the checkpoint is (player 2 may pick up an item; the checkpoint is where it stood). room: a side-room keepsake leaves the checkpoint outside the room
    const before = goalsDone(); flags[f] = true; if (!room) P.home = { x: (at || P).x, y: (at || P).y }; Learn.saveProgress(L.id, flags, P.home);
    const after = goalsDone();
    if (after > before && has('mission')) P.hearts = Math.min(up('heart'), P.hearts + 1);
    if (after > before && window.Arms) Arms.refill();   // a finished mission fills every weapon charge
    return after > before ? ((story().beats || {})[after] || []) : [];
  }

  // ---------- dialogue ----------
  let dq = [], dDone = null;
  function say(lines, done) {
    dq = (lines || []).map(l => typeof l === 'string' ? { text: l } : l.quote ? quoteCard(l) : l).filter(l => l && (!l.named || Learn.codename())); dDone = done || null;
    if (!dq.length) { if (dDone) dDone(); else mode = 'play'; return; }
    mode = 'dialog'; showLine();
  }
  // The voice clip is looked up by the line as written, so a line with {name} in it plays no clip.
  function showLine() {
    const dl = $('dialog'), ln = dq[0], c = ln.card; dl.style.display = 'block'; dl.className = 'panel' + (ln.letter ? ' letter' : '') + (c ? ' quote' : '');
    $('dwho').textContent = fill(ln.who); $('dtext').textContent = c ? quoteShown(c) : fill(ln.text);
    $('dtag').textContent = c ? 'Real person' : ''; $('dcite').innerHTML = c ? quoteCite(c, ln.note) : '';
    if (c) Learn.addQuote((L && L.title) || '', ln.quote, c.text, c.url);   // the card is kept in the field journal
    playVoice(ln);
  }
  // ---------- a real person's own words (data/quotes.js, made from research/quotes.json; see LEVEL_FORMAT.md) ----------
  // A line {quote: id, note?} (or an entity's `quote: id | [ids]`) shows a "Their own words" card with the exact text, wrote or
  // said, date, place and source. One shared documents voice reads every card; a real person speaks no other line.
  const QUOTE_VOICE = 'Their own words';
  const quoteOf = id => (window.QUOTES || {})[id];
  function quoteCard(l) {
    const c = quoteOf(l.quote);
    if (!c) { if (typeof console !== 'undefined') console.warn('unknown quote id: ' + l.quote); return null; }
    return { who: QUOTE_VOICE, text: c.text, quote: l.quote, card: c, note: l.note };
  }
  const quoteLines = q => [].concat(q || []).map(id => ({ quote: id }));
  const linesOf = e => [...(e.lines || []), ...quoteLines(e.quote)];
  // The words are shown exactly; a cut at the start or end is marked with an ellipsis outside the quoted words' own punctuation.
  const quoteShown = c => (/^[a-z]/.test(c.text) ? '... ' : '') + c.text + (/[.!?"\u201D)]$/.test(c.text) ? '' : ' ...');
  const quoteCite = (c, note) => `<div>${esc(c.person)} ${c.how} this.</div><div>${esc([c.date, c.place].filter(Boolean).join(' · '))}</div><div>From: ${esc(c.title)}</div>` + (note ? `<div class="qnote">${esc(note)}</div>` : '');

  // ---------- spoken lines (audio/manifest.js sets window.VOICE; missing audio or a blocked play() leaves the game silent) ----------
  // Same hash as tools/make_voices.py: 32-bit FNV-1a over the UTF-16 code units of who + '\u001f' + text.
  function voiceHash(who, text) {
    const s = (who || '') + '\u001f' + text; let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  }
  let voiceClip = null;
  const voiceOn = () => Learn.setting('voices', true) !== false;
  const SPEEDS = [1, 1.25, 1.5, 2], voiceSpeed = () => { const v = Learn.setting('voiceSpeed', 1.25); return SPEEDS.includes(v) ? v : 1.25; };
  let voiceUrl = null;
  // While a computer or Dad voice is reading a dialog line, ✕ does not skip it (voiceBusy). Ends on the clip ending, an error, a refused play(), or 60 s.
  let voiceBusy = false, busyTimer = 0;
  const holdFor = a => { if (!a.addEventListener) return () => {}; voiceBusy = true; if (typeof setTimeout === 'function') { if (typeof clearTimeout === 'function') clearTimeout(busyTimer); busyTimer = setTimeout(() => { if (voiceClip === a) voiceBusy = false; }, 60000); } const done = () => { if (voiceClip === a) voiceBusy = false; }; a.addEventListener('ended', done); a.addEventListener('error', done); return p => { if (p && p.catch) p.catch(done); }; };
  function stopVoice() {
    voiceBusy = false;
    try { if (voiceClip) voiceClip.pause(); } catch (e) {}
    voiceClip = null;
    if (voiceUrl) { try { URL.revokeObjectURL(voiceUrl); } catch (e) {} voiceUrl = null; }
  }
  // Dad's own voice (a take recorded in this browser, or a clip in audio/dad/ listed in audio/dad/manifest.js) always
  // plays at normal speed: the Voice speed setting is for the computer voices only.
  function playDad(src, blob) {
    stopVoice();
    try {
      if (typeof Audio === 'undefined' || !(src || blob)) return null;
      if (blob) { voiceUrl = URL.createObjectURL(blob); src = voiceUrl; }
      const a = new Audio(src); voiceClip = a;
      a.defaultPlaybackRate = 1; a.playbackRate = 1;
      const fail = holdFor(a); const p = a.play(); fail(p);
      return a;
    } catch (e) { voiceClip = null; return null; }
  }
  function playVoice(line) {
    stopVoice();
    try {
      if (!voiceOn() || typeof Audio === 'undefined') return;
      if (line.letter) {   // a take recorded in this browser comes first, then a clip in the game files; with neither the letter is silent
        // The first letter of a visit can show before the takes are read from storage: it plays once they are, if still shown.
        if (!Learn.dad.loaded()) { Learn.dad.ready.then(() => { if (mode === 'dialog' && dq[0] === line) playVoice(line); }); return; }
        const mine = Learn.dad.forText(line.text), file = Learn.dad.fileFor(line.text);
        if (mine || file) playDad(file, mine && mine.blob);
        return;
      }
      if (!window.VOICE) return;
      const src = window.VOICE[voiceHash(line.who, line.text)]; if (!src) return;
      const a = new Audio(src); voiceClip = a;
      a.preservesPitch = true; a.playbackRate = voiceSpeed();   // the clips are recorded at normal pace; the speed is a setting
      const fail = holdFor(a); const p = a.play(); fail(p);
    } catch (e) { voiceClip = null; voiceBusy = false; }
  }
  // After a true-history reading question is answered (not fiction, not an assessment), the True Fact narrator restates the
  // right answer. tools/make_voices.py makes one clip per question: the explanation alone when it already names the answer,
  // otherwise 'The answer is <choice>. ' + explanation. A question without a clip stays silent.
  const FACT_VOICE = 'True Fact';
  function answerVoice(q) {
    if (!Q || Q.spec.assess || !q || q.fiction || !(q.facts && q.facts.length) || !q.explain || !window.VOICE) return null;
    const c = String(q.choices[q.answer]).replace(/[.!?\s]+$/, '');
    for (const text of [q.explain, 'The answer is ' + c + '. ' + q.explain]) if (window.VOICE[voiceHash(FACT_VOICE, text)]) return { who: FACT_VOICE, text };
    return null;
  }
  function stepDialog() {
    scrollText();
    const hn = $('dialog').querySelector ? $('dialog').querySelector('.hint') : null, want = voiceBusy ? 'listening ...' : '✕ / Enter'; if (hn && hn.textContent !== want) hn.textContent = want;
    if (!hit('a') || voiceBusy) return;
    dq.shift();
    if (dq.length) return showLine();
    $('dialog').style.display = 'none'; mode = 'play'; stopVoice();
    const d = dDone; dDone = null; if (d) d();
  }

  // ---------- quiz ----------
  let Q = null;
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const areaName = id => (Learn.AREAS.find(a => a.id === id) || {}).name || '';
  // A stage works on one skill area. spec.area fixes it; otherwise the weakest area this stage can serve is chosen.
  function startQuiz(spec, done) {
    const sp = { ...spec, war: L.id }; sp.area = spec.area || Learn.pickArea(sp) || undefined;
    Q = { spec: sp, need: spec.n || 3, got: 0, asked: 0, ids: [], sel: 0, q: null, shown: false, earned: 0, pieces: {}, done, before: sp.area ? Learn.areaStats(sp.area).rating : 0 }; mode = 'quiz'; nextQ();
  }
  const stageStars = () => { const pct = Q.got / Q.asked; return pct >= .85 ? 3 : pct >= .6 ? 2 : 1; };
  // Stars for the bank: the stage's 1 to 3 stars, doubled when the stage moved its skill area up a rating
  // (Needs work to Getting there, or Getting there to Strong). The assessment chapter awards nothing.
  const awardsStars = () => !Q.spec.assess && L.id !== 'assessment';
  function nextQ() {
    stopVoice();
    Q.q = Learn.next({ ...Q.spec, askedIds: Q.ids });
    if (!Q.q) { if (Q.asked) return showResult(); $('quiz').style.display = 'none'; mode = 'play'; const d = Q.done; Q = null; return d(); }
    if (Q.q.id) Q.ids.push(Q.q.id); Q.sel = 0; Q.shown = false; Q.flagged = false; Q.gain = null; Q.t0 = Date.now(); renderQuiz();
  }
  // Pays one earned amount into the wallet and adds it to this stage's total (shown on the result screen).
  function payStage(source, cents) {
    const g = Learn.earn(source, Q.spec.area || null, cents);
    Q.earned += g.cents; for (const k in g.pieces) Q.pieces[k] = (Q.pieces[k] || 0) + g.pieces[k];
    return g;
  }
  function showResult() {
    stopVoice();
    Q.result = true;
    if (awardsStars()) {
      const n = stageStars(), r = Q.spec.area ? Learn.areaStats(Q.spec.area) : null, dbl = !!r && Q.before >= 1 && r.rating > Q.before;
      Q.award = { n: dbl ? 2 * n : n, dbl, label: r ? r.label : '', bank: Learn.awardStars(dbl ? 2 * n : n), badges: Learn.checkBadges(), grade: Learn.checkGrade() };
      if (dbl && Q.earned > 0) payStage('bonus', Math.min(Q.earned, Learn.PAY.bonusMax));   // a rating rise pays the stage again, up to $0.75
      Q.swap = Learn.consolidate();
    }
    renderQuiz();
  }
  function renderQuiz() {
    const el = $('quiz'), q = Q.q; el.style.display = 'flex'; el.innerHTML = '';
    const add = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; el.appendChild(d); return d; };
    const addHtml = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; el.appendChild(d); return d; };
    const skill = Q.spec.area ? '   ·   Skill: ' + areaName(Q.spec.area) : '';
    if (Q.result) {
      const n = stageStars(), r = Q.spec.area ? Learn.areaStats(Q.spec.area) : null, A = Q.award;
      add('top', Q.spec.title || 'Challenge');
      if (Q.spec.area) add('prompt', 'Skill: ' + areaName(Q.spec.area));
      add('prompt', `${Q.got} of ${Q.asked} correct   ${stars(n)}`);
      if (r) add('explain', `Rating in this skill so far: ${r.label}${r.rating ? '  ' + stars(r.rating) : ''}  (${r.recentC} of the last ${r.recentN} correct)`);
      if (A) {
        if (A.dbl) add('explain', `Your rating went up to ${A.label}, so this stage pays double!`);
        if (Q.earned > 0) addHtml('explain money', `This stage: <b class="gaintxt">+${Learn.fmt(Q.earned)}</b> ${Learn.moneyHtml(Q.pieces, { total: false })}`);
        if (Q.swap) add('explain', `Swapped up: ${Learn.pieceNames(Q.swap.from)} for ${Learn.pieceNames(Q.swap.to)}.`);
        addHtml('explain money', `Your wallet: ${Learn.moneyHtml(Learn.wallet(), { empty: '$0.00' })}`);
        add('explain', 'Spend it at the Workbench in the menu.');
        for (const b of A.badges) add('explain', `New badge: ${b.name}! ${b.what}`);
        if (A.grade) add('explain', GRADE_NOTICE);
      }
      add('hint', '✕ continue');
      return;
    }
    add('top', `${Q.spec.title || 'Challenge'}${skill}   ·   ` + (Q.spec.assess ? `Question ${Q.asked + 1} of ${Q.need}` : `${Q.got} of ${Q.need} correct`));
    if (q.passage) add('passage', q.passage);
    if (q.figure) add('figure', '').innerHTML = q.figure;   // a picture for the question, written as inline SVG in the data file
    add('prompt', q.prompt);
    q.choices.forEach((c, i) => {
      let cls = 'choice' + (i === Q.sel && !Q.shown ? ' sel' : '');
      if (Q.shown) { if (i === q.answer) cls += ' right'; else if (i === Q.sel) cls += ' wrong'; }
      add(cls, `${i + 1}.  ${c}`);
    });
    if (Q.shown) add('explain', (Q.ok ? 'Correct! ' : 'Not yet. ') + (q.explain || ''));
    if (Q.shown && Q.gain) addHtml('gain', `<span class="drop">${Learn.moneyHtml(Q.gain.pieces, { sm: true, total: false })}</span> <b class="gaintxt">+${Learn.fmt(Q.gain.cents)}</b>`);
    { const ps = el.querySelector ? el.querySelector('.passage') : null; if (ps && ps.scrollHeight > ps.clientHeight + 2) { const n = document.createElement('div'); n.className = 'top'; n.textContent = '▼ The story is longer than its box. Push the right stick down (keyboard: Page Down) to read the rest.'; ps.after(n); } }
    add('hint', (Q.shown ? '✕ continue' : '↑ ↓ choose   ✕ answer   (keyboard: 1-4)') + (Q.flagged ? '      Marked for a grown-up to check.' : '      ○ / K: something is wrong with this question'));
  }
  // Right stick or Page Up / Page Down scrolls whatever is too long for its box: the story passage first, then the whole quiz panel, or the dialog.
  function scrollText() {
    const dy = (down('sdn') ? 1 : 0) - (down('sup') ? 1 : 0); if (!dy) return;
    const els = mode === 'dialog' ? [$('dialog')] : [document.querySelector ? document.querySelector('#quiz .passage') : null, $('quiz')];
    for (const el of els) if (el && (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) { el.scrollTop += dy * 16; return; }
  }
  function stepQuiz() {
    scrollText();
    if (Q.result) {
      if (hit('a')) {   // a stage with one result star is a hard one: a letter from Dad comes before the game goes on
        $('quiz').style.display = 'none'; mode = 'play'; const d = Q.done, hard = stageStars() === 1; Q = null;
        const lt = hard ? letter('hard') : []; if (lt.length) say(lt, d); else d();
      }
      return;
    }
    const n = Q.q.choices.length;
    if (hit('b') && !Q.flagged) { Learn.flagQuestion(Q.q); Q.flagged = true; renderQuiz(); }
    if (!Q.shown) {
      if (hit('up')) { Q.sel = (Q.sel + n - 1) % n; renderQuiz(); }
      if (hit('down')) { Q.sel = (Q.sel + 1) % n; renderQuiz(); }
      for (let i = 0; i < n; i++) if (hit('n' + (i + 1))) { Q.sel = i; pressed.a = true; }   // number keys answer directly
      if (hit('a')) {
        Q.ok = Q.sel === Q.q.answer;
        const ms = Date.now() - Q.t0, pay = awardsStars() ? Learn.quizPay(Q.q, Q.ok, Q.asked + 1, Q.need) : 0;   // before record(): it adds the question to the recent list
        Learn.record(Q.q, Q.ok, Q.sel); Learn.annotate(ms, pay); Q.asked++; if (Q.ok) Q.got++;
        Q.gain = pay ? payStage('quiz', pay) : null;
        if (Q.spec.assess) { if (Q.asked >= Q.need) showResult(); else nextQ(); }   // an assessment gives no hints or explanations
        else { Q.shown = true; renderQuiz(); const v = answerVoice(Q.q); if (v) playVoice(v); }
      }
    } else if (hit('a')) {
      if (Q.got >= Q.need) showResult(); else nextQ();
    }
  }

  // ---------- math is the move: hands-on task stages (the board and rounds are in js/tasks.js) ----------
  // A task fills the same Q fields a quiz does (got, asked, spec.area, before), so the result screen, stars, badges,
  // the Grade 4 notice and the hard-stage letter from Dad work unchanged. opts.preview (?level=N&task=<letter>) records nothing.
  let TK = null;
  function startTask(e, done, opts) {
    const type = (window.Tasks.TYPES[e.task.type] || {}), sp = { ...e.task, war: L.id, who: e.name, area: e.task.area || type.area };
    Q = { spec: sp, need: 0, got: 0, asked: 0, ids: [], earned: 0, pieces: {}, done, before: sp.area ? Learn.areaStats(sp.area).rating : 0 };
    stopVoice(); mode = 'task';
    TK = window.Tasks.start(sp, { el: $('quiz'), hit, down, war: L.id, areaName, level: c => Learn.skillLevel(c), record: (q, ok, ch, info) => { const pay = ok && awardsStars() ? Learn.PAY.board : 0; Learn.record(q, ok, ch); Learn.annotate(info && info.ms, pay); if (pay) payStage('board', pay); },
      end: r => { TK = null; if (opts && opts.preview) { $('quiz').style.display = 'none'; Q = null; mode = 'play'; return; } Q.got = r.got; Q.asked = r.asked; mode = 'quiz'; showResult(); } }, opts);
    if (!TK) { Q = null; mode = 'play'; done(); }
  }
  function stepTask() { if (TK) window.Tasks.step(TK); }

  // ---------- writing stations: he types on the keyboard (screen, checks and level rule in js/writing.js) ----------
  // Writing never calls Learn.record, so the skill ratings stay as they are. Leaving with the controller's circle or Esc keeps the draft.
  // opts.preview (?level=N&write=<letter>&step=S) shows a station at once and saves nothing.
  let WR = null;
  function startWrite(e, done, opts) {
    const o = opts || {}; stopVoice();
    const ctx = { el: $('quiz'), hit, end: r => {
      WR = null; $('quiz').style.display = 'none'; mode = 'play';
      if (o.preview || !r || !r.sent) return;
      const lt = r.helped ? letter('hard') : []; if (lt.length) say(lt, done); else done();
    } };
    WR = window.Writing.start({ write: e.write, who: e.name, war: L.id }, ctx, o); mode = 'write';
  }
  function stepWrite() { if (WR) window.Writing.step(WR); }

  // ---------- play ----------
  function factLines(e) {
    if (!e.fact) return [];
    Learn.addFact(L.title, e.fact);
    return [{ who: 'True fact · added to your field journal', text: e.fact.text }];
  }
  function interact(e) {
    if (e.kind === 'barrier' && e.needs && up(e.needs)) { e.open = true; return say(e.opened || [`Your ${toolName(e.needs)} opens the way.`]); }   // a tool barrier opens for a child who owns its tool
    if (e.kind === 'barrier') return say(e.locked || ['The way is blocked.']);
    if (e.requires && !flags[e.requires]) return say(e.locked || [{ who: e.name, text: 'Come back later.' }]);
    if (e.flag && flags[e.flag]) return say(e.after || linesOf(e));
    const finish = () => { const beat = e.flag ? setFlag(e.flag) : []; const lines = [...(e.reward || []), ...factLines(e), ...beat]; if (lines.length) say(lines); };
    if (e.quiz && e.quiz.assess && !hasAssessment()) return say([{ who: e.name, text: 'My questions are still being written. Come back soon.' }]);
    if (e.write && window.Writing && !window.Writing.stepFor(e.write, Learn.writeLevel())) return say(e.write.locked || [{ who: e.name, text: 'I have nothing for you yet. Try the other writing desks first, then come back.' }]);
    say(linesOf(e), () => e.quiz ? startQuiz(e.quiz, finish) : e.task && window.Tasks ? startTask(e, finish) : e.write && window.Writing ? startWrite(e, finish) : finish());
  }
  function hurt(fromX, fromY, by) {
    if (P.inv > 0) return;
    P.hearts--; P.inv = up('shield'); P.still = 0;
    if (by && has('bounce')) by.stun = 40;
    const a = Math.atan2(P.y - fromY, P.x - fromX);
    for (let i = 0; i < 10; i++) { const nx = P.x + Math.cos(a) * 2, ny = P.y + Math.sin(a) * 2; if (!blocked(nx, ny)) { P.x = nx; P.y = ny; } }
    if (P.hearts <= 0) { P.hearts = up('heart'); P.x = P.home.x; P.y = P.home.y; if (window.Arms) Arms.refill(); say(['The Compass pulls you back to your last safe spot. Rest, then try again.', ...letter('hard')]); }
  }
  let hudWalletKey = '';
  function hud() {
    const done = L.goals.filter(gl => flags[gl.flag]).length, total = L.goals.length, goal = goalsOpen()[0];
    $('hearts').textContent = '♥'.repeat(Math.max(0, P.hearts)) + '♡'.repeat(Math.max(0, up('heart') - P.hearts)) + '   ' + L.title + '   ' + Learn.fmt(Learn.walletTotal());
    const wl = $('wallet'), wk = JSON.stringify(Learn.wallet()); if (wl && wk !== hudWalletKey) { hudWalletKey = wk; wl.innerHTML = Learn.moneyHtml(Learn.wallet(), { sm: true, one: true, total: false, empty: '' }); }
    const h2 = $('hearts2'); if (h2) h2.textContent = window.Coop && Coop.on() ? (Coop.p.out > 0 ? 'Player 2 resting' : 'P2 ' + '♥'.repeat(Math.max(0, Coop.p.hearts)) + '♡'.repeat(Math.max(0, up('heart') - Coop.p.hearts))) : '';
    $('obj').textContent = goal ? goal.text : L.rounds && goalsDone() < L.goals.length ? 'This round is done. Take the way out and play the next chapter.' : 'All done here. Find the way out.';
    const tg = up('compass') ? missionTarget() : null, cp = $('compass');
    if (cp) {
      cp.style.display = tg ? 'block' : 'none';
      if (tg) { const d = Math.hypot(tg.x - P.x, tg.y - P.y), deg = Math.round(Math.atan2(tg.y - P.y, tg.x - P.x) * 180 / Math.PI);
        const html = d < 20 ? '◆ Mission is right here' : `<span style="display:inline-block;transform:rotate(${deg}deg)">➤</span> Next mission`;
        if (cp.innerHTML !== html) cp.innerHTML = html; }
    }
    $('lvl').textContent = `Level ${L.index + 1} of ${window.LEVELS.length}`;
    $('barfill').style.width = (100 * done / total) + '%';
    $('mis').textContent = done < total ? `Mission ${done + 1} of ${total}` : 'Missions complete';
    gearHud(); armsHud();
  }
  // Compass arrow target: the nearest entity that finishes an open mission and can be used now; the exit once all are done.
  function missionTarget() {
    const open = new Set(goalsOpen().map(gl => gl.flag));
    let best = null, bd = Infinity;
    for (const e of ents) if (live(e) && e.flag && open.has(e.flag) && (!e.requires || flags[e.requires])) { const d = Math.hypot(e.x - P.x, e.y - P.y); if (d < bd) { bd = d; best = e; } }
    return best || (open.size ? null : ents.find(e => e.kind === 'exit' && live(e)) || null);
  }
  // A toss by player 1 or player 2 (same rules and upgrades).
  function toss(p) {
    const m = Math.hypot(p.dx, p.dy) || 1, a0 = Math.atan2(p.dy / m, p.dx / m);
    for (const da of has('twin') ? [-.16, .16] : [0])
      shots.push({ x: p.x, y: p.y - 4, vx: Math.cos(a0 + da) * 3.2, vy: Math.sin(a0 + da) * 3.2, life: up('reach'), pierce: has('pierce') ? 1 : 0, bounce: has('bank') ? 1 : 0, hit: [], at: frame });
    p.cool = up('quick'); p.tossAt = frame;
    const q = window.Coop && Coop.active() ? (p === P ? Coop.p : P) : null;   // Team Pulse: both players toss within 24 frames of each other
    if (up('teampulse') && q && q.tossAt && frame - q.tossAt <= 24) for (const s of shots) if (s.at === q.tossAt || s.at === frame) s.team = true;
  }
  // ---------- weapons (js/arms.js): bought at the Workbench, fired with Triangle (key I), changed with R1 (key O) ----------
  // Weapons act on enemies only and never reach Learn: no answer, star, coin, rating or log row comes from one. Player 2 fires the
  // party's weapon with its own cooldown and charges. ?armsdemo=<id> (see the end of this file) is for screenshots.
  let armsDemo = '';   // a weapon id: every weapon is owned and this one is equipped (screenshots only)
  const weaponOwned = id => !!armsDemo || up(id) > 0;
  const armsEnv = (rmx, rmy) => {
    const c = window.Coop && Coop.active() ? Coop : null;
    return { ents, live, solidAt, blocked, up, owned: weaponOwned, equipped: () => armsDemo || Learn.setting('weapon', ''), setEquipped: id => { if (!armsDemo) Learn.setSetting('weapon', id); },
      players: [{ n: 1, p: P, fire: hit('fire'), held: !!down('fire'), mx: rmx, my: rmy, cycle: hit('cycle') },
        ...(c ? [{ n: 2, p: c.p, fire: !!c.hit.fire, held: !!c.held.fire, mx: (c.held.right ? 1 : 0) - (c.held.left ? 1 : 0), my: (c.held.down ? 1 : 0) - (c.held.up ? 1 : 0), cycle: false }] : [])] };
  };
  function armsHud() {
    const el = $('arms'); if (!el || !window.Arms) return;
    const eq = Arms.eq, t = L.tool ? Arms.hud(Arms.ORDER.filter(weaponOwned), eq, !!(window.Coop && Coop.active())) : '';
    if (el.textContent !== t) el.textContent = t;
  }
  function stepPlay() {
    if (hit('start')) return openMenu();
    let mx = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), my = (down('down') ? 1 : 0) - (down('up') ? 1 : 0);
    const rmx = mx, rmy = my; if (window.Arms && Arms.aiming(1)) { mx = my = 0; }   // while the Catapult Lob is aimed the stick moves the marker
    if (has('dash') && hit('b') && P.dashCool === 0) { P.dash = up('longdash') || 12; P.dashCool = [90, 60, 40][Learn.upLevel('longdash')] || 90; }   // Quick Dash badge; Long Dash lengthens it and shortens the wait
    if (P.dash > 0) { P.dash--; if (!mx && !my) { mx = P.dx; my = P.dy; } }
    if (P.dashCool > 0) P.dashCool--;
    if (hopStep(P)) P.still = 0;   // Hurdle Step in progress
    else if (mx || my) {
      P.dx = mx; P.dy = my; const sp = up('boots') * (mx && my ? .707 : 1) * (P.dash > 0 ? 2.2 : 1) * slowAt(P.x, P.y);
      if (!blocked(P.x + mx * sp, P.y)) P.x += mx * sp;
      if (!blocked(P.x, P.y + my * sp)) P.y += my * sp;
      hurdle(P, mx, my);
      P.step++; P.still = 0;
    } else if ((has('rest') || up('medic')) && P.hearts < up('heart') && ++P.still >= (up('medic') ? 180 : 360)) { P.hearts++; P.still = 0; }   // Rest and Recover badge: a heart every 6 seconds; Medic Satchel every 3
    tendPartner(P, window.Coop && Coop.active() ? Coop.p : null, !(mx || my));
    if (P.inv > 0) P.inv--;
    if (P.cool > 0) P.cool--;
    if ((hit('x') || hit('n3')) && P.cool === 0 && L.tool) toss(P);
    if (window.Coop) {
      if (hit('n2') || Coop.hit.start) setCoop(!coopOn());   // key 2 or Options on the second pad joins or leaves
      Coop.step(coopEnv());
    }
    gearStep();
    if (window.Arms && L.tool) Arms.step(armsEnv(rmx, rmy));

    for (const s of shots) {
      if (has('seek')) {   // Seeker Toss badge: turn a little toward the nearest opponent within 3.5 tiles
        let tgt = null, td = 56;
        for (const e of ents) if (e.kind === 'enemy' && live(e) && e.state !== 'flee' && e.state !== 'out' && !s.hit.includes(e)) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < td) { td = d; tgt = e; } }
        if (tgt) { const a = Math.atan2(tgt.y - s.y, tgt.x - s.x); s.vx += (Math.cos(a) * 3.2 - s.vx) * .12; s.vy += (Math.sin(a) * 3.2 - s.vy) * .12; const k = 3.2 / (Math.hypot(s.vx, s.vy) || 1); s.vx *= k; s.vy *= k; }
      }
      s.x += s.vx; s.y += s.vy; s.life--;
      if (solidAt(s.x, s.y)) {
        if (s.bounce > 0) {   // Bank Shot badge: step back and reflect off the wall once
          s.bounce--; s.x -= s.vx; s.y -= s.vy;
          if (solidAt(s.x + s.vx, s.y)) s.vx = -s.vx; else s.vy = -s.vy;
        } else s.life = 0;
      }
      const hits = ents.filter(e => e.kind === 'enemy' && live(e) && e.state !== 'flee' && e.state !== 'out' && !s.hit.includes(e) && Math.hypot(e.x - s.x, e.y - s.y) < up('wide') * (s.team ? 1.5 : 1));
      for (const e of hits) { s.hit.push(e); e.hp--; e.stun = up('stun') * (s.team ? 1.5 : 1); if (e.hp <= 0) { e.state = 'flee'; e.t = 0; } }
      if (hits.length) { if (s.pierce > 0) s.pierce--; else s.life = 0; }
    }
    shots = shots.filter(s => s.life > 0);

    let near = null, nearD = has('voice') ? 32 : 22;
    const pick = 10 + 38 * up('courier');   // Courier Satchel: items come to you from three tiles away, never through a wall
    const reach = (p, e, d) => { d = d === undefined ? Math.hypot(e.x - p.x, e.y - p.y) : d; return d < 10 || (d < pick && clearLine(p.x, p.y, e.x, e.y)); };
    for (const e of ents) {
      if (!live(e)) continue;
      let d = Math.hypot(e.x - P.x, e.y - P.y), tp = P;
      if (e.kind === 'enemy' && window.Coop && Coop.active()) { const d2 = Math.hypot(e.x - Coop.p.x, e.y - Coop.p.y); if (d2 < d) { d = d2; tp = Coop.p; } }   // an enemy goes for the nearer player
      if (e.kind === 'enemy') {
        e.t++;
        if (window.Arms && Arms.hold(e)) continue;   // leaving in a cartoon exit, held in a net, asleep or dazzled
        if (e.stun > 0) { e.stun--; continue; }
        let vx = 0, vy = 0;
        if (e.state === 'flee') { const a = Math.atan2(e.y - tp.y, e.x - tp.x); vx = Math.cos(a) * 1.6; vy = Math.sin(a) * 1.6; if (e.t > 110) e.gone = true; }
        else if (d < (has('quiet') ? 60 : 80)) { const a = Math.atan2(tp.y - e.y, tp.x - e.x); vx = Math.cos(a) * .8; vy = Math.sin(a) * .8; if (d < 10) { if (tp === P) hurt(e.x, e.y, e); else Coop.hurt(coopEnv(), e.x, e.y, e); } }
        else { vx = Math.sin(e.t / 60) > 0 ? .5 : -.5; if (Math.abs(e.x + vx - e.hx) > 40) vx = 0; }
        if (!blocked(e.x + vx, e.y)) e.x += vx;
        if (!blocked(e.x, e.y + vy)) e.y += vy;
      } else if (e.kind === 'item' && !flags[e.flag] && (reach(P, e, d) || (window.Coop && Coop.active() && reach(Coop.p, e)))) { const by2 = reach(P, e, d) ? null : Coop.p, beat = setFlag(e.flag, by2, e.room); say([...linesOf(e), ...factLines(e), ...beat]); }   // player 2 picks up items too
      else if (e.kind === 'exit' && d < 10) {
        const left = goalsOpen();
        if (!left.length && L.rounds && goalsDone() < L.goals.length) { P.y += 6; Learn.saveProgress(L.id, flags, P.home); say(['This round of Trials is done and saved. Play the next chapter, then come back for the next Trials.'], openMenu); }
        else if (left.length) { P.y += 6; say(['Not yet. ' + left[0].text]); }
        else {
          Learn.completeLevel(L.id);
          const outro = [...(story().outroPre || []), ...L.outro], rest = [...(story().after || []), ...letter('done')];
          // The end of Training Camp holds the codename ceremony (once; the parent screen can change the codename later).
          if (L.id === 'training_camp' && !Learn.codename() && SD().codenames) say([...outro, ...SD().codenameIntro], () => namingCeremony(() => say([...SD().codenameDone, ...rest], openMenu)));
          else say([...outro, ...rest], openMenu);
        }
      } else if ((e.kind === 'npc' || e.kind === 'barrier') && d < nearD && !(e.kind === 'barrier' && (flags[e.requires] || e.open))) { near = e; nearD = d; }
    }
    ents = ents.filter(e => !e.gone);
    if (near && hit('a') && mode === 'play') interact(near);
    P.near = near;

    hud();
  }

  function draw() {
    if (!L) return;
    let focus = window.Coop ? Coop.focus(P) : P, rings = null;
    if (spying()) { const v = spyView(); focus = { x: focus.x + v.dx, y: focus.y + v.dy }; rings = v.rings; }
    const marks = [...G.lamps.map(l => ({ type: 'lamp', x: l.x, y: l.y, t: l.t })), ...(G.rope ? [{ type: 'rope', ...G.rope }] : []), ...(G.mark ? [{ type: 'beacon', ...G.mark }] : []), ...(rings || []).map(r => ({ type: 'ring', ...r }))];
    R3D.draw({ P, ents, shots, flags, frame, near: mode === 'play' ? P.near : null, P2: window.Coop && Coop.on() ? Coop.p : null, focus, marks, pulse: pulseHex() });
    if (mode !== 'play') { const cv = $('bmap'); if (cv && cv.style.display !== 'none') cv.style.display = 'none'; }
  }

  // ---------- grade badge (Learn.gradeStatus in learning.js) ----------
  const GRADE_NOTICE = 'Grade 4 is open. All ten grade 3 skills are Strong.';
  // The badge for the menu header and the report: the grade, and until Grade 4 the count and the skills not yet Strong.
  function gradeBadge(full) {
    const g = Learn.gradeStatus();
    if (g.grade >= 4) return `<div class="grade"><span class="gbadge g4">Grade 4</span><span class="gline">All ${g.total} grade 3 skills Strong</span></div>`;
    const left = g.left.map(r => esc(full ? `${r.name} (${r.label})` : r.short)).join(full ? '<br>' : '  ·  ');
    return `<div class="grade"><span class="gbadge">Grade 3</span><span class="gline">${g.strong} of ${g.total} skills Strong</span></div>` +
      `<div class="gleft">${full ? 'Still to reach Strong for Grade 4:<br>' : 'For Grade 4, reach Strong in: '}${left}</div>`;
  }

  // ---------- menus ----------
  let M = { sel: 0, view: 'main' };
  function openMenu() { mode = 'menu'; M = { sel: 0, view: 'main', notice: Learn.checkGrade() ? GRADE_NOTICE : '' }; $('hud').style.display = $('prog').style.display = 'none'; renderMenu(); }
  // The menu line for the Archive Trials says how many of the rounds are done and whether a new one is waiting.
  function trialsNote(l) {
    if (!l.rounds || Learn.levelDone(l.id)) return '';
    const fl = (Learn.progress(l.id) || { flags: {} }).flags, doneR = l.rounds.filter(r => r.every(c => fl[l.ents[c].flag])).length;
    const prev = L; L = l; const open = roundsOpen(); L = prev;
    return `  ·  ${doneR} of ${l.rounds.length} rounds done` + (open > doneR ? '  ·  next round ready' : '');
  }
  const hasAssessment = () => window.QUESTIONS.some(q => q.war === 'assessment');
  // A level opens when the one before it is finished. The assessment chapter does not hold the others back until its questions exist.
  const unlocked = i => { let j = i - 1; while (j > 0 && window.LEVELS[j].rounds) j--; return i === 0 || Learn.levelDone(window.LEVELS[j].id); };   // the Archive Trials (rounds) never hold a chapter back
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function renderMenu() {
    const el = $('menu'); el.style.display = 'block'; el.scrollTop = 0;
    el.className = 'panel' + (M.view === 'dispatch' || M.view === 'dadone' ? ' dx' : '');   // Dad's Dispatch uses a wider panel
    if (M.view === 'report') {
      const rows = Learn.report(), ses = Learn.sessions(), miss = Learn.misses(20), fl = Learn.flagged();
      const areaRows = list => list.filter(a => a.n).map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.ga)}</td><td>${a.recentC} of last ${a.recentN}</td><td>${a.c} of ${a.n}</td><td>${a.act || ''}</td><td>${Learn.fmt(a.dollarsCents)}</td><td>${a.medianSec == null ? '' : a.medianSec}</td><td>${a.under3 == null ? '' : Math.round(a.under3 * 100) + '%'}</td><td>${a.rating ? stars(a.rating) + ' ' : ''}${a.label}</td></tr>`).join('');
      const areaTable = list => ['math', 'ela'].map(sub => { const r = areaRows(list.filter(a => a.subject === sub)); return r ? `<h2>${sub === 'math' ? 'Math' : 'Reading and language'}</h2><table><tr><th>Skill area</th><th>Georgia domain</th><th>Recent</th><th>All</th><th>of which hands-on</th><th>Dollars earned</th><th>Median seconds</th><th>Under 3 s</th><th>Rating</th></tr>${r}</table>` : ''; }).join('');
      const assess = Learn.areaReport(true);
      el.innerHTML = '<h1>Progress</h1><div class="sub">↑ ↓ scroll · ▢ save report file · ✕ back</div>' + gradeBadge(true) + moneyReportHtml() + (window.Writing ? window.Writing.reportHtml() : '') +
        (rows.length ? (assess.some(a => a.n) ? '<h2>Assessment chapter only</h2>' + areaTable(assess) + '<h2>All play so far</h2>' : '') + areaTable(Learn.areaReport()) +
          '<h2>By standard (weakest first)</h2><table><tr><th>Skill</th><th>Correct</th><th>Level</th><th></th></tr>' + rows.map(r =>
          `<tr><td>${esc(r.skill.replace(/_/g, ' '))}</td><td>${r.correct} of ${r.attempts}</td><td>${r.level}</td><td>${r.needsReview ? 'practicing' : 'strong'}</td></tr>`).join('') + '</table>' +
          '<h2>Sessions</h2><table>' + ses.map(x => `<tr><td>${esc(x.date)}</td><td>${x.minutes} min</td><td>${x.correct} of ${x.n} correct</td></tr>`).join('') + '</table>' +
          '<h2>Recent misses</h2>' + (miss.map(m => `<div class="card"><b>${esc(m.prompt)}</b><br>Chose: ${esc(m.choices[m.chosen])} · Answer: ${esc(m.choices[m.answer])}</div>`).join('') || 'None.') +
          (fl.length ? '<h2>Questions marked as having a problem</h2>' + fl.map(m => `<div class="card"><b>${esc(m.prompt)}</b><br>${esc(m.id || m.skill)}</div>`).join('') : '')
          : 'No questions answered yet.');
      return;
    }
    if (M.view === 'story') {
      const ch = (window.STORY && window.STORY.chapters) || {};
      el.innerHTML = '<h1>The story so far</h1><div class="sub">↑ ↓ scroll · ✕ back</div>' +
        (window.LEVELS.filter(l => Learn.levelDone(l.id) && ch[l.id] && ch[l.id].recap).map(l => `<div class="card"><b>${esc(l.title)}</b><br>${esc(ch[l.id].recap)}</div>`).join('') || esc((window.STORY && window.STORY.opening) || 'The story begins when you finish the first chapter.'));
      return;
    }
    if (M.view === 'journal') {
      const j = Learn.journal();
      const facts = j.filter(f => !f.quote), words = j.filter(f => f.quote && quoteOf(f.quote));
      el.innerHTML = '<h1>Field journal</h1><div class="sub">True facts and real people\'s own words, collected on missions. ↑ ↓ scroll · ✕ back</div>' +
        (facts.map(f => `<div class="card"><b>${esc(f.level)}</b><br>${esc(f.text)}<br><span class="src">${esc(f.src)}</span></div>`).join('') || (words.length ? '' : 'No facts collected yet.')) +
        (words.length ? '<h2>Their own words</h2>' + words.map(f => { const c = quoteOf(f.quote);
          return `<div class="card qcard"><b>${esc(f.level)}</b> <span class="qtag">Real person</span><br><span class="qtext">&ldquo;${esc(quoteShown(c))}&rdquo;</span><br>${esc(c.person)} ${c.how} this. ${esc([c.date, c.place].filter(Boolean).join(' · '))}<br><span class="src">From: ${esc(c.title)} ${esc(c.url)}</span></div>`; }).join('') : '');
      return;
    }
    if (M.view === 'workbench') return renderWorkbench(el);
    if (M.view === 'roll') {
      const full = Learn.codeFull(), names = (SD().roll || []).filter(r => !r.after || Learn.levelDone(r.after));
      el.innerHTML = '<h1>Roll of Scouts</h1><div class="sub">The first page of the Book of Record. Every scout\'s name is on it. ✕ back</div>' +
        names.map(r => `<div class="card roll">${esc(r.name)}</div>`).join('') +
        (full ? `<div class="card roll me">${esc(full)}</div>` : '<div class="card roll">Your codename is written here at the end of Training Camp.</div>');
      return;
    }
    if (M.view === 'parent') return renderParent(el);
    if (M.view === 'letter') return renderLetter(el);
    if (M.view === 'wallet') return renderWalletScreen(el);
    if (M.view === 'wlist') return renderWList(el);
    if (M.view === 'wview') return renderWView(el);
    if (M.view === 'dispatch') return renderDispatch(el);
    if (M.view === 'dadone') return renderDadOne(el);
    const items = [...window.LEVELS.map((l, i) => ({ act: 'level', i, text: `${l.title}${l.year ? '  ·  ' + l.year : ''}${Learn.levelDone(l.id) ? '  ✓' : ''}${trialsNote(l)}`, locked: !unlocked(i) })),
      { act: 'report', text: 'Progress report' }, { act: 'journal', text: 'Field journal' }, { act: 'story', text: 'The story so far' }, { act: 'roll', text: 'Roll of Scouts' },
      { act: 'restore', text: 'Restore progress from a backup file' }, { act: 'voices', text: 'Voices: ' + (voiceOn() ? 'on' : 'off') }, { act: 'voiceSpeed', text: 'Voice speed: ' + voiceSpeed() + 'x' },
      ...(window.Coop ? [{ act: 'coop', text: 'Co-op (two controllers): ' + (coopOn() ? 'on' : 'off') }] : []),
      benchOpen() ? { act: 'workbench', text: `Workbench  ·  ${Learn.fmt(Learn.walletTotal())} to spend` } : { act: 'workbench', text: 'Workbench (closed during the Archive Trials)', locked: true }];
    M.n = items.length; M.items = items;
    el.innerHTML = '<h1>American Wars</h1>' + gradeBadge(false) + (window.Writing ? window.Writing.menuLine() : '') + (M.notice ? `<div class="wbmsg">${esc(M.notice)}</div>` : '') +
      '<div class="sub">↑ ↓ choose · ✕ select · ▢ action · OPTIONS menu · F fullscreen</div>' +
      items.map((it, i) => `<div class="item${i === M.sel ? ' sel' : ''}${it.locked ? ' locked' : ''}">${it.locked ? '🔒 ' : ''}${esc(it.text)}</div>`).join('');
    const cur = el.querySelectorAll ? el.querySelectorAll('.item')[M.sel] : null; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  const moneyReportHtml = () => {
    const m = Learn.moneyReport(), src = Object.keys(m.bySource).map(k => `${esc(k)} ${Learn.fmt(m.bySource[k])}`).join(', ');
    return `<h2>Dollars</h2><div class="card">Earned ${Learn.fmt(m.earnedCents)}${src ? ' (' + src + ')' : ''}. Spent ${Learn.fmt(m.spentCents)}. In the wallet ${Learn.fmt(m.balanceCents)}. ` +
      `Added or removed by a parent: ${Learn.fmt(m.adjustedCents)}${m.opening ? `. Opening balance from stars: ${Learn.fmt(m.opening.cents)}` : ''}.</div>`;
  };
  // ---------- workbench: spend dollars on upgrades; skill badges listed below ----------
  // A row shows once its chapter (`opens`) has been entered. Rows without `opens` always show.
  const shopRows = () => Learn.UPGRADES.filter(u => { const i = u.opens ? window.LEVELS.findIndex(l => l.id === u.opens) : -1; return i < 0 || unlocked(i); });
  // Scout's Colors and Pulse Colors: pressing buy on an owned row steps to the next choice (setting 'look' or 'pulse').
  function cycleChoice(what) {
    const set = what === 'look' ? COATS : PULSES, n = set.length + (what === 'look' ? 1 : 0), i = ((Learn.setting(what, 0) | 0) + 1) % n;
    Learn.setSetting(what, i);
    if (what === 'look' && L && window.R3D && R3D.setLook) R3D.setLook(playerLook());
    return what === 'look' ? (i ? `Coat: ${COATS[i - 1][0]}.` : 'Coat: the chapter\'s own.') : `Pulse: ${PULSES[i][0]}.`;
  }
  const benchOpen = () => !(L && L.id === 'assessment');   // no spending in the Archive Trials
  const pips = (k, max) => '●'.repeat(k) + '○'.repeat(max - k);
  function renderWorkbench(el) {
    const U = shopRows(), B = Learn.BADGES, bank = Learn.walletTotal();
    const row = (i, inner) => `<div class="item wb${i === M.wsel ? ' sel' : ''}">${inner}</div>`;
    el.innerHTML = `<h1>Workbench</h1><div class="sub">↑ ↓ choose · ✕ buy · ○ back. The game makes change, so any pieces will do.</div>` +
      `<div class="wbwallet">Your wallet: ${Learn.moneyHtml(Learn.wallet(), { empty: '$0.00' })}</div>` +
      (M.msg ? `<div class="wbmsg">${esc(M.msg)}</div>` : '') +
      U.map((u, i) => {
        const k = Learn.upLevel(u.id), max = u.price.length, p = Learn.upPrice(u.id), pl = p === null ? null : Learn.plan(p);
        const cost = p === null ? 'All done' : Learn.fmt(p) + (p > bank ? `<span class="wbneed"> (need ${Learn.fmt(p - bank)} more)</span>` : '');
        const takes = p === null ? '' : pl ? `<div class="wbtakes">Takes: ${Learn.moneyHtml(pl.used, { sm: true, total: false })}${pl.change ? ` <span class="wbneed">change back ${Learn.fmt(pl.change)}</span>` : ''}</div>` : '';
        return row(i, `<div class="wbtop"><b>${esc(u.name)}</b> <span class="wbpips">${pips(k, max)}</span><span class="wbcost">${cost}</span></div><div class="wbwhat">${esc(u.what)}</div>${u.fact ? `<div class="wbwhat">True fact (${esc(u.fact.id)}): ${esc(u.fact.text)}</div>` : ''}${takes}`);
      }).join('') +
      '<h2>Skill badges</h2><div class="sub">Reach "Strong" in a skill to earn its badge. A badge stays yours.</div>' +
      B.map((b, j) => {
        const on = Learn.hasBadge(b.id);
        return row(U.length + j, `<div class="wbtop"><b>${on ? '🏅 ' : '🔒 '}${esc(b.name)}</b><span class="wbcost">${on ? 'Unlocked' : 'Locked'}</span></div><div class="wbwhat">${esc(b.what)}   Skill: ${esc(areaName(b.area))}</div>`);
      }).join('');
    const cur = el.querySelectorAll ? el.querySelectorAll('.wb')[M.wsel] : null; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function stepWorkbench() {
    const U = shopRows(), n = U.length + Learn.BADGES.length;
    if (hit('up')) { M.wsel = (M.wsel + n - 1) % n; M.msg = ''; renderMenu(); }
    if (hit('down')) { M.wsel = (M.wsel + 1) % n; M.msg = ''; renderMenu(); }
    if (hit('a') && M.wsel < U.length) {
      const u = U[M.wsel], p = Learn.upPrice(u.id);
      if (p === null) M.msg = u.cycle ? cycleChoice(u.cycle) : u.cat === 'weapons' ? `${u.name} is yours. ▲ fires it, R1 changes weapon.` : `${u.name} is already at the top level.`;
      else { const b = Learn.buy(u.id);
        M.msg = b ? `${u.cat === 'weapons' ? 'You bought ' + u.name : 'You built ' + u.name + ' level ' + Learn.upLevel(u.id)}! Paid ${Learn.pieceNames(b.paid)}.` + (b.change ? ` Change back: ${Learn.fmt(b.change)}.` : '')
          : `${u.name} costs ${Learn.fmt(p)}. Earn ${Learn.fmt(p - Learn.walletTotal())} more by finishing stages.`; }
      renderMenu();
    }
    if (hit('b') || hit('start')) { M.view = 'main'; M.msg = ''; renderMenu(); }
  }
  function stepMenu() {
    if (M.view === 'workbench') return stepWorkbench();
    if (M.view === 'parent') return stepParent();
    if (M.view === 'wallet') return stepWalletScreen();
    if (M.view === 'dispatch') return stepDispatch();
    if (M.view === 'dadone') return stepDadOne();
    if (M.view === 'wlist') return stepWList();
    if (M.view === 'wview') { if (hit('b') || hit('start')) closeWView(); return; }   // the note is typed; ○ goes back
    if (M.view === 'letter') { if (hit('b') || hit('start')) closeLetter(); return; }   // the letter editor is typed and clicked; ○ cancels
    if (M.view !== 'main') {
      const el = $('menu');
      if (hit('up')) el.scrollTop -= 90; if (hit('down')) el.scrollTop += 90;
      if (M.view === 'report' && hit('x')) Learn.download();
      if (hit('a') || hit('b')) { M.view = 'main'; renderMenu(); }
      return;
    }
    if (hit('up')) { M.sel = (M.sel + M.n - 1) % M.n; renderMenu(); }
    if (hit('down')) { M.sel = (M.sel + 1) % M.n; renderMenu(); }
    if (hit('a')) {
      const it = M.items[M.sel];
      if (it.act === 'report' || it.act === 'journal' || it.act === 'story' || it.act === 'roll') { M.view = it.act; renderMenu(); }
      else if (it.act === 'restore') {   // pick a report file saved earlier; its contents replace the save in this browser
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
        inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { if (Learn.restore(String(rd.result))) location.reload(); else alert('That file is not a Study Game report.'); }; rd.readAsText(f); };
        inp.click();
      }
      else if (it.act === 'voices') { Learn.setSetting('voices', !voiceOn()); renderMenu(); }
      else if (it.act === 'voiceSpeed') { Learn.setSetting('voiceSpeed', SPEEDS[(SPEEDS.indexOf(voiceSpeed()) + 1) % SPEEDS.length]); renderMenu(); }
      else if (it.act === 'coop') { setCoop(!coopOn()); renderMenu(); }
      else if (it.act === 'workbench') {
        if (benchOpen()) { const nb = Learn.checkBadges(); M.view = 'workbench'; M.wsel = 0; M.msg = nb.map(b => `New badge: ${b.name}! ${b.what}`).join('  '); renderMenu(); }
      }
      else if (it.act === 'level' && unlocked(it.i)) { $('menu').style.display = 'none'; loadLevel(it.i); }
    }
  }

  // ---------- parent screen (hidden: see openParent callers in loop and pollPad, and LEVEL_FORMAT.md) ----------
  // Sets or changes the codename and holds a parent's own letters. Everything here lives only in the save.
  const WHEN = { any: 'Any time', start: 'Start of a chapter', return: 'Coming back to the game', hard: 'After a hard stage', done: 'Level finished' };
  function openParent() { stopVoice(); $('dialog').style.display = 'none'; $('hud').style.display = $('prog').style.display = 'none'; mode = 'menu'; M = { sel: 0, view: 'parent', psel: 0 }; renderMenu(); }
  const parentItems = () => [{ act: 'code' }, { act: 'dispatch' }, ...(window.Writing ? [{ act: 'writing' }] : []), { act: 'new' }, ...Learn.notes().map((n, i) => ({ act: 'edit', i })).filter(it => Learn.notes()[it.i].when !== 'writing'), { act: 'wallet' }, { act: 'leave' }];   // notes on his writing are edited under His writing
  function renderParent(el) {
    const its = parentItems(), full = Learn.codeFull(), L0 = SD().letters || {}, rk = dadRank();
    const text = it => it.act === 'code' ? `Codename: <b>${full ? esc(full) : 'not chosen yet'}</b>   (✕ choose ${full ? 'a new one' : 'it now'})`
      : it.act === 'dispatch' ? `🎙 Dad's Dispatch: record your voice for the letters   <span class="when">${rk.done} of ${rk.total} recorded · ${esc(rk.name)}</span>`
      : it.act === 'writing' ? `✎ His writing: read what he typed and send him a note from Dad   <span class="when">${Learn.writing().length} pieces · writing level ${Learn.writeLevel()} of 8</span>`
      : it.act === 'wallet' ? `Wallet: add or remove   <span class="when">${Learn.fmt(Learn.walletTotal())} now</span>`
      : it.act === 'new' ? '✎ Write a new letter' : it.act === 'leave' ? 'Leave the parent screen'
      : (n => `<span class="when">${esc(WHEN[n.when] || WHEN.any)}</span> ${esc(n.text.length > 90 ? n.text.slice(0, 90) + '…' : n.text)}`)(Learn.notes()[it.i]);
    el.innerHTML = '<h1>Parent screen</h1><div class="sub">For grown-ups. ↑ ↓ choose · ✕ select · ○ leave. The codename and your letters are kept only in this browser\'s save and in backup files. Recordings made in Dad\'s Dispatch play only in this browser until their files are added to the game. Your letters are shown in place of the built-in ones. Type {name} in a letter to put in the codename.</div>' +
      its.map((it, i) => `<div class="item pitem${i === M.psel ? ' sel' : ''}">${text(it)}</div>`).join('') +
      '<h2>Built-in letters (used when you have written none for that moment)</h2>' +
      Object.keys(L0).map(k => `<div class="card"><b>${esc(WHEN[k] || k)}</b><br>${L0[k].map(t => esc(fill(t))).join('<br>')}</div>`).join('');
    const rows = el.querySelectorAll ? el.querySelectorAll('.pitem') : [];
    rows.forEach && rows.forEach((d, i) => { d.onclick = () => { M.psel = i; parentAct(); }; });   // the mouse works here too
    const cur = rows[M.psel]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function stepParent() {
    const its = parentItems(), n = its.length;
    if (hit('up')) { M.psel = (M.psel + n - 1) % n; renderMenu(); }
    if (hit('down')) { M.psel = (M.psel + 1) % n; renderMenu(); }
    if (hit('b') || hit('start')) { M = { sel: 0, view: 'main' }; renderMenu(); return; }
    if (hit('a')) parentAct();
  }
  function parentAct() {
    {
      const it = parentItems()[M.psel]; if (!it) return;
      if (it.act === 'dispatch') openDispatch();
      else if (it.act === 'code') { const back = () => { mode = 'menu'; M.view = 'parent'; $('hud').style.display = $('prog').style.display = 'none'; renderMenu(); }; namingCeremony(back, back, { quick: true }); }
      else if (it.act === 'writing') { M = { view: 'wlist', wsel: 0 }; renderMenu(); }
      else if (it.act === 'wallet') { M = { view: 'wallet', psel: M.psel, wd: 3, wpend: {}, msg: '', wnote: '' }; renderMenu(); }
      else if (it.act === 'new') { M.view = 'letter'; M.edit = null; renderMenu(); }
      else if (it.act === 'edit') { M.view = 'letter'; M.edit = it.i; renderMenu(); }
      else { M = { sel: 0, view: 'main' }; renderMenu(); }
    }
  }
  // Parent wallet screen: add or remove money by piece. What he earned is never changed; each change is a line in S.money.adjust.
  const pendNet = () => Object.keys(M.wpend).reduce((a, k) => a + (+k) * M.wpend[k], 0);
  function renderWalletScreen(el) {
    const m = Learn.moneyReport(), D = Learn.DENOMS, when = t => new Date(t).toLocaleString();
    el.innerHTML = '<h1>Wallet</h1><div class="sub">For grown-ups. ← → choose a piece · ↑ add one · ↓ take one away · ✕ apply · ○ back. Money added or removed here is logged apart from what he earned. Removing money gives change from the pieces held.</div>' +
      `<div class="wbwallet">In the wallet: ${Learn.moneyHtml(Learn.wallet(), { empty: '$0.00' })}</div>` +
      `<div class="card">Earned ${Learn.fmt(m.earnedCents)}. Spent ${Learn.fmt(m.spentCents)}. Added or removed by a parent ${Learn.fmt(m.adjustedCents)}.${m.opening ? ' Opening balance from stars ' + Learn.fmt(m.opening.cents) + '.' : ''}</div>` +
      '<div class="wrow">' + D.map((d, i) => `<span class="wden${i === M.wd ? ' sel' : ''}" data-i="${i}">${d >= 100 ? '$' + d / 100 : d + '¢'}${M.wpend[d] ? ' <b>' + (M.wpend[d] > 0 ? '+' : '') + M.wpend[d] + '</b>' : ''}</span>`).join('') + '</div>' +
      `<div class="card">Pending change: <b>${pendNet() > 0 ? '+' : ''}${Learn.fmt(pendNet())}</b> <button id="wapply">Apply</button></div>` +
      `<div class="lrow">Note (optional): <input id="wnote" type="text" maxlength="120" size="40"></div>` +
      (M.msg ? `<div class="wbmsg">${esc(M.msg)}</div>` : '') +
      '<h2>Last purchases</h2>' + (m.purchases.map(p => `<div class="card">${esc(when(p.t))}: ${esc((Learn.UPGRADES.find(u => u.id === p.id) || { name: p.id }).name)} level ${p.level}, ${Learn.fmt(p.cents)}</div>`).join('') || 'None.') +
      '<h2>Changes by a parent</h2>' + (m.adjust.map(a => `<div class="card">${esc(when(a.t))}: ${a.cents > 0 ? '+' : ''}${Learn.fmt(a.cents)}${a.note ? ', ' + esc(a.note) : ''}</div>`).join('') || 'None.');
    const nt = $('wnote'); if (nt) { nt.value = M.wnote || ''; nt.oninput = () => { M.wnote = nt.value; }; nt.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); applyWallet(); } else if (e.key === 'Escape') { e.preventDefault(); nt.blur(); } }; }
    const ap = $('wapply'); if (ap) ap.onclick = applyWallet;
    if (el.querySelectorAll) el.querySelectorAll('.wden').forEach((d, i) => { d.onclick = () => { M.wd = i; renderMenu(); }; });
  }
  function applyWallet() {
    const add = {}; let up = 0, down = 0;
    for (const k in M.wpend) { if (M.wpend[k] > 0) { add[k] = M.wpend[k]; up += +k * M.wpend[k]; } else if (M.wpend[k] < 0) down += -(+k) * M.wpend[k]; }
    const note = M.wnote || ''; let ok = true;
    if (up) Learn.adjust(up, note, add);
    if (down && !Learn.adjust(-down, note)) ok = false;
    M.msg = !up && !down ? 'Nothing to apply.' : ok ? 'Done. The change is logged.' : 'The wallet does not hold that much to remove.';
    if (ok) { M.wpend = {}; M.wnote = ''; } renderMenu();
  }
  function stepWalletScreen() {
    const D = Learn.DENOMS;
    if (hit('left')) { M.wd = (M.wd + D.length - 1) % D.length; renderMenu(); }
    if (hit('right')) { M.wd = (M.wd + 1) % D.length; renderMenu(); }
    if (hit('up')) { const d = D[M.wd]; M.wpend[d] = (M.wpend[d] || 0) + 1; if (!M.wpend[d]) delete M.wpend[d]; M.msg = ''; renderMenu(); }
    if (hit('down')) { const d = D[M.wd]; M.wpend[d] = (M.wpend[d] || 0) - 1; if (!M.wpend[d]) delete M.wpend[d]; M.msg = ''; renderMenu(); }
    if (hit('a')) applyWallet();
    if (hit('b') || hit('start')) { M = { sel: 0, view: 'parent', psel: M.psel }; renderMenu(); }
  }
  function renderLetter(el) {
    const n = M.edit != null ? Learn.notes()[M.edit] : null, take = n ? Learn.dad.forText(n.text) : null;
    el.innerHTML = `<h1>${n ? 'Change a letter' : 'New letter'}</h1><div class="sub">Type with the keyboard. Ctrl + Enter saves, Esc cancels (or ○ on the controller). Saving an empty letter deletes it.</div>` +
      '<textarea id="ltext" rows="6"></textarea><div class="lrow">Show it: <select id="lwhen">' + Object.keys(WHEN).map(k => `<option value="${k}">${WHEN[k]}</option>`).join('') + '</select></div>' +
      `<div class="lrow" id="lbtns"><button id="lsave">Save</button> <button id="lcancel">Cancel</button>${n ? ` <button id="ldel">Delete this letter${take ? ' and its recording' : ''}</button>` : ''}</div>` +
      '<div class="lrow dxwarn" id="lwarn" style="display:none"></div>';
    const ta = $('ltext'), wh = $('lwhen');
    ta.value = n ? n.text : ''; wh.value = n ? (n.when || 'any') : 'any';
    // A recording belongs to the words it was made for. Changing the words never carries it over by itself:
    // a take recorded in this browser moves only if the parent chooses so; a clip in the game files stops playing.
    const used = t => dadLetters().filter(x => x.text === t).length;   // the same words in another letter keep the recording
    const keep = () => {
      const old = n ? n.text : null, nu = String(ta.value || '').trim(), when = wh.value;
      const tk = old != null && nu !== old && used(old) <= 1 ? Learn.dad.forText(old) : null;
      const clip = old != null && nu !== old && Learn.dad.fileFor(old);
      if (!nu) { Learn.saveNote(M.edit, nu, when); if (tk) Learn.dad.del(tk.key).catch(() => {}); return closeLetter(); }
      if (!tk && !clip) { Learn.saveNote(M.edit, nu, when); return closeLetter(); }
      const w = $('lwarn'); w.style.display = 'block'; $('lbtns').style.display = 'none';
      w.innerHTML = (tk ? 'This letter has your recorded voice for the old words. A recording does not follow changed words by itself. ' : '') +
        (clip ? `The game files hold a clip for the old words (${esc(clip)}). It will not play for the new words until you record them. ` : '') +
        (tk ? '<br><button id="lkeeprec">Keep my recording for the new words</button> <button id="ldroprec">Delete the recording</button> ' : '<br><button id="lsaveanyway">Save the new words</button> ') +
        '<button id="lbackedit">Keep editing</button>';
      const done = () => { Learn.saveNote(M.edit, nu, when); closeLetter(); };
      if (tk) { $('lkeeprec').onclick = () => Learn.dad.move(old, nu, when).catch(() => {}).then(done); $('ldroprec').onclick = () => Learn.dad.del(tk.key).catch(() => {}).then(done); }
      else $('lsaveanyway').onclick = done;
      $('lbackedit').onclick = () => { w.style.display = 'none'; $('lbtns').style.display = 'block'; if (ta.focus) ta.focus(); };
    };
    $('lsave').onclick = keep; $('lcancel').onclick = closeLetter;
    if (n) $('ldel').onclick = () => { const k = take && used(n.text) <= 1 ? take.key : null; Learn.deleteNote(M.edit); if (k) Learn.dad.del(k).catch(() => {}); closeLetter(); };
    ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); keep(); } else if (e.key === 'Escape') { e.preventDefault(); closeLetter(); } };
    if (ta.focus) setTimeout(() => ta.focus(), 0);
  }
  function closeLetter() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); M.view = 'parent'; M.edit = null; M.psel = Math.min(M.psel, parentItems().length - 1); renderMenu(); }

  // ---------- parent screen: His writing (the list and a note from Dad on one piece; text from js/writing.js) ----------
  // Dad's note is kept with the other parent letters (when: 'writing') and shown to him once as a letter, with the piece quoted.
  const backToParent = () => { M = { sel: 0, view: 'parent', psel: 2 }; renderMenu(); };
  function renderWList(el) {
    const rows = window.Writing.listRows(); M.wsel = Math.min(M.wsel, rows.length - 1);
    el.innerHTML = window.Writing.listHtml(M.wsel);
    const cur = el.querySelectorAll ? el.querySelectorAll('.item')[M.wsel] : null; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function stepWList() {
    const rows = window.Writing.listRows(), n = rows.length, r = rows[M.wsel] || {};
    if (hit('up')) { M.wsel = (M.wsel + n - 1) % n; renderMenu(); }
    if (hit('down')) { M.wsel = (M.wsel + 1) % n; renderMenu(); }
    if (r.act === 'level' && (hit('left') || hit('right'))) { Learn.setWriteLevel(Learn.writeLevel() + (hit('right') ? 1 : -1)); renderMenu(); }
    if (hit('b') || hit('start')) return backToParent();
    if (hit('a')) {
      if (r.act === 'back') backToParent();
      else if (r.act === 'spell') { Learn.setSetting('writeSpell', !Learn.setting('writeSpell', false)); renderMenu(); }
      else if (r.act === 'piece') { M = { view: 'wview', wid: r.p.id, wsel: M.wsel }; renderMenu(); }
    }
  }
  function renderWView(el) {
    const p = Learn.writing().find(x => x.id === M.wid), n = p ? Learn.writingNote(p.id) : null; if (!p) return closeWView();
    el.innerHTML = window.Writing.pieceHtml(p) + '<h2>A note from Dad</h2><div class="sub">He sees it as a letter from Dad the next time he starts or comes back to a chapter, with this piece quoted under it. Ctrl + Enter saves, Esc goes back (or ○ on the controller). Saving an empty note removes it.</div>' +
      '<textarea id="wnote" rows="5"></textarea><div class="lrow" id="wnbtns"><button id="wnsave">Save the note</button> <button id="wnback">Back</button> <button id="wndel">Delete this piece</button></div>';
    const ta = $('wnote'); ta.value = n ? n.text : '';
    const save = () => { Learn.saveWritingNote(p.id, ta.value); closeWView(); };
    $('wnsave').onclick = save; $('wnback').onclick = closeWView;
    $('wndel').onclick = () => { if (M.sure) { Learn.deleteWriting(p.id); closeWView(); } else { M.sure = true; $('wndel').textContent = 'Click again to delete this piece'; } };
    ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); closeWView(); } };
    if (ta.focus) setTimeout(() => ta.focus(), 0);
  }
  function closeWView() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); M = { view: 'wlist', wsel: Math.min(M.wsel || 0, window.Writing.listRows().length - 1) }; renderMenu(); }

  // ---------- Dad's Dispatch: record Dad's voice for each letter (parent screen; ?view=dispatch opens it directly) ----------
  // Works on any computer with a microphone, with no codename or game progress, and writes nothing to the game save.
  // A kept take is kept in this browser (Learn.dad, IndexedDB) so it plays here at once, and is downloaded as
  // dad_NN.<ext> (NN = 01 to 18 in story.js order) to be added to the game files: audio/dad/ and audio/dad/manifest.js.
  const DX_KEYS = ['Space', 'Enter', 'NumpadEnter', 'Backspace', 'KeyP'];
  const MISSIONS = [
    { kind: 'start', name: 'Starting a chapter', when: 'Plays when he begins a chapter.' },
    { kind: 'return', name: 'Welcome back', when: 'Plays when he comes back to the game.' },
    { kind: 'hard', name: 'After a hard stage', when: 'Plays after a one-star stage, or after he loses every heart.' },
    { kind: 'done', name: 'Finishing a level', when: 'Plays when he finishes a level.' }];
  const RANKS = [[0, 'Rookie Dad'], [5, 'Field Reporter'], [10, 'Dispatch Rider'], [15, 'Courier General']], TOP_RANK = 'Chief of the Dispatch';
  // The built-in letters numbered 1 to 18 in story.js order (start, return, hard, done), then the parent's own letters.
  function dadLetters() {
    const L0 = SD().letters || {}, out = []; let num = 0;
    MISSIONS.forEach((m, mi) => (L0[m.kind] || []).forEach((text, i) => out.push({ text, kind: m.kind, mission: mi, n: i + 1, of: L0[m.kind].length, num: ++num })));
    const own = Learn.notes(); own.forEach((nt, i) => out.push({ text: nt.text, kind: nt.when || 'any', mission: MISSIONS.length, n: i + 1, of: own.length, own: true }));
    return out;
  }
  const dadDone = lt => !!(Learn.dad.forText(lt.text) || Learn.dad.fileFor(lt.text));
  const dadFileName = lt => lt.own ? 'dad_own_' + Learn.dad.key(lt.text).slice(1) : 'dad_' + String(lt.num).padStart(2, '0');
  const dadScript = t => esc(String(t)).replace(/\{(full)?name\}/g, '<span class="dxscout">scout</span>');
  function dadRank() {
    const all = dadLetters().filter(x => !x.own), done = all.filter(dadDone).length;
    let name = RANKS[0][1], next = null;
    for (const [k, r] of RANKS) if (done >= k) name = r; else if (!next) next = [k, r];
    if (all.length && done >= all.length) { name = TOP_RANK; next = null; } else if (!next) next = [all.length, TOP_RANK];
    return { done, total: all.length, name, next };
  }
  const extOf = type => /mp4|m4a|aac/.test(type) ? 'm4a' : /mpeg|mp3/.test(type) ? 'mp3' : /ogg/.test(type) ? 'ogg' : /wav/.test(type) ? 'wav' : 'webm';
  function downloadTake(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    if (document.body && document.body.appendChild) document.body.appendChild(a); a.click(); if (a.remove) a.remove();
  }
  function openDispatch() {
    stopVoice(); $('dialog').style.display = 'none'; $('hud').style.display = $('prog').style.display = 'none'; mode = 'menu';
    M = { view: 'dispatch', dsel: 0 }; renderMenu();
    Learn.dad.ready.then(() => { if (mode === 'menu' && (M.view === 'dispatch' || M.view === 'dadone')) renderMenu(); });   // takes load from storage a moment later
  }
  const dispatchRows = () => [...dadLetters().map((lt, i) => ({ act: 'letter', i, lt })),
    ...Learn.dad.list().filter(r => !dadLetters().some(x => x.text === r.text)).map(r => ({ act: 'orphan', r })), { act: 'back' }];
  function renderDispatch(el) {
    const lts = dadLetters(), rk = dadRank(), rows = dispatchRows(); M.dsel = Math.min(M.dsel, rows.length - 1);
    const row = (r, i, inner) => `<div class="item dxrow${i === M.dsel ? ' sel' : ''}" data-dx="${i}">${inner}</div>`;
    let html = `<h1>Dad's Dispatch</h1><div class="dxrank"><span class="dxbadge">${esc(rk.name)}</span><span class="dxcount">${rk.done} of ${rk.total} letters recorded</span>` +
      `<span class="dxnext">${rk.next ? `${rk.next[0] - rk.done} more to ${esc(rk.next[1])}` : 'Every letter recorded'}</span></div>` +
      `<div class="dxstars">${lts.filter(x => !x.own).map(x => dadDone(x) ? '<b>★</b>' : '☆').join('')}</div>` +
      (M.msg ? `<div class="wbmsg">${esc(M.msg)}</div>` : '') +
      '<div class="dxhow">Click a letter, press <b>Space</b> to record and <b>Space</b> to stop, listen, then <b>Enter</b> to keep or <b>Backspace</b> to redo. ' +
      'Each kept take downloads as a file (dad_01 to dad_18). <b>A take plays only in this browser on this computer</b> until its file is added to the game files; then it plays on every device. ↑ ↓ and Enter work too; Esc goes back.</div>' +
      (Learn.dad.available() ? '' : '<div class="dxwarn">This browser cannot keep takes (a private window?). Takes still download as files.</div>');
    const groups = [...MISSIONS.map((m, mi) => ({ mi, title: `Mission ${mi + 1}: ${m.name}`, when: m.when })), { mi: MISSIONS.length, title: 'Your own letters', when: 'The letters you wrote on the parent screen. They play only from a take recorded here, or once added to the game files.' }];
    for (const g of groups) {
      const idx = rows.map((r, i) => r.act === 'letter' && r.lt.mission === g.mi ? i : -1).filter(i => i >= 0); if (!idx.length) continue;
      const d = idx.filter(i => dadDone(rows[i].lt)).length;
      html += `<div class="dxm"><div class="dxmt"><b>${esc(g.title)}</b><span>${d} of ${idx.length} recorded</span></div><div class="dxbar"><div style="width:${Math.round(100 * d / idx.length)}%"></div></div><div class="dxwhen">${esc(g.when)}</div>` +
        idx.map(i => { const lt = rows[i].lt; return row(rows[i], i, `<span class="dxst">${dadDone(lt) ? '★' : '☆'}</span><span class="dxnum">${lt.own ? '' : lt.num + '.'}</span> ${dadScript(lt.text)}`); }).join('') + '</div>';
    }
    const orph = rows.map((r, i) => r.act === 'orphan' ? i : -1).filter(i => i >= 0);
    if (orph.length) html += '<h2>Takes for words no longer in any letter (they never play; ✕ or click deletes one)</h2>' + orph.map(i => row(rows[i], i, `🗑 ${esc(rows[i].r.text)}`)).join('');
    html += row(rows[rows.length - 1], rows.length - 1, 'Back to the parent screen');
    el.innerHTML = html;
    const els = el.querySelectorAll ? el.querySelectorAll('[data-dx]') : [];
    els.forEach && els.forEach(d => { d.onclick = () => { M.dsel = +d.getAttribute('data-dx'); dispatchAct(); }; });
    const cur = el.querySelectorAll ? el.querySelectorAll('.dxrow')[M.dsel] : null; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function dispatchAct() {
    const r = dispatchRows()[M.dsel]; if (!r) return;
    if (r.act === 'letter') openDadLetter(r.i);
    else if (r.act === 'orphan') Learn.dad.del(r.r.key).catch(() => {}).then(() => renderMenu());
    else { M = { sel: 0, view: 'parent', psel: 1 }; renderMenu(); }
  }
  function stepDispatch() {
    const n = dispatchRows().length;
    if (hit('up')) { M.dsel = (M.dsel + n - 1) % n; renderMenu(); }
    if (hit('down')) { M.dsel = (M.dsel + 1) % n; renderMenu(); }
    if (hit('a')) dispatchAct();
    else if (hit('b') || hit('start')) { M = { sel: 0, view: 'parent', psel: 1 }; renderMenu(); }
  }
  function openDadLetter(i, msg) { stopVoice(); M = { view: 'dadone', cur: i, D: { state: 'idle' }, bsel: 0, msg: msg || '' }; renderMenu(); }
  function renderDadOne(el) {
    const lts = dadLetters(), lt = lts[M.cur], D = M.D, take = Learn.dad.forText(lt.text), file = Learn.dad.fileFor(lt.text), rk = dadRank();
    const g = lt.own ? 'Your own letter' : `Mission ${lt.mission + 1}: ${MISSIONS[lt.mission].name}`;
    const btns = D.state === 'recording' ? [['stop', '■ Stop', 'Space']]
      : D.state === 'take' ? [['playtake', '▶ Play it back', 'P'], ['keep', '✓ Keep', 'Enter'], ['redo', '↺ Redo', 'Backspace'], ['discard', 'Discard']]
      : [['rec', '● Record', 'Space'], ...(take || file ? [['play', '▶ Play saved', 'P']] : []), ['import', 'Use an audio file instead'], ...(take ? [['del', 'Delete the take in this browser']] : []),
        ['prev', '◀ Previous letter'], ['next', 'Next letter ▶'], ['back', 'Back to the list', 'Esc']];
    M.btns = btns; if (M.bsel >= btns.length) M.bsel = 0;
    const when = x => new Date(x).toLocaleString();
    const status = D.state === 'recording' ? '<span class="dxrecdot">●</span> Recording <span id="dxtimer">0:00</span>   (Space to stop)'
      : D.state === 'take' ? 'Listen back. Enter keeps it, Backspace records it again.'
      : take ? `★ Recorded in this browser on ${esc(when(take.t))}` : file ? `★ In the game files: ${esc(file)}` : '☆ Not recorded yet';
    el.innerHTML = `<div class="dxtop"><span class="dxbadge small">${esc(rk.name)}</span> ${rk.done} of ${rk.total} recorded   ·   ${esc(g)}   ·   letter ${lt.n} of ${lt.of}</div>` +
      `<div class="dxscript">${dadScript(lt.text)}</div>` +
      '<div class="dxsay">Read it aloud. Say "scout" where the codename goes: on screen he sees his codename. "Love, Dad" is part of the recording.</div>' +
      `<div class="dxstatus">${status}</div>` + (M.msg ? `<div class="wbmsg">${esc(M.msg)}</div>` : '') +
      '<div class="dxbtns">' + btns.map(([id, label, k], i) => `<button class="dxb${i === M.bsel ? ' sel' : ''}" data-b="${id}">${label}${k ? ` <span class="dxkey">${k}</span>` : ''}</button>`).join('') + '</div>' +
      `<div class="dxfile">Kept takes download as <b>${dadFileName(lt)}</b> (.webm, .m4a or the file's own type). Key in audio/dad/manifest.js: <b>${Learn.dad.key(lt.text)}</b></div>`;
    const bs = el.querySelectorAll ? el.querySelectorAll('[data-b]') : [];
    bs.forEach && bs.forEach(b => { b.onclick = ev => { if (ev && ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur(); dadAct(b.getAttribute('data-b')); }; });
  }
  async function dxRecord() {
    stopVoice(); M.msg = '';
    const md = typeof navigator !== 'undefined' && navigator.mediaDevices, view = M;
    if (!md || !md.getUserMedia || typeof MediaRecorder === 'undefined') { M.msg = 'This browser cannot record. Use "Use an audio file instead".'; return renderMenu(); }
    let stream; try { stream = await md.getUserMedia({ audio: true }); } catch (e) { M.msg = 'The microphone was not allowed. Allow it for this page (the icon in the address bar), then press Record again.'; return renderMenu(); }
    if (M !== view || M.view !== 'dadone') { stream.getTracks().forEach(t => t.stop()); return; }   // left the letter while the browser asked
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks = [], D = { state: 'recording', rec: mr, t0: Date.now() };
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (D.cancel || M.D !== D) return;
      D.take = { blob: new Blob(chunks, { type: String(mr.mimeType || type || 'audio/webm').split(';')[0] }), source: 'mic' }; D.state = 'take'; M.bsel = 1; renderMenu();
      playDad(null, D.take.blob);   // plays the take back at once
    };
    M.D = D; M.bsel = 0; mr.start(); renderMenu();
  }
  function dxCancel() { const D = M.D; if (!D) return; D.cancel = true; try { if (D.rec && D.rec.state !== 'inactive') D.rec.stop(); } catch (e) {} stopVoice(); }
  function dxKeep() {
    const lt = dadLetters()[M.cur], take = M.D.take; if (!take) return;
    stopVoice(); const name = dadFileName(lt) + '.' + (take.ext || extOf(take.blob.type || '')), before = dadRank().name, cur = M.cur;
    downloadTake(name, take.blob);
    M.D = { state: 'saving' };
    return Learn.dad.put(lt.text, lt.kind, take.blob, take.source).then(() => true, () => false).then(ok => {
      const lts = dadLetters(), rk = dadRank(); let nx = -1;
      for (let k = 1; k < lts.length; k++) { const j = (cur + k) % lts.length; if (!dadDone(lts[j])) { nx = j; break; } }
      const msg = `Kept. ${name} is in your downloads.` + (ok ? '' : ' This browser could not keep a copy, so it does not play here.') + (rk.name !== before ? ` New rank: ${rk.name}!` : '');
      if (nx < 0) { M = { view: 'dispatch', dsel: cur, msg: msg + ' Every letter is recorded.' }; renderMenu(); }
      else openDadLetter(nx, msg + ' The next letter to record is open.');
    });
  }
  function dxImport() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*'; if (inp.style) inp.style.display = 'none';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (inp.remove) inp.remove(); if (!f || M.view !== 'dadone') return;
      const m = /\.([a-z0-9]{2,4})$/i.exec(f.name || '');
      M.D = { state: 'take', take: { blob: f, source: 'file', ext: m ? m[1].toLowerCase() : null } }; M.bsel = 1; M.msg = ''; renderMenu(); playDad(null, f);
    };
    if (document.body && document.body.appendChild) document.body.appendChild(inp); inp.click();
  }
  function dadAct(id) {
    const lts = dadLetters(), lt = lts[M.cur], D = M.D, take = Learn.dad.forText(lt.text), file = Learn.dad.fileFor(lt.text);
    if (D.state === 'saving') return;
    if (id === 'rec') return dxRecord();
    if (id === 'stop') { if (D.rec && D.rec.state !== 'inactive') D.rec.stop(); return; }
    if (id === 'playtake') return void (D.take && playDad(null, D.take.blob));
    if (id === 'play') return void playDad(take ? null : file, take && take.blob);
    if (id === 'keep') return dxKeep();
    if (id === 'redo') { stopVoice(); M.D = { state: 'idle' }; return dxRecord(); }
    if (id === 'discard') { stopVoice(); M.D = { state: 'idle' }; M.bsel = 0; return renderMenu(); }
    if (id === 'import') return dxImport();
    if (id === 'del') return void (take && Learn.dad.del(take.key).catch(() => {}).then(() => renderMenu()));
    if (id === 'prev' || id === 'next') { dxCancel(); return openDadLetter((M.cur + (id === 'next' ? 1 : lts.length - 1)) % lts.length); }
    if (id === 'back') { dxCancel(); const c = M.cur; M = { view: 'dispatch', dsel: c }; return renderMenu(); }
  }
  function stepDadOne() {
    const D = M.D, n = (M.btns || []).length;
    if (D.state === 'recording') {
      const s = Math.floor((Date.now() - D.t0) / 1000), txt = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), tm = $('dxtimer');
      if (tm && tm.textContent !== txt) tm.textContent = txt;
      if (s >= 180) dadAct('stop');   // three minutes at most
    }
    // Keyboard: Space records or stops (and records again after a take), Enter keeps a take, Backspace redoes it, P plays.
    if (hit('rawSpace')) return dadAct(D.state === 'recording' ? 'stop' : D.state === 'take' ? 'redo' : 'rec');
    if (hit('rawBackspace')) { if (D.state === 'take') dadAct('redo'); return; }
    if (hit('rawKeyP')) return dadAct(D.state === 'take' ? 'playtake' : 'play');
    if (hit('rawEnter') || hit('rawNumpadEnter')) return D.state === 'take' ? dadAct('keep') : n && dadAct(M.btns[M.bsel][0]);
    // Controller (and arrow keys): move along the buttons, ✕ presses, ○ goes back to the list.
    if (n && (hit('left') || hit('up'))) { M.bsel = (M.bsel + n - 1) % n; renderMenu(); }
    if (n && (hit('right') || hit('down'))) { M.bsel = (M.bsel + 1) % n; renderMenu(); }
    if (hit('a') && n) return dadAct(M.btns[M.bsel][0]);
    if (hit('b') || hit('start')) return dadAct('back');
  }

  // ---------- codename rite: the Keeper of the Archive in the dark Archive (lines and lists in data/story.js, STORY.rite) ----------
  // A list of beats: a spoken line, a pick (one word from a codename list), the whole name, the oath (held ✕ seals it
  // and writes the codename to the save), the Roll of Scouts. ✕ goes on (a first ✕ while words are still appearing
  // shows them all), ○ goes back one beat; after the seal, ○ goes back no further than the seal.
  // The parent screen runs the short form (picks, name, oath, Roll). ?view=codename&beat=N opens a preview at beat N
  // that never writes the save (for screenshots).
  const HOLD_FRAMES = 60;   // about one second at 60 frames a second
  let NC = null;
  function riteBeats(quick) {
    const R = SD().rite || {}, line = l => ({ type: 'line', line: l }), out = [];
    if (!quick) out.push(...(R.opening || []).map(line));
    (R.picks || []).forEach((pk, k) => {
      if (!quick) out.push(...(pk.lines || []).map(l => ({ ...line(l), part: k })));
      out.push({ type: 'pick', k });
      if (!quick && pk.after) out.push({ ...line(pk.after), part: k, show: k });
    });
    if (!quick) out.push(...(R.beforeReveal || []).map(line));
    out.push({ type: 'reveal' });
    if (!quick) out.push(...(R.afterReveal || []).filter(l => !l.quote || quoteOf(l.quote)).map(l => l.quote ? { type: 'quote', id: l.quote, note: l.note } : line(l)));
    if (!quick) out.push(...(R.oathLead || []).map(line));
    out.push({ type: 'oath' });
    if (!quick) out.push(...(R.sealed || []).map(line));
    out.push({ type: 'roll' });
    if (!quick) out.push(...(R.charge || []).map(line));
    return out;
  }
  function namingCeremony(done, cancel, opts) {
    const C = SD().codenames, R = SD().rite || {}, cur = Learn.codename(), o = opts || {};
    NC = { i: 0, done, cancel: cancel || null, pick: [null, null, null], sel: [0, 0, 0], beats: riteBeats(!!o.quick), sealed: -1, hold: 0, armed: false, preview: !!o.preview };
    if (cur) [cur.adj, cur.animal, cur.action].forEach((w, k) => { const i = C[R.picks[k].key].indexOf(w); if (i >= 0) NC.sel[k] = i; });
    if (o.beat) {   // preview: jump to a beat, filling earlier picks with the current choice
      NC.i = Math.max(0, Math.min(NC.beats.length - 1, o.beat | 0));
      NC.beats.slice(0, NC.i).forEach(b => { if (b.type === 'pick') NC.pick[b.k] = C[R.picks[b.k].key][NC.sel[b.k]]; });
      if (NC.beats.slice(0, NC.i).some(b => b.type === 'oath')) NC.sealed = NC.beats.findIndex(b => b.type === 'oath') + 1;
    }
    stopVoice(); $('dialog').style.display = 'none'; $('hud').style.display = $('prog').style.display = 'none'; mode = 'name'; renderName();
  }
  const riteFull = () => NC.pick[0] && NC.pick[1] && NC.pick[2] ? `${NC.pick[0]} ${NC.pick[1]}, ${NC.pick[2]}` : '';
  const riteFill = s => String(s || '').replace(/\{fullname\}/g, riteFull() || 'Scout').replace(/\{name\}/g, NC.pick[0] && NC.pick[1] ? NC.pick[0] + ' ' + NC.pick[1] : 'Scout');
  // Words appear one at a time: each word is a span with its own delay (index.html, .rw). Returns html and seconds.
  function slowWords(text, step, cls) {
    const ws = String(text).split(/\s+/).filter(Boolean);
    return { html: ws.map((w, j) => `<span class="${cls || 'rw'}" style="animation-delay:${(j * step).toFixed(2)}s">${esc(w)}</span>`).join(' '), secs: ws.length * step + .6 };
  }
  // The Book of Record on its stand with the Compass on the open page, drawn as inline SVG.
  const RITE_SCENE = '<svg viewBox="0 0 200 110" class="rsvg" aria-hidden="true">' +
    '<defs><radialGradient id="rglow" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse cx="100" cy="48" rx="95" ry="46" fill="url(#rglow)"/>' +
    '<path d="M100 30 C80 22 50 22 28 28 L28 78 C50 72 80 72 100 80 Z" fill="#f6efd9" stroke="#b8893a" stroke-width="1.5"/>' +
    '<path d="M100 30 C120 22 150 22 172 28 L172 78 C150 72 120 72 100 80 Z" fill="#efe4c4" stroke="#b8893a" stroke-width="1.5"/>' +
    '<g stroke="#c9b98e" stroke-width="1">' + [38, 46, 54, 62].map(y => `<line x1="38" y1="${y}" x2="88" y2="${y - 2}"/><line x1="112" y1="${y - 2}" x2="162" y2="${y}"/>`).join('') + '</g>' +
    '<path d="M70 82 L130 82 L120 92 L80 92 Z M92 92 L108 92 L110 106 L90 106 Z" fill="#5a3d1e" stroke="#3a2610"/>' +
    '<circle cx="100" cy="22" r="14" fill="#c9a44a" stroke="#ffd76a" stroke-width="2"/><circle cx="100" cy="22" r="10" fill="#1a1d2e" stroke="#8a6a2a"/>' +
    '<path d="M100 13 L103 22 L100 31 L97 22 Z" fill="#ffd76a"/><circle cx="100" cy="22" r="1.6" fill="#1a1d2e"/></svg>';
  function renderName() {
    const el = $('menu'), C = SD().codenames, R = SD().rite || {}, b = NC.beats[NC.i], p = NC.pick;
    el.style.display = 'block'; el.className = 'panel rite'; el.scrollTop = 0;
    const back = NC.i > Math.max(0, NC.sealed) || (NC.i === 0 && NC.cancel) ? '<span class="rback">○ back</span>' : '';
    const hint = (t) => `<div class="rhint"><span class="rdo">${t}</span>${back}</div>`;
    const part = (k, blank) => p[k] ? `<span class="cnpart${b.show === k ? ' rnew' : ''}">${esc(p[k])}</span>` : (b.type === 'pick' && b.k === k ? `<span class="cnnow">${blank}</span>` : `<span class="cnblank">${blank}</span>`);
    const preview = `<div class="rname">${part(0, 'word')} ${part(1, 'animal')}, ${part(2, 'doing what')}</div>`;
    let html = `<div class="rite-in${NC.preview ? ' shown' : ''}" data-beat="${NC.i}">`, secs = 0;   // a preview shows the words at once
    if (b.type === 'line') {
      const t = slowWords(riteFill(b.line.text), .22); secs = t.secs;
      html += `<div class="rscene">${RITE_SCENE}</div>` + (b.part != null ? preview : '') +
        `<div class="rwho">${esc(b.line.who || '')}</div><div class="rtext">${t.html}</div>` + hint('✕ continue');
    } else if (b.type === 'pick') {
      const pk = R.picks[b.k], list = C[pk.key];
      html += preview + `<div class="rask">${esc(pk.ask)} <span class="rmean">· ${esc(pk.meaning)}</span></div>` +
        `<div class="cngrid rgrid c${pk.cols || 5}" style="grid-template-columns:repeat(${pk.cols || 5},1fr)">` + list.map((w, i) => `<div class="cn${i === NC.sel[b.k] ? ' sel' : ''}">${esc(w)}</div>`).join('') + '</div>' +
        hint('Move with the arrows · ✕ choose');
    } else if (b.type === 'reveal') {
      const ws = [p[0], p[1] + ',', ...String(p[2]).split(' ')];
      html += `<div class="rscene small">${RITE_SCENE}</div><div class="rlabel">Your codename</div><div class="rfull">` +
        ws.map((w, j) => `<span class="rword" style="animation-delay:${(.4 + j * .7).toFixed(2)}s">${esc(w)}</span>`).join(' ') + '</div>' + hint('✕ continue');
      secs = .4 + ws.length * .7 + .8;
    } else if (b.type === 'quote') {   // a real person's own words, on paper, read by the documents voice
      const c = quoteOf(b.id);
      html += `<div class="rscene small">${RITE_SCENE}</div><div class="rwho">Their own words <span class="qtag">Real person</span></div><div class="rquote"><div class="qtext">&ldquo;${esc(quoteShown(c))}&rdquo;</div><div class="qcite">${quoteCite(c, b.note)}</div></div>` + hint('✕ continue');
      if (!NC.preview) Learn.addQuote('Training Camp', b.id, c.text, c.url);
    } else if (b.type === 'oath') {
      const sentences = String(R.oath.text).split(/(?<=\.)\s+/);
      html += `<div class="roathhead">${esc(riteFill(R.oathHeader))}</div><div class="roath">` +
        sentences.map((t, j) => `<div class="rline" style="animation-delay:${(j * .9).toFixed(2)}s">${esc(t)}</div>`).join('') + '</div>' +
        `<div class="rhold"><div id="rholdfill" style="width:${Math.round(100 * NC.hold / HOLD_FRAMES)}%"></div><span>${esc(R.hold)}</span></div>` + hint('Hold ✕');
      secs = 0;   // a held ✕ seals; no tap needed
    } else if (b.type === 'roll') {
      const names = (SD().roll || []).filter(r => !r.after || Learn.levelDone(r.after)), full = riteFull();
      const t = slowWords(riteFill(R.rollLine.text), .22);
      html += '<div class="rroll"><div class="rrolltitle">The Roll of Scouts</div>' + names.map(r => `<div class="rrollname">${esc(r.name)}</div>`).join('') +
        `<div class="rrollname me">${[...full].map((c, j) => `<span class="rink" style="animation-delay:${(.5 + j * .07).toFixed(2)}s">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</div></div>` +
        `<div class="rwho">${esc(R.rollLine.who || '')}</div><div class="rtext small">${t.html}</div>` + hint('✕ continue');
      secs = Math.max(t.secs, .5 + full.length * .07 + .4);
    }
    el.innerHTML = html + '</div>';
    NC.until = secs ? Date.now() + secs * 1000 : 0;
    if (NC.voiced !== NC.i) {   // a beat's line plays once when the beat opens, not again when the choice moves
      NC.voiced = NC.i; const v = b.type === 'line' ? b.line : b.type === 'quote' ? quoteCard({ quote: b.id }) : b.type === 'oath' ? R.oath : b.type === 'roll' ? R.rollLine : null;
      if (v) playVoice(v); else stopVoice();
    }
    const cur = el.querySelectorAll ? el.querySelectorAll('.cn.sel')[0] : null; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function riteGo(i) {
    const b = NC.beats[NC.i];
    if (i < NC.i && b.type === 'pick') NC.pick[b.k] = null;   // backing out of a pick clears it
    if (i < NC.i && NC.beats[i].type === 'pick') NC.pick[NC.beats[i].k] = null;   // back onto a pick: choose again
    NC.i = i; NC.hold = 0; NC.armed = false; NC.voiced = null; renderName();
  }
  function riteEnd() {
    stopVoice(); const el = $('menu'); el.style.display = 'none'; el.className = 'panel';
    if (L && P) $('hud').style.display = $('prog').style.display = 'block';
    mode = 'play'; const d = NC.done; NC = null; d();
  }
  function stepName() {
    const b = NC.beats[NC.i], last = NC.i === NC.beats.length - 1;
    if (hit('b')) {
      if (NC.i > Math.max(0, NC.sealed)) return riteGo(NC.i - 1);
      if (NC.i === 0 && NC.cancel) { stopVoice(); const el = $('menu'); el.className = 'panel'; const c = NC.cancel; NC = null; return c(); }
      return;
    }
    if (b.type === 'pick') {
      const R = SD().rite, pk = R.picks[b.k], list = SD().codenames[pk.key], n = list.length, cols = pk.cols || 5; let i = NC.sel[b.k];
      if (hit('left')) i = (i + n - 1) % n;
      if (hit('right')) i = (i + 1) % n;
      if (hit('up') && i - cols >= 0) i -= cols;
      if (hit('down') && i + cols < n) i += cols;
      if (i !== NC.sel[b.k]) { NC.sel[b.k] = i; renderName(); }
      if (hit('a')) { NC.pick[b.k] = list[i]; riteGo(NC.i + 1); }
      return;
    }
    if (b.type === 'oath') {   // hold ✕ for about a second; letting go early empties the bar
      const fill = $('rholdfill');
      if (!NC.armed) { if (!down('a')) NC.armed = true; return; }
      if (down('a')) {
        NC.hold++; if (fill) fill.style.width = Math.round(100 * NC.hold / HOLD_FRAMES) + '%';
        if (NC.hold >= HOLD_FRAMES) {
          if (!NC.preview) Learn.setCodename({ adj: NC.pick[0], animal: NC.pick[1], action: NC.pick[2] });
          NC.sealed = NC.i + 1; riteGo(NC.i + 1);
        }
      } else if (NC.hold) { NC.hold = 0; if (fill) fill.style.width = '0%'; }
      return;
    }
    if (hit('a')) {
      if (NC.until && Date.now() < NC.until) {   // first ✕ shows the rest of the words at once
        NC.until = 0; const inn = $('menu').querySelector && $('menu').querySelector('.rite-in'); if (inn && inn.classList) inn.classList.add('shown');
        return;
      }
      if (last) return riteEnd();
      riteGo(NC.i + 1);
    }
  }

  function leaveToMenu() {
    stopVoice(); dq = []; dDone = null; TK = null; Q = null; $('dialog').style.display = 'none';
    const qz = $('quiz'); qz.style.display = 'none'; qz.innerHTML = ''; qz.className = 'panel';
    openMenu();
  }
  function loop() {
    frame++; pollPad();
    if (hit('start') && (mode === 'dialog' || mode === 'quiz' || mode === 'task')) leaveToMenu();   // Options (or Esc) goes back to the main menu from any talk, quiz or board
    else if (hit('parent') && (mode === 'play' || mode === 'menu' || mode === 'dialog')) openParent();
    else if (mode === 'play') stepPlay(); else if (mode === 'dialog') stepDialog(); else if (mode === 'quiz') stepQuiz(); else if (mode === 'task') stepTask(); else if (mode === 'write') stepWrite(); else if (mode === 'name') stepName(); else stepMenu();
    draw();
    for (const k in pressed) delete pressed[k];
    requestAnimationFrame(loop);
  }
  const jump = new URLSearchParams(location.search).get('level'), view = new URLSearchParams(location.search).get('view');
  if (jump !== null && window.LEVELS[+jump]) loadLevel(+jump); else openMenu();
  if (jump === null && view === 'workbench') { M.sel = M.items.findIndex(it => it.act === 'workbench'); pressed.a = true; stepMenu(); delete pressed.a; }   // ?view=workbench opens the Workbench
  if (jump === null && view === 'parent') openParent();   // ?view=parent opens the parent screen
  if (jump === null && view === 'dispatch') openDispatch();   // ?view=dispatch opens Dad's Dispatch (recording Dad's voice)
  // ?level=N&task=<entity letter>&round=R&demo=hit|under|over shows a hands-on board at once (for screenshots); it records nothing.
  { const sp = new URLSearchParams(location.search), tk = sp.get('task'), te = tk && L && window.Tasks ? ents.find(x => x.id === tk && x.task) : null;
    if (te) { dq = []; dDone = null; $('dialog').style.display = 'none'; startTask(te, () => {}, { preview: true, round: +(sp.get('round') || 0), demo: sp.get('demo') }); } }
  // ?level=N&write=<entity letter>&step=S shows a writing station at once (for screenshots); it saves nothing.
  { const sp = new URLSearchParams(location.search), wl = sp.get('write'), we = wl && L && window.Writing ? ents.find(x => x.id === wl && x.write) : null;
    if (we) { dq = []; dDone = null; $('dialog').style.display = 'none'; startWrite(we, () => {}, { preview: true, step: +(sp.get('step') || 0) || undefined }); } }
  // ?level=N&armsdemo=<weapon id>&frames=F shows a weapon at once (for screenshots); it saves nothing. Every weapon is owned, that one is
  // equipped, the level's opponents stand just ahead, the weapon is fired (a lob is held 20 frames first), F frames run and the picture is held there.
  { const sp = new URLSearchParams(location.search), ad = sp.get('armsdemo');
    if (ad && L && window.Arms && Arms.W[ad]) {
      armsDemo = ad; dq = []; dDone = null; $('dialog').style.display = 'none'; mode = 'play'; P.dx = 1; P.dy = 0;
      ents.filter(e => e.kind === 'enemy' && live(e)).forEach((e, i) => { e.x = P.x + [44, 58, 72, 40][i % 4]; e.y = P.y + [-12, 14, -2, 30][i % 4]; e.hx = e.x; e.stun = 99999; e.hp = 2; });
      const lob = Arms.W[ad].kind === 'lob', F = +(sp.get('frames') || 20);
      pressed.fire = true; keys.fire = true;
      for (let i = 0; i < F + (lob ? 20 : 0); i++) { frame++; if (lob && i === 20) keys.fire = false; stepPlay(); delete pressed.fire; if (!lob) keys.fire = false; }
      keys.fire = false; mode = 'demo';   // no mode steps the world, so the picture stays on this frame
    } }
  // ?level=N&worlddemo=<tile x>,<tile y> stands the player there for a screenshot (saves nothing); &open=1 opens every tool barrier and sets a lantern.
  { const sp = new URLSearchParams(location.search), wd = sp.get('worlddemo');
    if (wd && L) { const [tx, ty] = wd.split(',').map(Number); dq = []; dDone = null; $('dialog').style.display = 'none'; mode = 'play'; P.x = tx * T + 8; P.y = ty * T + 8; P.dx = 0; P.dy = -1;
      if (sp.get('open')) { for (const e of ents) if (e.needs) e.open = true; G.lamps.push({ x: P.x, y: P.y, t: 1e9 }); }
      mode = 'demo'; } }
  if (jump === null && view === 'codename' && SD().codenames) { const bt = new URLSearchParams(location.search).get('beat'); namingCeremony(openMenu, openMenu, bt !== null ? { preview: true, beat: +bt } : {}); }   // ?view=codename shows the rite; &beat=N previews beat N without saving
  loop();
})();
