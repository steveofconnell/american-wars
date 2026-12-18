// New script approved by Stephen O'Connell 2026-12-18: shared board and mode code for the math-is-the-move stages (task field next to quiz); engine.js would grow too large to hold it.
// Math is the move: stages where the player builds the answer (shares out rations, builds a fence) instead of picking it.
// Design: .workspace/notes/math_in_action_proposal.md. Level format: the `task` field in game/LEVEL_FORMAT.md.
// Each round: plan with the D-pad, commit with ✕, and only then does the board show what he built. A wrong commit shows
// as a fault in the thing itself (tins left in the crate, men with empty trays, a gap in the fence, sections left on the
// pile). Only the first commit of a round is recorded (Learn.record, one call per round, the weight of one quiz
// question). After a miss he adjusts and tries again, with a hint on the board, until it works, so he is never stuck.
// Puzzle numbers are game quantities, not history: every record carries fiction: true.
// engine.js calls Tasks.start(spec, ctx, opts) and Tasks.step(K) each frame while mode is 'task'.
(() => {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[R(0, a.length - 1)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const WORD = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  const word = n => WORD[n] || String(n);
  const DIRS = ['up', 'down', 'left', 'right'];

  // ---------- share the rations (division): 3.PAR.3.6, 3.PAR.3.7 ----------
  // Round 1 sharing (how many each), round 2 grouping (how many soldiers), round 3 an equation card T × ? = C.
  const RANGE = { 1: [[2, 5], [2, 5]], 2: [[3, 8], [2, 9]], 3: [[4, 9], [4, 10]] };   // [trays, per tray] by the standard's level
  // Tins handed out tray by tray: each tray takes `per` while the crate lasts.
  const deal = (crate, trays, per) => { const out = []; let left = crate; for (let i = 0; i < trays; i++) { const x = Math.min(per, left); out.push(x); left -= x; } return { out, left }; };
  const rations = {
    name: 'Share the rations', area: 'multiply_divide', rounds: 3, skills: ['3.PAR.3.6', '3.PAR.3.7'],
    make(k, lvl) {
      const sk = k === 2 ? '3.PAR.3.7' : '3.PAR.3.6', [tr, pr] = RANGE[lvl(sk)] || RANGE[1];
      const T = R(tr[0], tr[1]), p = R(pr[0], pr[1]), C = T * p;
      if (k === 1) return { kind: 'group', skill: sk, label: 'Division: how many equal groups', per: p, crate: C, ans: T, v: 1, max: 12,
        prompt: `Each soldier gets ${p} tins. How many soldiers can eat from ${C} tins?`, unit: 'Soldiers to feed' };
      return { kind: k === 2 ? 'eq' : 'share', skill: sk, label: k === 2 ? 'Unknown number in a multiplication equation' : 'Division: share equally',
        trays: T, crate: C, ans: p, v: 1, max: 12, unit: 'Tins on each tray',
        prompt: k === 2 ? `The crate says ${T} × ? = ${C}. Put the same number on each tray.` : `Share ${C} tins equally among ${T} soldiers.` };
    },
    adjust(r, d) { const v = Math.max(1, Math.min(r.max, r.v + (d === 'up' || d === 'right' ? 1 : -1))); if (v === r.v) return false; r.v = v; return true; },
    reset(r) { r.v = 1; },
    demo(r, kind) { r.v = Math.max(1, r.ans + (kind === 'under' ? -1 : kind === 'over' ? 1 : 0)); },
    trays: r => r.kind === 'group' ? r.v : r.trays,
    per: r => r.kind === 'group' ? r.per : r.v,
    commit(r) {
      const n = rations.trays(r), p = rations.per(r), d = deal(r.crate, n, p), ok = d.left === 0 && d.out.every(x => x === p);
      let fault = '';
      if (!ok) {
        if (d.left) fault = d.left === 1 ? '1 tin is still in the crate.' : `${d.left} tins are still in the crate.`;
        else {
          const empty = d.out.filter(x => x === 0).length, part = d.out.find(x => x > 0 && x < p);
          fault = [empty ? `${word(empty)} ${empty === 1 ? 'man' : 'men'} got nothing.` : '', part ? `One tray has only ${part}.` : ''].filter(Boolean).join(' ');
        }
      }
      const say = x => r.kind === 'group' ? `${x} soldiers` : r.kind === 'eq' ? `? = ${x}` : `${x} on each tray`;
      return { ok, out: d.out, left: d.left, frames: n * 10 + 8, chosen: say(r.v), answer: say(r.ans), fault, good: 'Every tray has the same, and the crate is empty.' };
    },
    picker: r => ({ label: r.unit, value: r.v }),
    keys: '↑ ↓ change the number   ✕ hand them out   ○ back to 1',
    // Drawn as a scene: the crate on the left with its count painted on, a row of soldiers each holding a tray.
    draw(r, K) {
      const o = K.out, ph = K.phase, n = rations.trays(r), p = rations.per(r);
      const shown = ph === 'plan' ? 0 : ph === 'run' ? Math.min(n, Math.floor(K.t / 10)) : n;
      const given = o ? o.out.slice(0, shown).reduce((a, b) => a + b, 0) : 0, inCrate = r.crate - given;
      let s = '<svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="1600" height="600" rx="18" fill="#5b4a33"/><rect x="0" y="430" width="1600" height="170" fill="#4a3c29"/>';
      // crate (the equation card sits on it in round 3)
      const bad = ph === 'show' && o && o.left > 0;
      s += '<rect x="40" y="250" width="290" height="250" fill="#9a6a38" stroke="#5a3a18" stroke-width="6"/>' +
        [300, 350, 400, 450].map(y => `<line x1="40" y1="${y}" x2="330" y2="${y}" stroke="#7a5228" stroke-width="4"/>`).join('') +
        `<text x="185" y="395" font-size="120" font-weight="bold" text-anchor="middle" fill="${bad ? '#ff6a5a' : '#fff4d0'}" stroke="#3a2410" stroke-width="3">${inCrate}</text>` +
        `<text x="185" y="470" font-size="44" text-anchor="middle" fill="${bad ? '#ff6a5a' : '#fff4d0'}">${bad ? 'left over' : inCrate === 1 ? 'tin' : 'tins'}</text>`;
      if (r.kind === 'eq') s += `<rect x="20" y="70" width="330" height="140" rx="10" fill="#f6efd9" stroke="#b8893a" stroke-width="5"/><text x="185" y="162" font-size="56" font-weight="bold" text-anchor="middle" fill="#2a2418">${r.trays} × ? = ${r.crate}</text>`;
      if (r.kind === 'group') s += `<text x="185" y="200" font-size="46" text-anchor="middle" fill="#fff4d0">${r.per} each</text>`;
      // soldiers with trays
      const wAll = 1200, sw = Math.min(150, wAll / Math.max(1, n)), x0 = 370 + (wAll - sw * n) / 2;   // the row is centred
      for (let i = 0; i < n; i++) {
        const cx = x0 + sw * (i + .5), got = i < shown && o ? o.out[i] : null, tw = sw * .82;
        s += `<circle cx="${cx}" cy="150" r="${Math.min(26, sw * .2)}" fill="#e6c3a5"/><rect x="${cx - sw * .22}" y="${125 - Math.min(26, sw * .2)}" width="${sw * .44}" height="16" fill="#1f3358"/>` +
          `<rect x="${cx - sw * .25}" y="180" width="${sw * .5}" height="110" rx="10" fill="#2d4a7a"/>`;
        const empty = got === 0, short = got !== null && got > 0 && got < p;
        s += `<rect x="${cx - tw / 2}" y="300" width="${tw}" height="18" rx="6" fill="${empty ? 'none' : '#8a8a8a'}" stroke="${empty ? '#ff6a5a' : '#555'}" stroke-width="${empty ? 5 : 2}"${empty ? ' stroke-dasharray="12 8"' : ''}/>`;
        if (got) {   // tins stacked on the tray, four to a row
          const cols = Math.min(4, got), rr = Math.min(12, tw / 10);
          for (let j = 0; j < got; j++) s += `<circle cx="${cx - (cols - 1) * rr * 1.1 + (j % cols) * rr * 2.2}" cy="${300 - rr - Math.floor(j / cols) * rr * 2}" r="${rr}" fill="#c8ccd2" stroke="#555" stroke-width="2"/>`;
        }
        if (got !== null) s += `<text x="${cx}" y="395" font-size="${Math.min(60, sw * .5)}" font-weight="bold" text-anchor="middle" fill="${empty || short ? '#ff6a5a' : '#fff4d0'}">${got}</text>`;
        if (K.hint && got !== null) s += `<text x="${cx}" y="470" font-size="${Math.min(40, sw * .34)}" text-anchor="middle" fill="#ffd76a">${o.out.slice(0, i + 1).reduce((a, b) => a + b, 0)}</text>`;
      }
      if (K.hint && shown) s += `<text x="${x0}" y="540" font-size="34" fill="#ffd76a">Yellow numbers: tins handed out so far</text>`;
      return s + '</svg>';
    },
  };

  // ---------- fence Billy's Victory Garden (perimeter): 3.GSR.8.1, 3.GSR.8.2 ----------
  // A 10 by 10 grid of one-foot squares. Round 1: the bed is drawn; he sets how many feet of fence to bring.
  // Round 2: the pile is given; he stretches the bed by moving its far corner. Round 3: use all of the pile, and try for
  // the most room for beans (any bed that uses the whole pile counts; the board then shows how many squares it holds).
  const G = 10;
  const BED = { 1: [[2, 4], [3, 5]], 2: [[3, 7], [4, 8]], 3: [[5, 9], [6, 10]] };
  const PILE = { 1: [6, 10], 2: [8, 14], 3: [10, 18] };   // half the pile (w + h) for round 2
  const SQUARE = { 1: [20], 2: [16, 20, 24], 3: [24, 28, 32] };   // round 3 piles; a square bed always fits
  // Fence sections in building order, clockwise from the corner post at (0, 0).
  const edges = (w, h) => { const e = [];
    for (let i = 0; i < w; i++) e.push([i, 0, i + 1, 0]); for (let j = 0; j < h; j++) e.push([w, j, w, j + 1]);
    for (let i = w; i > 0; i--) e.push([i, h, i - 1, h]); for (let j = h; j > 0; j--) e.push([0, j, 0, j - 1]); return e; };
  const fence = {
    name: 'Fence the garden', area: 'geometry', rounds: 3, skills: ['3.GSR.8.1', '3.GSR.8.2'],
    make(k, lvl) {
      if (k === 0) { const [a, b] = BED[lvl('3.GSR.8.1')] || BED[1], w = R(a[0], a[1]), h = R(b[0], b[1]);
        return { kind: 'pile', skill: '3.GSR.8.1', label: 'Perimeter: fence a bed', w, h, v: 1, ans: 2 * (w + h), max: 4 * G,
          prompt: `How many feet of fence go all the way around this bed?` }; }
      if (k === 1) { const [a, b] = PILE[lvl('3.GSR.8.1')] || PILE[1], half = R(a, b);
        return { kind: 'stretch', skill: '3.GSR.8.1', label: 'Perimeter: fence a bed', pile: 2 * half, w: 1, h: 1, ans: 2 * half,
          prompt: `Make a bed that uses all ${2 * half} feet of fence.` }; }
      const P = pick(SQUARE[lvl('3.GSR.8.2')] || SQUARE[1]);
      return { kind: 'most', skill: '3.GSR.8.2', label: 'Same perimeter, different areas', pile: P, w: 1, h: 1, ans: P,
        prompt: `Use all ${P} feet of fence. Try to make the most room for beans.` };
    },
    adjust(r, d) {
      if (r.kind === 'pile') { const v = Math.max(1, Math.min(r.max, r.v + (d === 'up' || d === 'right' ? 1 : -1))); if (v === r.v) return false; r.v = v; return true; }
      const w = Math.max(1, Math.min(G, r.w + (d === 'right' ? 1 : d === 'left' ? -1 : 0))), h = Math.max(1, Math.min(G, r.h + (d === 'down' ? 1 : d === 'up' ? -1 : 0)));
      if (w === r.w && h === r.h) return false; r.w = w; r.h = h; return true;
    },
    reset(r) { if (r.kind === 'pile') r.v = 1; else { r.w = 1; r.h = 1; } },
    demo(r, kind) {
      const off = kind === 'under' ? -1 : kind === 'over' ? 1 : 0;
      if (r.kind === 'pile') { r.v = r.ans + 2 * off; return; }
      const half = r.pile / 2; r.h = half - Math.floor(half / 2); r.w = Math.max(1, Math.floor(half / 2) + off);
      if (kind === 'hit' && r.kind === 'most') r.w = r.h = half / 2;
    },
    pileOf: r => r.kind === 'pile' ? r.v : r.pile,
    commit(r) {
      const per = 2 * (r.w + r.h), pile = fence.pileOf(r), placed = Math.min(pile, per), gap = per - placed, left = pile - placed, ok = gap === 0 && left === 0;
      const fault = gap ? `We ran out of fence. There is a gap of ${gap} ${gap === 1 ? 'foot' : 'feet'} at the corner.` : left ? `We have ${left} ${left === 1 ? 'foot' : 'feet'} of fence left over.` : '';
      let good = 'The fence closes, and the pile is empty.';
      if (r.kind === 'most') { const best = (r.pile / 4) * (r.pile / 4), a = r.w * r.h;
        good = a === best ? `The fence closes. ${a} squares for beans, the most this fence can hold.` : `The fence closes. ${a} squares for beans. A ${r.pile / 4} by ${r.pile / 4} bed would hold ${best}.`; }
      const say = r.kind === 'pile' ? x => `${x} feet of fence` : null;
      return { ok, placed, gap, left, per, frames: per * 3 + 10, fault, good,
        chosen: say ? say(r.v) : `a ${r.w} by ${r.h} bed, ${per} feet around`, answer: say ? say(r.ans) : `a bed ${r.ans} feet around` };
    },
    picker: r => r.kind === 'pile' ? { label: 'Feet of fence to bring', value: r.v } : { label: 'Bed', value: `${r.w} by ${r.h}` },
    keys: r => r.kind === 'pile' ? '↑ ↓ change the number   ✕ build the fence   ○ back to 1' : '↑ ↓ ← → move the corner   ✕ build the fence   ○ back to the start',
    draw(r, K) {
      const o = K.out, ph = K.phase, c = 50, X = 150, Y = 62, per = 2 * (r.w + r.h), e = edges(r.w, r.h);
      const built = ph === 'plan' ? 0 : ph === 'run' ? Math.min(o.placed, Math.floor(K.t / 3)) : o.placed, pile = fence.pileOf(r) - built;
      const P = (x, y) => [X + x * c, Y + y * c];
      let s = '<svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="1600" height="600" rx="18" fill="#4f6b34"/>' +
        `<rect x="${X}" y="${Y}" width="${G * c}" height="${G * c}" fill="#6b5232"/>`;
      for (let i = 0; i <= G; i++) s += `<line x1="${X + i * c}" y1="${Y}" x2="${X + i * c}" y2="${Y + G * c}" stroke="#8a6e48" stroke-width="2"/><line x1="${X}" y1="${Y + i * c}" x2="${X + G * c}" y2="${Y + i * c}" stroke="#8a6e48" stroke-width="2"/>`;
      s += `<rect x="${X}" y="${Y}" width="${r.w * c}" height="${r.h * c}" fill="#3e2a16" opacity=".55"/>`;
      if (ph === 'plan') s += `<rect x="${X}" y="${Y}" width="${r.w * c}" height="${r.h * c}" fill="none" stroke="#ffe9a8" stroke-width="4" stroke-dasharray="10 8"/>`;
      if (ph === 'show' && o.ok && r.kind === 'most') for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) s += `<circle cx="${X + (i + .5) * c}" cy="${Y + (j + .5) * c}" r="${c * .3}" fill="#5fbf4a" stroke="#2f6a24" stroke-width="2"/>`;
      // fence sections built so far; after a short pile, the missing stretch is drawn as a red dashed gap
      e.forEach(([x1, y1, x2, y2], i) => {
        const [a, b] = P(x1, y1), [cc, d] = P(x2, y2);
        if (i < built) s += `<line x1="${a}" y1="${b}" x2="${cc}" y2="${d}" stroke="#d8b878" stroke-width="12" stroke-linecap="round"/><circle cx="${a}" cy="${b}" r="7" fill="#5a3a18"/>`;
        else if (ph === 'show' && o.gap) s += `<line x1="${a}" y1="${b}" x2="${cc}" y2="${d}" stroke="#ff5a4a" stroke-width="7" stroke-dasharray="10 8"/>`;
      });
      s += `<circle cx="${X}" cy="${Y}" r="12" fill="#5a3a18" stroke="#fff4d0" stroke-width="3"/>`;   // the corner post
      if (r.kind !== 'pile' && ph === 'plan') { const [hx, hy] = P(r.w, r.h); s += `<circle cx="${hx}" cy="${hy}" r="16" fill="none" stroke="#ffd76a" stroke-width="6"/>`; }
      // side lengths, as a tape measure would show them: top and left; after a miss, all four sides
      const lab = (x, y, t, anchor) => `<text x="${x}" y="${y}" font-size="38" font-weight="bold" text-anchor="${anchor || 'middle'}" fill="#fff4d0" stroke="#2a1a08" stroke-width="2">${t}</text>`;
      const ft = n => `${n} ft`;
      s += lab(X + r.w * c / 2, Y - 12, ft(r.w)) + lab(X - 14, Y + r.h * c / 2 + 14, ft(r.h), 'end');
      if (K.hint) s += lab(X + r.w * c / 2, r.h < G ? Y + r.h * c + 40 : Y + r.h * c - 12, ft(r.w)) + lab(X + r.w * c + 16, Y + r.h * c / 2 + 14, ft(r.h), 'start');
      // the pile of fence
      const bad = ph === 'show' && o.left > 0, px = 760;
      for (let i = 0; i < Math.min(12, pile); i++) s += `<rect x="${px + 40}" y="${470 - i * 16}" width="300" height="12" rx="4" fill="#d8b878" stroke="#5a3a18" stroke-width="2"/>`;
      s += `<text x="${px + 560}" y="300" font-size="150" font-weight="bold" text-anchor="middle" fill="${bad ? '#ff6a5a' : '#fff4d0'}" stroke="#2a1a08" stroke-width="3">${pile}</text>` +
        `<text x="${px + 560}" y="370" font-size="44" text-anchor="middle" fill="${bad ? '#ff6a5a' : '#fff4d0'}">${bad ? 'feet left over' : 'feet of fence'}</text>`;
      if (ph === 'show' && o.ok && r.kind === 'most') s += `<text x="${px + 560}" y="470" font-size="46" text-anchor="middle" fill="#9fe08a">${r.w * r.h} squares for beans</text>`;
      return s + '</svg>';
    },
  };

  // ---------- load the airlift plane (multiplying by multiples of 10): 3.PAR.3.5 ----------
  // The hold has a load line. Round 1: one pallet size. Round 2: some pallets of one size are loaded; he sets the other.
  // Round 3: two sizes, both free; any mix that fills the hold exactly to the line counts.
  const SIZES = { 1: [10, 20, 30], 2: [20, 30, 40, 50], 3: [30, 40, 50, 60, 70, 80, 90] };
  const cargo = {
    name: 'Load the plane', area: 'multiply_divide', rounds: 3, skills: ['3.PAR.3.5'],
    make(k, lvl) {
      const lv = lvl('3.PAR.3.5'), S = SIZES[lv] || SIZES[1], cmax = [0, 5, 7, 9][lv] || 5, base = { skill: '3.PAR.3.5', label: 'Multiply by multiples of 10' };
      if (k === 0) { const a = pick(S), x = R(2, cmax);
        return { ...base, kind: 'one', load: a * x, rows: [{ size: a, v: 0 }], sel: 0, ans: [x], prompt: `Fill the hold to the line: ${a * x} sacks. Each pallet holds ${a}.` }; }
      let a = pick(S), b = pick(S.filter(s => s !== a)); if (a > b) [a, b] = [b, a];
      if (k === 1) { const g = R(1, 3), x = R(2, cmax), load = g * b + x * a;
        return { ...base, kind: 'part', load, rows: [{ size: b, v: g, fixed: true }, { size: a, v: 0 }], sel: 1, ans: [g, x], prompt: `${g} ${g === 1 ? 'pallet' : 'pallets'} of ${b} ${g === 1 ? 'is' : 'are'} loaded. Fill the hold to ${load} sacks with pallets of ${a}.` }; }
      const x = R(1, cmax - 1), y = R(1, cmax - 1), load = x * a + y * b;
      return { ...base, kind: 'mix', load, rows: [{ size: a, v: 0 }, { size: b, v: 0 }], sel: 0, ans: [x, y], prompt: `Fill the hold to ${load} sacks with pallets of ${a} and pallets of ${b}.` };
    },
    free: r => r.rows.map((x, i) => x.fixed ? -1 : i).filter(i => i >= 0),
    adjust(r, d) {
      const fr = cargo.free(r), row = r.rows[r.sel];
      if ((d === 'up' || d === 'down') && fr.length > 1) { const j = fr.indexOf(r.sel), nj = (j + (d === 'down' ? 1 : fr.length - 1)) % fr.length; if (fr[nj] === r.sel) return false; r.sel = fr[nj]; return true; }
      const v = Math.max(0, Math.min(12, row.v + (d === 'up' || d === 'right' ? 1 : -1))); if (v === row.v) return false; row.v = v; return true;
    },
    reset(r) { for (const x of r.rows) if (!x.fixed) x.v = 0; },
    demo(r, kind) { r.rows.forEach((x, i) => { x.v = r.ans[i]; }); if (kind !== 'hit') r.rows[r.sel].v += kind === 'under' ? -1 : 1; },
    // Pallets go aboard in sheet order while they fit; the first that does not fit is left in the doorway.
    commit(r) {
      const list = []; for (const x of r.rows) for (let i = 0; i < x.v; i++) list.push(x.size);
      const placed = []; let sum = 0, door = null; for (const s of list) { if (sum + s <= r.load) { placed.push(s); sum += s; } else { door = s; break; } }
      const total = list.reduce((a, b) => a + b, 0), ok = total === r.load, gap = door ? 0 : r.load - sum;
      const fault = door ? 'The last pallet will not fit. It is stuck in the doorway, and the pilot will not start the engines.' : gap ? `The hold is not full. There is room for ${gap} more sacks.` : '';
      const sheet = rs => rs.map(x => `${x.v} of ${x.size}`).join(' and ');
      return { ok, placed, door, left: list.length - placed.length - (door ? 1 : 0), gap, frames: placed.length * 12 + 10, fault, good: 'The hold is full to the line. The pilot starts the engines.',
        chosen: r.kind === 'mix' ? `${sheet(r.rows)}: ${total} sacks` : `${r.rows[r.sel].v} pallets of ${r.rows[r.sel].size}`,
        answer: r.kind === 'mix' ? `pallets that make ${r.load} sacks` : `${r.ans[r.sel]} pallets of ${r.rows[r.sel].size}` };
    },
    picker: r => r.rows.map((x, i) => ({ label: `Pallets of ${x.size}`, value: x.v, on: i === r.sel && !x.fixed, fixed: x.fixed })),
    keys: r => cargo.free(r).length > 1 ? '↑ ↓ choose a row   ← → change the number   ✕ load the plane   ○ start over' : '← → or ↑ ↓ change the number   ✕ load the plane   ○ start over',
    draw(r, K) {
      const o = K.out, ph = K.phase, F0 = 170, FW = 1120, scale = FW / r.load;
      const shown = ph === 'plan' ? 0 : ph === 'run' ? Math.min(o.placed.length, Math.floor(K.t / 12)) : o.placed.length;
      let s = '<svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="1600" height="600" rx="18" fill="#6f8aa6"/><rect x="0" y="470" width="1600" height="130" fill="#5a5a5a"/>' +
        '<rect x="110" y="150" width="1400" height="300" rx="120" fill="#b8bec6" stroke="#6a7078" stroke-width="6"/>' +
        `<rect x="${F0}" y="200" width="${FW}" height="200" fill="#4a4f56"/>` +
        `<rect x="${F0 + FW + 20}" y="200" width="140" height="200" fill="#20242a"/><text x="${F0 + FW + 90}" y="430" font-size="30" text-anchor="middle" fill="#20242a">door</text>` +
        `<line x1="${F0 + FW}" y1="170" x2="${F0 + FW}" y2="420" stroke="#ffd76a" stroke-width="8"/>` +
        `<text x="${F0 + FW}" y="135" font-size="52" font-weight="bold" text-anchor="end" fill="#fff4d0" stroke="#203040" stroke-width="2">Load line: ${r.load} sacks</text>`;
      let x = F0, cum = 0;
      for (let i = 0; i < shown; i++) {
        const w = o.placed[i] * scale; cum += o.placed[i];
        s += `<rect x="${x + 3}" y="250" width="${w - 6}" height="150" rx="6" fill="#a8783a" stroke="#5a3a18" stroke-width="3"/>` +
          `<text x="${x + w / 2}" y="${340}" font-size="${Math.min(60, w * .5)}" font-weight="bold" text-anchor="middle" fill="#fff4d0">${o.placed[i]}</text>`;
        if (K.hint) s += `<text x="${x + w}" y="${510}" font-size="${Math.min(40, w * .4)}" text-anchor="middle" fill="#ffd76a">${cum}</text><line x1="${x + w}" y1="400" x2="${x + w}" y2="478" stroke="#ffd76a" stroke-width="3"/>`;
        x += w;
      }
      if (ph === 'show' && o.gap) s += `<rect x="${x + 3}" y="250" width="${F0 + FW - x - 6}" height="150" fill="none" stroke="#ff5a4a" stroke-width="5" stroke-dasharray="14 10"/><text x="${(x + F0 + FW) / 2}" y="238" font-size="32" text-anchor="middle" fill="#ff8a7a">empty</text>`;
      if (ph === 'show' && o.door) s += `<rect x="${F0 + FW + 30}" y="230" width="120" height="150" rx="6" fill="#a8783a" stroke="#ff5a4a" stroke-width="6" transform="rotate(-8 ${F0 + FW + 90} 305)"/><text x="${F0 + FW + 90}" y="320" font-size="50" font-weight="bold" text-anchor="middle" fill="#fff4d0">${o.door}</text>`;
      if (ph === 'show' && o.left > 0) s += `<text x="${F0 + FW + 90}" y="560" font-size="34" text-anchor="middle" fill="#ff8a7a">${o.left} more on the ground</text>`;
      if (K.hint && shown) s += `<text x="${F0}" y="560" font-size="32" fill="#ffd76a">Yellow numbers: sacks loaded so far</text>`;
      return s + '</svg>';
    },
  };

  // ---------- lay steel mats at Hagaru-ri (area by tiling, then by multiplying): 3.GSR.7.1, 3.GSR.7.2, 3.GSR.7.3 ----------
  // A small parking spot marked with flags. He orders mats (↑ ↓ by one, ← → by ten); the truck lays them in rows.
  // Round 1 shows every grid line, round 2 only the first row and the first column, round 3 only the two side lengths.
  const MAT = { 1: [[3, 5], [2, 4]], 2: [[4, 7], [3, 6]], 3: [[6, 9], [5, 9]] }, MSK = ['3.GSR.7.1', '3.GSR.7.2', '3.GSR.7.3'];
  const matting = {
    name: 'Lay the steel mats', area: 'geometry', rounds: 3, skills: MSK,
    make(k, lvl) {
      const sk = MSK[k], [a, b] = MAT[lvl(sk)] || MAT[1], w = R(a[0], a[1]), h = R(b[0], b[1]);
      return { kind: ['grid', 'edge', 'sides'][k], skill: sk, label: ['Area: cover with squares', 'Area: tile and count', 'Area: multiply the sides'][k], w, h, v: 1, ans: w * h, max: 100,
        prompt: 'How many steel mats cover the parking spot, with no gaps and none left over?' };
    },
    adjust(r, d) { const v = Math.max(1, Math.min(r.max, r.v + (d === 'up' ? 1 : d === 'down' ? -1 : d === 'right' ? 10 : -10))); if (v === r.v) return false; r.v = v; return true; },
    reset(r) { r.v = 1; },
    demo(r, kind) { r.v = Math.max(1, r.ans + (kind === 'under' ? -r.w : kind === 'over' ? 3 : 0)); },
    commit(r) {
      const laid = Math.min(r.v, r.ans), bare = r.ans - laid, extra = r.v - laid, ok = !bare && !extra;
      return { ok, laid, bare, left: extra, frames: laid * 2 + 12,
        fault: bare ? `${bare} ${bare === 1 ? 'square is' : 'squares are'} still bare, frozen ground.` : `${extra} ${extra === 1 ? 'mat is' : 'mats are'} left on the truck.`,
        good: 'The apron is covered, and the truck is empty.', chosen: `${r.v} mats`, answer: `${r.ans} mats` };
    },
    picker: r => ({ label: 'Mats to order', value: r.v }),
    keys: '↑ ↓ one more or less   ← → ten more or less   ✕ lay the mats   ○ back to 1',
    draw(r, K) {
      const o = K.out, ph = K.phase, c = Math.min(90, Math.floor(440 / r.h), Math.floor(620 / r.w)), X = 270, Y = 80;   // squares as large as the board allows
      const laid = ph === 'plan' ? 0 : ph === 'run' ? Math.min(o.laid, Math.floor(K.t / 2)) : o.laid, truck = r.v - laid;
      let s = '<svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="1600" height="600" rx="18" fill="#e4edf2"/>' +
        `<rect x="${X}" y="${Y}" width="${r.w * c}" height="${r.h * c}" fill="#f8fbfd" stroke="#6a7a88" stroke-width="5"/>`;
      for (let i = 0; i < r.w * r.h; i++) {
        const cx = X + (i % r.w) * c, cy = Y + Math.floor(i / r.w) * c;
        if (i < laid) s += `<rect x="${cx + 2}" y="${cy + 2}" width="${c - 4}" height="${c - 4}" fill="#7d858c" stroke="#4a5056" stroke-width="2"/><circle cx="${cx + c / 2}" cy="${cy + c / 2}" r="6" fill="#4a5056"/>`;
        else if (ph === 'show' && o.bare) s += `<rect x="${cx + 4}" y="${cy + 4}" width="${c - 8}" height="${c - 8}" fill="none" stroke="#ff5a4a" stroke-width="3" stroke-dasharray="8 6"/>`;
      }
      // How much of the grid shows: every line, the first row and column, or only the side lengths. A miss shows one step more.
      const show = Math.max(0, ['grid', 'edge', 'sides'].indexOf(r.kind) - (K.hint ? 1 : 0));
      if (show === 0) { for (let i = 1; i < r.w; i++) s += `<line x1="${X + i * c}" y1="${Y}" x2="${X + i * c}" y2="${Y + r.h * c}" stroke="#9aa8b4" stroke-width="2"/>`; for (let j = 1; j < r.h; j++) s += `<line x1="${X}" y1="${Y + j * c}" x2="${X + r.w * c}" y2="${Y + j * c}" stroke="#9aa8b4" stroke-width="2"/>`; }
      if (show === 1) { for (let i = 0; i < r.w; i++) s += `<rect x="${X + i * c}" y="${Y}" width="${c}" height="${c}" fill="none" stroke="#9aa8b4" stroke-width="2"/>`; for (let j = 1; j < r.h; j++) s += `<rect x="${X}" y="${Y + j * c}" width="${c}" height="${c}" fill="none" stroke="#9aa8b4" stroke-width="2"/>`; }
      if (r.kind === 'sides' || K.hint) s += `<text x="${X + r.w * c / 2}" y="${Y - 14}" font-size="38" font-weight="bold" text-anchor="middle" fill="#203040">${r.w} squares</text><text x="${X - 14}" y="${Y + r.h * c / 2 + 14}" font-size="38" font-weight="bold" text-anchor="end" fill="#203040">${r.h} squares</text>`;
      for (const [fx, fy] of [[X, Y], [X + r.w * c, Y], [X, Y + r.h * c], [X + r.w * c, Y + r.h * c]]) { const up = fy === Y ? -1 : 1; s += `<line x1="${fx}" y1="${fy}" x2="${fx}" y2="${fy + up * 40}" stroke="#333" stroke-width="4"/><path d="M${fx} ${fy + up * 40} l26 ${-up * 8} l-26 ${-up * 8} z" fill="#d23a2a"/>`; }   // flags stand outside the corners
      // the truck and what is left on it
      const bad = ph === 'show' && o.left > 0, tx = 1000;
      s += `<rect x="${tx}" y="330" width="380" height="120" fill="#5a6a48"/><rect x="${tx + 380}" y="360" width="120" height="90" rx="10" fill="#4a5a3a"/>` +
        `<circle cx="${tx + 80}" cy="460" r="34" fill="#222"/><circle cx="${tx + 300}" cy="460" r="34" fill="#222"/><circle cx="${tx + 440}" cy="460" r="34" fill="#222"/>`;
      for (let i = 0; i < Math.min(10, truck); i++) s += `<rect x="${tx + 30}" y="${314 - i * 14}" width="320" height="12" fill="#7d858c" stroke="#4a5056" stroke-width="2"/>`;
      s += `<text x="${tx + 190}" y="115" font-size="110" font-weight="bold" text-anchor="middle" fill="${bad ? '#d23a2a' : '#203040'}">${truck}</text>` +
        `<text x="${tx + 190}" y="165" font-size="40" text-anchor="middle" fill="${bad ? '#d23a2a' : '#203040'}">${bad ? (truck === 1 ? 'mat left over' : 'mats left over') : truck === 1 ? 'mat on the truck' : 'mats on the truck'}</text>`;
      return s + '</svg>';
    },
  };

  const TYPES = { rations, fence, cargo, matting };

  // ---------- shared round loop ----------
  function newRound(K, k) {
    K.k = k; K.r = K.T.make(k, K.lvl, K.spec); K.phase = 'plan'; K.t = 0; K.out = null; K.tries = 0; K.hint = false; K.msg = null; K.shownAt = Date.now();
  }
  function start(spec, ctx, opts) {
    const T = TYPES[spec.type]; if (!T) return null;
    const o = opts || {}, K = { spec, ctx, T, n: Math.max(1, Math.min(T.rounds, spec.n || T.rounds)), got: 0, asked: 0, hold: {}, preview: !!o.preview, log: [] };
    K.lvl = code => Math.max(1, Math.min(3, (ctx.level && ctx.level(code)) || 1));
    newRound(K, Math.max(0, Math.min(K.n - 1, o.round | 0)));
    if (o.demo) { T.demo(K.r, o.demo); commit(K); K.phase = 'show'; K.t = K.out.frames; if (!K.out.ok) K.hint = true; }
    Tasks.active = K; render(K); return K;
  }
  // One record per round, from the first commit only, as the proposal sets out (section 3).
  function commit(K) {
    const r = K.r, out = K.T.commit(r); K.out = out; K.tries++;
    if (K.tries === 1) {
      K.asked++; if (out.ok) K.got++;
      const q = { id: null, war: K.ctx.war || null, subject: 'math', skill: r.skill, label: r.label, diff: K.lvl(r.skill), fiction: true, mode: 'action',
        prompt: r.prompt, choices: out.ok ? [out.chosen] : [out.chosen, out.answer], answer: out.ok ? 0 : 1 };
      K.log.push({ round: K.k, skill: r.skill, ok: out.ok });
      if (!K.preview && K.ctx.record) K.ctx.record(q, out.ok, 0, { ms: Date.now() - K.shownAt });
    }
    K.phase = 'run'; K.t = 0;
  }
  function step(K) {
    const c = K.ctx, hit = c.hit, down = c.down || (() => false);
    // A held direction repeats after about a third of a second, then about twelve times a second.
    const go = {}; for (const d of DIRS) { if (down(d)) K.hold[d] = (K.hold[d] || 0) + 1; else K.hold[d] = 0; go[d] = hit(d) || (K.hold[d] > 20 && K.hold[d] % 5 === 0); }
    if (K.phase === 'plan') {
      let ch = false; for (const d of DIRS) if (go[d] && K.T.adjust(K.r, d)) ch = true;
      if (hit('b')) { K.T.reset(K.r); ch = true; }
      if (hit('a')) { commit(K); ch = true; }
      if (ch) render(K);
    } else if (K.phase === 'run') {
      K.t++;
      if (K.t >= K.out.frames || hit('a')) { K.phase = 'show'; K.t = K.out.frames; if (!K.out.ok) K.hint = true; render(K); }
      else if (K.t % 3 === 0) render(K);
    } else if (K.out.ok) {
      if (hit('a')) { if (K.k + 1 < K.n) { newRound(K, K.k + 1); render(K); } else finish(K); }
    } else if (hit('a') || hit('b') || DIRS.some(d => hit(d))) {   // after a miss: back to planning, the hint stays on
      K.phase = 'plan'; K.out = null; K.t = 0;
      for (const d of DIRS) if (hit(d)) K.T.adjust(K.r, d);
      render(K);
    }
  }
  function finish(K) {
    const el = K.ctx.el; el.className = 'panel'; el.innerHTML = ''; Tasks.active = null;
    if (K.ctx.end) K.ctx.end({ got: K.got, asked: K.asked });
  }
  function render(K) {
    const el = K.ctx.el, r = K.r, o = K.out, who = K.spec.who || '';
    el.className = 'panel task'; el.style.display = 'flex';
    const pk = [].concat(K.T.picker(r)), area = K.ctx.areaName ? K.ctx.areaName(K.T.area) : '';
    const keys = typeof K.T.keys === 'function' ? K.T.keys(r) : K.T.keys;
    const say = K.phase === 'show' ? (o.ok ? `<div class="tsay good">${esc(who ? who + ': ' : '')}${esc(o.good)}</div>` : `<div class="tsay bad">${esc(who ? who + ': ' : '')}${esc(o.fault)}</div>`)
      : K.phase === 'plan' && K.hint ? '<div class="tsay">Change it and try again.</div>' : '<div class="tsay"></div>';
    const hint = K.phase === 'plan' ? keys : K.phase === 'run' ? '✕ skip ahead' : o.ok ? (K.k + 1 < K.n ? '✕ next round' : '✕ finish') : '✕ change it and try again';
    el.innerHTML = `<div class="top">${esc(K.spec.title || K.T.name)}${area ? '   ·   Skill: ' + esc(area) : ''}   ·   Round ${K.k + 1} of ${K.n}</div>` +
      `<div class="tprompt">${esc(r.prompt)}</div><div class="tboard">${K.T.draw(r, K)}</div>` +
      // The loading sheet: one row per number he sets. The row being set is lit while planning; a given row is grey.
      `<div class="tbar">${pk.map(x => { const on = K.phase === 'plan' && !x.fixed && (pk.length === 1 || x.on);
        return `<span class="trow${x.fixed ? ' fixed' : ''}"><span class="tlab">${esc(x.label)}</span><span class="tnum${on ? ' on' : ''}">${on ? '◀ ' : ''}${esc(x.value)}${on ? ' ▶' : ''}</span></span>`; }).join('')}</div>` +
      say + `<div class="hint">${esc(hint)}</div>`;
  }

  // Board styles live here so that index.html needs only the script tag.
  if (typeof document !== 'undefined' && document.head && document.createElement) {
    const st = document.createElement('style');
    st.textContent = '#quiz.task { overflow: hidden; padding: 2vh 2.5vw 6vh; }' +
      '#quiz.task .tprompt { font-size: 4.6vh; font-weight: bold; margin-bottom: 1vh; line-height: 1.25; }' +
      '#quiz.task .tboard { flex: 1; min-height: 0; }' +
      '#quiz.task .tboard svg { width: 100%; height: 100%; display: block; }' +
      '#quiz.task .tbar { display: flex; justify-content: center; align-items: center; gap: 2vw; margin-top: 1vh; font-size: 4vh; color: #c8d4ec; }' +
      '#quiz.task .tnum { font-size: 7vh; font-weight: bold; color: #fff; min-width: 4ch; text-align: center; border: .4vh solid #4a5a80; border-radius: 1.2vh; padding: 0 1.5vw; }' +
      '#quiz.task .tnum.on { color: #ffd76a; border-color: #ffd76a; background: #2a3a66; }' +
      '#quiz.task .trow { display: inline-flex; align-items: center; gap: 1.5vw; } #quiz.task .trow + .trow { margin-left: 3vw; } #quiz.task .trow.fixed { opacity: .6; }' +
      '#quiz.task .tsay { font-size: 4vh; min-height: 5vh; margin-top: .8vh; color: #ffe9a8; text-align: center; }' +
      '#quiz.task .tsay.bad { color: #ff9a8a; } #quiz.task .tsay.good { color: #7fe89a; }' +
      '#quiz.task .hint { font-size: 2.8vh; }';
    document.head.appendChild(st);
  }
  const Tasks = { TYPES, start, step, active: null };
  window.Tasks = Tasks;
})();
