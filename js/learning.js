// Adaptive practice model, saved progress and math question generators.
// A question: {skill, subject, diff, prompt, passage?, choices[4], answer (index), explain}
(() => {
  // The save key never changes between game versions. migrate() adds any field a newer version needs and keeps
  // everything already stored, so updating the game files does not lose progress or the answer log.
  const KEY = 'studygame_save_v1';
  // Money. The wallet is a map from the value of a piece in cents to how many of that piece are held, so a new
  // denomination ($50, $100) is one more entry in DENOMS and needs no change to saved data. All money is whole cents.
  const DENOMS = [1, 5, 10, 25, 50, 100, 200, 500, 1000, 2000];
  const DESC = () => [...DENOMS].sort((a, b) => b - a);
  const freshMoney = stamp => ({ earnedCents: 0, spentCents: 0, byArea: {}, bySource: {}, adjust: [], purchases: [], counting: [], opening: null, migrated: stamp ? Date.now() : 0 });
  // Adds cents to a wallet as the fewest pieces (largest first).
  function give(w, cents) { for (const d of DESC()) { const n = Math.floor(cents / d); if (n > 0) { w[d] = (w[d] || 0) + n; cents -= n * d; } } return w; }
  const cleanWallet = w => { const o = {}; if (w && typeof w === 'object' && !Array.isArray(w)) for (const k in w) { const v = +k, n = Math.floor(+w[k]); if (Number.isInteger(v) && v > 0 && n > 0) o[v] = n; } return o; };
  const wTotal = w => Object.keys(w).reduce((a, k) => a + (+k) * (w[k] | 0), 0);
  const takeFrom = (w, used) => { for (const k in used) { w[k] = (w[k] || 0) - used[k]; if (w[k] <= 0) delete w[k]; } };
  // The pieces to pay a price from a wallet: exactly the price if the wallet allows it, otherwise the smallest total that
  // covers it (the game gives the change back). Among sets with the same total, the fewest pieces. Null if the wallet is short.
  function plan(price, w) {
    price = Math.round(price);
    const total = wTotal(w); if (price <= 0 || total < price) return null;
    const ds = Object.keys(w).map(Number).filter(d => w[d] > 0).sort((a, b) => b - a), cap = Math.min(total, price + ds[0]);
    let prev = new Array(cap + 1).fill(Infinity); prev[0] = 0; const pick = [];
    for (const d of ds) {
      const cur = new Array(cap + 1).fill(Infinity), ch = new Array(cap + 1).fill(0);
      for (let s = 0; s <= cap; s++) for (let k = 0; k <= w[d] && k * d <= s; k++) { const v = prev[s - k * d] + k; if (v < cur[s]) { cur[s] = v; ch[s] = k; } }
      pick.push(ch); prev = cur;
    }
    let s = price; while (s <= cap && prev[s] === Infinity) s++;
    if (s > cap) return null;
    const used = {}, paid = s;
    for (let i = ds.length - 1; i >= 0; i--) { const k = pick[i][s]; if (k) used[ds[i]] = k; s -= k * ds[i]; }
    return { used, paid, change: paid - price };
  }
  const fresh = () => ({ v: 2, tick: 0, skills: {}, recent: [], levels: {}, journal: [], log: [], progress: {}, flagged: [], recentAreas: [], notes: [], settings: {},
    stars: { earned: 0, spent: 0 }, upgrades: {}, badges: {}, codename: null, parentNotes: [], letterCount: {}, grade4: null,
    writing: [], writeLevel: 1, writeLevelSince: 0, writeDrafts: {}, wallet: {}, money: freshMoney(true) });
  const migrate = s => {
    const hadMoney = !!s.money && typeof s.money === 'object' && !Array.isArray(s.money);   // saves from before the dollars have no money record
    const f = fresh(); for (const k in f) if (s[k] == null) s[k] = f[k];
    for (const k of ['stars', 'upgrades', 'badges', 'letterCount']) if (typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = f[k];   // older saves start with no stars
    // Dollars. A save with no money record gets its unspent stars (earned minus spent) as $0.25 each, once. Upgrades already bought stay bought and S.stars is not touched.
    if (!hadMoney) {
      const unspent = Math.max(0, (+s.stars.earned || 0) - (+s.stars.spent || 0)), cents = Math.round(unspent * 25);
      s.wallet = {}; give(s.wallet, cents); s.money = freshMoney(true); s.money.opening = { source: 'star_conversion', stars: unspent, cents, t: Date.now() };
    } else {
      s.wallet = cleanWallet(s.wallet);
      const m = s.money, d = freshMoney(false);
      for (const k of ['earnedCents', 'spentCents']) m[k] = Math.max(0, Math.round(+m[k] || 0));
      for (const k of ['byArea', 'bySource']) if (!m[k] || typeof m[k] !== 'object' || Array.isArray(m[k])) m[k] = d[k];
      for (const k of ['adjust', 'purchases', 'counting']) m[k] = Array.isArray(m[k]) ? m[k].filter(x => x && typeof x === 'object') : [];
      if (typeof m.migrated !== 'number') m.migrated = Date.now();
    }
    // Codename and parent letters (added later): older saves have none, and anything malformed is dropped.
    if (!Array.isArray(s.parentNotes)) s.parentNotes = [];
    s.parentNotes = s.parentNotes.filter(n => n && typeof n.text === 'string');
    const c = s.codename; if (!c || typeof c !== 'object' || ![c.adj, c.animal, c.action].every(x => typeof x === 'string' && x)) s.codename = null;
    // Writing challenges (js/writing.js), added later: pieces he typed, the writing level 1 to 8, drafts kept when he leaves. Nothing here is in the answer log.
    if (!Array.isArray(s.writing)) s.writing = [];
    s.writing = s.writing.filter(w => w && typeof w.sent === 'string' && w.step >= 1 && w.step <= 8);
    s.writeLevel = Math.max(1, Math.min(8, s.writeLevel | 0 || 1)); if (typeof s.writeLevelSince !== 'number') s.writeLevelSince = 0;
    if (!s.writeDrafts || typeof s.writeDrafts !== 'object' || Array.isArray(s.writeDrafts)) s.writeDrafts = {};
    if (typeof s.grade4 !== 'number') s.grade4 = null;   // time Grade 4 was reached; older saves have none and are judged from their ratings
    s.v = 2; return s;
  };
  const SESSION = Date.now();
  let S;
  try {
    const raw = localStorage.getItem(KEY);
    S = raw ? migrate(JSON.parse(raw)) : fresh();
    if (raw) localStorage.setItem(KEY + '_backup', raw);   // the save as it stood before this session
  } catch (e) { try { localStorage.setItem(KEY + '_unreadable', localStorage.getItem(KEY) || ''); } catch (e2) {} S = fresh(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = R(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Build a 4-choice numeric item from the correct value and candidate wrong values.
  function num(skill, diff, prompt, correct, wrongs, explain) {
    const set = [];
    for (const w of wrongs) if (w !== correct && w >= 0 && !set.includes(w)) set.push(w);
    let k = 1;
    while (set.length < 3) { const w = correct + k; if (!set.includes(w)) set.push(w); k = k > 0 ? -k : -k + 1; if (correct + k < 0) k = -k + 1; }
    const choices = shuffle([correct, ...set.slice(0, 3)]);
    return { skill, subject: 'math', diff, prompt, choices: choices.map(String), answer: choices.indexOf(correct), explain };
  }

  // Skill names are plain words here; they are mapped to Georgia standard codes in the level data.
  const GEN = {
    multiplication_facts(d) {
      const a = R(2, d === 1 ? 5 : d === 2 ? 9 : 12), b = R(2, d === 1 ? 5 : 9);
      return num('multiplication_facts', d, `${a} × ${b} = ?`, a * b, [a * b + a, a * b - b, a + b, a * (b + 1)],
        `${a} × ${b} means ${a} groups of ${b}. Skip-count by ${b}, ${a} times, to reach ${a * b}.`);
    },
    division_facts(d) {
      const b = R(2, d === 1 ? 5 : 9), q = R(2, d === 3 ? 12 : 9);
      return num('division_facts', d, `${b * q} ÷ ${b} = ?`, q, [q + 1, q - 1, b, q + 2],
        `Ask: ${b} times what number makes ${b * q}? ${b} × ${q} = ${b * q}, so the answer is ${q}.`);
    },
    addition_within_1000(d) {
      const hi = d === 1 ? 99 : d === 2 ? 499 : 899, a = R(d === 1 ? 11 : 101, hi), b = R(d === 1 ? 11 : 101, Math.min(hi, 999 - a));
      return num('addition_within_1000', d, `${a} + ${b} = ?`, a + b, [a + b + 10, a + b - 10, a + b + 100, a + b - 1],
        `Add the ones, then the tens, then the hundreds. Regroup when a column makes 10 or more. ${a} + ${b} = ${a + b}.`);
    },
    subtraction_within_1000(d) {
      const hi = d === 1 ? 99 : d === 2 ? 500 : 999, a = R(d === 1 ? 30 : 200, hi), b = R(11, a - 5);
      return num('subtraction_within_1000', d, `${a} − ${b} = ?`, a - b, [a - b + 10, a - b - 10, a - b + 2, a + b],
        `Check by adding back: ${a - b} + ${b} = ${a}.`);
    },
    rounding(d) {
      const to = d === 1 ? 10 : d === 2 ? 100 : (Math.random() < .5 ? 10 : 100), n = R(to === 10 ? 12 : 120, 989);
      const ans = Math.round(n / to) * to;
      return num('rounding', d, `Round ${n} to the nearest ${to}.`, ans, [ans + to, ans - to, Math.floor(n / to) * to, Math.ceil(n / to) * to],
        `${n} is between ${Math.floor(n / to) * to} and ${Math.floor(n / to) * to + to}. It is closer to ${ans}.`);
    },
    area_rectangles(d) {
      const a = R(2, d === 1 ? 5 : 9), b = R(2, d === 3 ? 12 : 9);
      return num('area_rectangles', d, `A rectangle is ${a} units long and ${b} units wide. What is its area in square units?`, a * b, [a + b, 2 * (a + b), a * b + a, a * b - 1],
        `Area is length × width: ${a} × ${b} = ${a * b} square units.`);
    },
  };

  const st = skill => S.skills[skill] || (S.skills[skill] = { n: 0, c: 0, streak: 0, lvl: 1, box: 0, due: 0 });
  const GAP = [1, 4, 8, 16, 32];

  // Skill areas. A stage of the game works on one area and the report rates each area.
  // match: strand of the Georgia standard code with the grade digit removed (3.NR.4.1 -> NR.4).
  // ga: the Georgia domain the strand belongs to. star: the nearest Star Math / Star Reading domain
  // (this pairing is the game author's reading of the domain descriptions in research/standards, not Renaissance's).
  const AREAS = [
    { id: 'place_value', short: 'Place value', subject: 'math', name: 'Place value and rounding', ga: 'Numerical Reasoning (3.NR.1)', star: 'Numbers and Operations', match: ['NR.1'], gen: ['rounding'] },
    { id: 'add_subtract', short: 'Add and subtract', subject: 'math', name: 'Addition and subtraction', ga: 'Patterning & Algebraic Reasoning (3.PAR.2)', star: 'Numbers and Operations', match: ['PAR.2'], gen: ['addition_within_1000', 'subtraction_within_1000'] },
    { id: 'multiply_divide', short: 'Multiply and divide', subject: 'math', name: 'Multiplication and division', ga: 'Patterning & Algebraic Reasoning (3.PAR.3)', star: 'Numbers and Operations; Algebra', match: ['PAR.3'], gen: ['multiplication_facts', 'division_facts'] },
    { id: 'fractions', short: 'Fractions', subject: 'math', name: 'Fractions', ga: 'Numerical Reasoning (3.NR.4)', star: 'Numbers and Operations', match: ['NR.4', 'NR.5'] },
    { id: 'measurement', short: 'Measurement', subject: 'math', name: 'Measurement, time and data', ga: 'Measurement & Data Reasoning (3.MDR.5)', star: 'Geometry and Measurement; Data Analysis, Statistics, and Probability', match: ['MDR.5', 'MDR.6'] },
    { id: 'geometry', short: 'Shapes', subject: 'math', name: 'Shapes, area and perimeter', ga: 'Geometric & Spatial Reasoning (3.GSR.6, 7, 8)', star: 'Geometry and Measurement', match: ['GSR.6', 'GSR.7', 'GSR.8'], gen: ['area_rectangles'] },
    { id: 'grade4_numbers', short: 'Larger numbers', subject: 'math', name: 'Larger numbers (grade 4)', ga: 'Grade 4 Numerical Reasoning (4.NR.2)', star: 'Numbers and Operations', match: ['NR.2'], ext: true },
    { id: 'reading', short: 'Reading', subject: 'ela', name: 'Reading: main idea, details and how ideas connect', ga: 'Texts: Techniques (3.T.T)', star: 'Comprehension Strategies and Constructing Meaning; Analyzing Literary Text', match: ['T.T'], legacy: ['main_idea', 'key_details'] },
    { id: 'evidence', short: 'Evidence', subject: 'ela', name: 'Reading: evidence, purpose and text structure', ga: 'Texts: Context, Structure & Style, Research & Analysis (3.T.C, 3.T.SS, 3.T.RA, 3.P)', star: "Understanding Author's Craft; Analyzing Argument and Evaluating Text", match: ['T.RA', 'T.C', 'T.SS', 'P.'] },
    { id: 'vocabulary', short: 'Vocabulary', subject: 'ela', name: 'Vocabulary', ga: 'Language: Vocabulary (3.L.V)', star: 'Word Knowledge and Skills', match: ['L.V'], legacy: ['vocabulary_in_context'] },
    { id: 'grammar', short: 'Grammar', subject: 'ela', name: 'Grammar and conventions', ga: 'Language: Grammar & Conventions (3.L.GC)', star: '', match: ['L.GC'], legacy: ['plural_nouns'] },
  ];
  // Workbench upgrades, bought with dollars. vals[k] is the number the game uses at level k (vals[0] is the starting value);
  // price[k] is the cost in cents of going from level k to k + 1 (the old star price times 25). None of these touches questions or scoring.
  const UPGRADES = [
    { id: 'reach', name: 'Reach', what: 'Your toss flies farther.', vals: [34, 44, 54, 64], price: [125, 225, 350] },
    { id: 'quick', name: 'Quick hands', what: 'You can toss again sooner.', vals: [18, 14, 11, 8], price: [125, 225, 350] },
    { id: 'wide', name: 'Wide pulse', what: 'Your toss reaches opponents in a wider circle.', vals: [9, 14, 20], price: [175, 300] },
    { id: 'stun', name: 'Long stun', what: 'Opponents stay frozen longer after a toss.', vals: [14, 30, 50], price: [125, 225] },
    { id: 'heart', name: 'Extra heart', what: 'One more heart to start with.', vals: [3, 4, 5], price: [200, 350] },
    { id: 'boots', name: 'Swift boots', what: 'You walk faster.', vals: [1.5, 1.75, 2], price: [150, 275] },
    { id: 'compass', name: 'Field Handbook (Compass arrow)', what: 'An arrow at the top of the screen points to the nearest mission.', vals: [0, 1], price: [150], cat: 'compass', tier: 2, opens: 'training_camp',
      fact: { id: 'rw48', src: 'https://www.nps.gov/vafo/learn/historyculture/valley-forge-history-and-significance.htm', text: 'Baron von Steuben, a former Prussian officer, trained the soldiers at Valley Forge and wrote a handbook for the army.' } },
    { id: 'shield', name: 'Shield', what: 'After a bump, you stay safe for longer.', vals: [90, 140, 200], price: [125, 225] },
    // Tools, moves, helpers, looks and Compass abilities (upgrades_and_moves_proposal.md section 2). cat: tools, moves, helpers, looks or compass.
    // tier 1 to 5 sets the price ($1.00 a tier; Long Dash has a second level at the next tier). opens: the chapter whose first entry shows the row in the Workbench.
    // fact: the sourced card shown with the row (id, src and text word for word from research/facts; checked by validate_levels.js). cycle: when owned, pressing buy again changes the choice.
    // The gear rows (lantern, spyglass, rope, waypoint, bluemap) are used with L1 (key L) and chosen with R3 (key G); the others work on their own.
    { id: 'hurdle', name: 'Hurdle Step', what: 'Walk into a fence, a row of sandbags or a crate and hop over it, when open ground is on the other side.', vals: [0, 1], price: [300], cat: 'moves', tier: 3, opens: 'training_camp' },
    { id: 'scout', name: "Scout's Colors", what: 'Choose the colors of your coat. Press ✕ here to change them.', vals: [0, 1], price: [100], cat: 'looks', tier: 1, opens: 'training_camp', cycle: 'look' },
    { id: 'pulsecolor', name: 'Pulse Colors', what: 'Choose the color of your toss. Press ✕ here to change it.', vals: [0, 1], price: [100], cat: 'looks', tier: 1, opens: 'training_camp', cycle: 'pulse' },
    { id: 'lantern', name: 'Signal Lantern', what: 'Press L1 (key L) to set a lantern. It opens a dark doorway nearby for good. Pressing ✕ at the doorway works too.', vals: [0, 1], price: [200], cat: 'tools', tier: 2, opens: 'revolutionary_war', gear: true,
      fact: { id: 'rw12', src: 'https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm', text: 'Paul Revere planned a lantern signal in the North Church steeple with friends across the river: two lanterns if the British went out by water, one if they went by land.' } },
    { id: 'tock', name: "Tock's Ear", what: 'The Compass in the corner pulses when a fact card or a keepsake is close. It never says where.', vals: [0, 1], price: [200], cat: 'helpers', tier: 2, opens: 'revolutionary_war' },
    { id: 'longdash', name: 'Long Dash', what: 'Your dash goes farther and is ready again sooner. Needs the Quick Dash badge.', vals: [12, 18, 24], price: [200, 300], cat: 'moves', tier: 2, opens: 'revolutionary_war' },
    { id: 'spyglass', name: 'Spyglass', what: 'Hold L1 (key L) to look far ahead. A ring on the ground shows how far each opponent notices you.', vals: [0, 1], price: [200], cat: 'tools', tier: 2, opens: 'civil_war', gear: true,
      fact: { id: 'cw31', src: 'https://www.nps.gov/articles/000/air-balloons-in-the-civil-war.htm', text: 'The Union used balloons tied to the ground with ropes to look at enemy positions. The people in the basket sent messages down with signal flags or a telegraph.' } },
    { id: 'courier', name: 'Courier Satchel', what: 'You pick up items from three tiles away.', vals: [0, 1], price: [200], cat: 'tools', tier: 2, opens: 'world_war_2',
      fact: { id: 'ww2_062', src: 'https://www.nps.gov/articles/000/6888th.htm', text: 'Major Charity Adams led the 6888th battalion. Most of its soldiers were Black women. They sorted mail for American troops in Europe. Their motto was "No mail, low morale."' } },
    { id: 'wboots', name: 'Winter Boots', what: 'Mud and snow do not slow you down.', vals: [0, 1], price: [200], cat: 'tools', tier: 2, opens: 'korean_war',
      fact: { id: 'kw_026', src: 'https://www.pbs.org/wgbh/americanexperience/features/chosin-battle/', text: "The Marines' winter clothing was bulky but it worked, except for a boot called the shoe-pac. Sweat froze inside the boot, and many men got frostbite on their feet." } },
    { id: 'medic', name: 'Medic Satchel', what: 'Standing still brings back a heart every three seconds. In two-player play, standing still beside your partner brings theirs back too.', vals: [0, 1], price: [300], cat: 'tools', tier: 3, opens: 'korean_war',
      fact: { id: 'kw_078', src: 'https://www.nps.gov/kowa/learn/historyculture/on-patrol.htm', text: 'The statues at the memorial show different jobs. One statue is a radio operator. Another is a medic, who carries no weapon.' } },
    { id: 'teampulse', name: 'Team Pulse', what: 'In two-player play, when both players toss at nearly the same moment, both tosses reach wider and freeze longer.', vals: [0, 1], price: [300], cat: 'helpers', tier: 3, opens: 'cold_war' },
    { id: 'rope', name: 'Line Thrower', what: 'Press L1 (key L) to throw a rope ahead. It makes a crossing at a post on a bank or a gap. Pressing ✕ at the post works too.', vals: [0, 1], price: [300], cat: 'tools', tier: 3, opens: 'vietnam_war', gear: true,
      fact: { id: 'vn_036', src: 'https://www.history.navy.mil/content/history/museums/hrnm/explore/VietnamExhibitPage/LogisticsReloadV1/FromBeanstoBulletsUNREPv2Reload.html', text: 'Navy ships passed fuel, food and ammunition to other ships while both kept moving. Sailors shot lines across from one ship to the other, and helicopters also carried supplies between ships.' } },
    { id: 'waypoint', name: 'Waypoint', what: 'Press L1 (key L) to plant a beacon. Press it again, two tiles or more away, and the Compass pulls you back to it. It never skips a mission.', vals: [0, 1], price: [300], cat: 'compass', tier: 3, opens: 'gulf_war_1991', gear: true,
      fact: { id: 'gw031', src: 'https://www.army.mil/article/7457/gps_goes_to_war_the_global_positioning_system_in_operation_desert_storm', text: 'GPS uses satellites to tell people where they are. The Gulf War was the first big land campaign to use GPS widely, and it helped soldiers find their way in a desert with no landmarks.' } },
    { id: 'bluemap', name: 'Blue Map', what: 'Press L1 (key L) to show or hide a small map in the corner. It shows you, your partner, people with a mission, and the exit once it opens.', vals: [0, 1], price: [400], cat: 'compass', tier: 4, opens: 'iraq_war_2003', gear: true,
      fact: { id: 'f36', src: 'https://en.wikipedia.org/wiki/Blue_force_tracking', text: 'Blue Force Tracking used GPS and satellites to show friendly units as blue symbols on a computer map inside a vehicle. It was used in Iraq in 2003.' } },
    // Weapons (js/arms.js): stylized, bought once, each with a cooldown or charges that refill at every finished mission. Fired with Triangle (key I), changed with R1 (key O).
    // Price is the tier in dollars ($1.00 a tier, in cents). opens: the chapter whose first entry shows the row. They act on opponents only and never touch a question, a rating or a coin.
    { id: 'w_beanbag', name: 'Heavy Beanbag', what: 'A big slow bag that hits hard and reaches six tiles. Press ▲ (key I) to throw it.', vals: [0, 1], price: [200], cat: 'weapons', tier: 2, opens: 'training_camp' },
    { id: 'w_slingshot', name: 'Slingshot', what: 'A small fast pebble of clay that flies fourteen tiles. Press ▲ (key I) to fire it.', vals: [0, 1], price: [200], cat: 'weapons', tier: 2, opens: 'training_camp' },
    { id: 'w_drum', name: 'Thunder Drum', what: 'A ring of drumbeat dust spreads four tiles around you and knocks opponents back. Ready again after fifteen seconds.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'revolutionary_war' },
    { id: 'w_catapult', name: 'Catapult Lob', what: 'Hold ▲ (key I) to show a marker, move it with the stick, let go to send a bundle that lands after one second. Three a mission.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'revolutionary_war' },
    { id: 'w_ricochet', name: 'Ricochet Ball', what: 'A hard rubber ball that bounces off up to four walls and reaches opponents behind cover.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'civil_war' },
    { id: 'w_confetti', name: 'Confetti Launcher', what: 'A tube that sends a slow shell seven tiles and bursts into a big cloud of colored paper. Three a mission.', vals: [0, 1], price: [400], cat: 'weapons', tier: 4, opens: 'world_war_2' },
    { id: 'w_sandbag', name: 'Sandbag Drop', what: 'A marker shows where it will land. A moment later a bundle of sandbags drops from above with a thump. Two a mission.', vals: [0, 1], price: [400], cat: 'weapons', tier: 4, opens: 'korean_war' },
    { id: 'w_net', name: 'Net Launcher', what: 'A net opens two tiles wide and holds the opponents in it for six seconds. A second hit on a netted opponent sends it away.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'cold_war' },
    { id: 'w_smoke', name: 'Dream Smoke Canister', what: 'A canister rolls five tiles and pops into a lavender cloud that makes opponents drowsy and sleepy for five seconds.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'cold_war' },
    { id: 'w_pad', name: 'Bounce Pad', what: 'A spring cushion set at your feet. A moment later it is ready, and the first opponent that steps on it is thrown up in a spin. Two a mission.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'vietnam_war' },
    { id: 'w_hoop', name: 'Boomerang Hoop', what: 'A spinning hoop flies six tiles and comes back, hitting opponents on the way out and on the way back.', vals: [0, 1], price: [300], cat: 'weapons', tier: 3, opens: 'vietnam_war' },
    { id: 'w_flare', name: 'Dazzle Flare', what: 'A flare lands eight tiles away and burns bright for five seconds. Opponents near it freeze, and any hit on one does double.', vals: [0, 1], price: [200], cat: 'weapons', tier: 2, opens: 'gulf_war_1991' },
    { id: 'w_bubble', name: 'Time Bubble', what: 'A Compass bubble grows around you. Small opponents inside rise in bubbles and pop away; big ones lose two hearts of strength. Two a mission.', vals: [0, 1], price: [500], cat: 'weapons', tier: 5, opens: 'iraq_war_2003' },
  ];
  // Skill badges: reaching "Strong" in a grade 3 skill area unlocks its badge for good. Each grants one ability (engine.js).
  const BADGES = [
    { id: 'twin', area: 'place_value', name: 'Twin Toss', what: 'Each toss splits in two.' },
    { id: 'rest', area: 'add_subtract', name: 'Rest and Recover', what: 'Stand still and your hearts slowly fill back up.' },
    { id: 'pierce', area: 'multiply_divide', name: 'Piercing Toss', what: 'Your toss passes through the first opponent and keeps going.' },
    { id: 'dash', area: 'fractions', name: 'Quick Dash', what: 'Press ○ (or K) for a short burst of speed.' },
    { id: 'quiet', area: 'measurement', name: 'Quiet Steps', what: 'Opponents notice you only when you are closer.' },
    { id: 'bank', area: 'geometry', name: 'Bank Shot', what: 'Your toss bounces off one wall.' },
    { id: 'mission', area: 'reading', name: 'Mission Heart', what: 'Finishing a mission gives back one heart.' },
    { id: 'seek', area: 'evidence', name: 'Seeker Toss', what: 'Your toss curves toward a nearby opponent.' },
    { id: 'bounce', area: 'vocabulary', name: 'Bounce Back', what: 'An opponent that bumps you is frozen for a moment.' },
    { id: 'voice', area: 'grammar', name: 'Friendly Voice', what: 'You can talk to people from a little farther away.' },
  ];
  const areaOf = skill => { const k = String(skill).replace(/^\d\./, ''); return AREAS.find(a => a.match.some(m => k.startsWith(m)) || (a.gen || []).includes(skill) || (a.legacy || []).includes(skill)) || null; };
  const areaId = skill => (areaOf(skill) || {}).id;
  const LABEL = ['Not rated yet', 'Needs work', 'Getting there', 'Strong'];
  // Rating of an area from the answer log: the last 12 answers decide it, so it moves as he improves.
  function areaStats(id, only) {
    const rows = S.log.filter(e => areaId(e.skill) === id && (!only || only(e)));
    const last = rows.slice(-12), c = rows.filter(e => e.ok).length, rc = last.filter(e => e.ok).length;
    const pct = last.length ? rc / last.length : 0;
    const rating = rows.length < 4 ? 0 : pct < .6 ? 1 : pct < .85 ? 2 : 3;
    return { n: rows.length, c, recentN: last.length, recentC: rc, pct, rating, label: LABEL[rating], act: rows.filter(e => e.mode === 'action').length };
  }
  // Grade badge. Grade 3 until every grade 3 area (the ten without ext) is rated Strong at the same time; then Grade 4
  // for good. Judged from the ratings above; the save keeps only the time it was first reached (S.grade4), so that a
  // later dip in one rating does not take the badge back. gradeReached() is the one check for anything that opens at
  // Grade 4 (the grade 4 practice area now, Grade 4 chapters later).
  const GRADE3 = AREAS.filter(a => !a.ext);
  function gradeStatus() {
    const rows = GRADE3.map(a => ({ id: a.id, name: a.name, short: a.short, subject: a.subject, ...areaStats(a.id) }));
    const strong = rows.filter(r => r.rating === 3), left = rows.filter(r => r.rating !== 3);
    const grade = S.grade4 || !left.length ? 4 : 3;
    return { grade, strong: strong.length, total: rows.length, left, rows };
  }
  const gradeReached = () => gradeStatus().grade;
  const extOpen = () => gradeReached() >= 4;
  // The questions a stage may use.
  function bankFor(spec) {
    const { subject = 'mix', war, ids, passages, area, assess } = spec, allowed = spec.skills;
    const hasIds = ids && ids.length, hasSk = allowed && allowed.length;   // a stage's own skill list narrows the bank even when an area is chosen, so the dialogue and the questions agree
    let bank = window.QUESTIONS.filter(q => hasIds ? ids.includes(q.id) : (subject === 'mix' || q.subject === subject) && (assess ? q.war === 'assessment' : q.war !== 'assessment' && (!q.war || !war || q.war === war)));
    if (passages && passages.length) {
      const texts = new Set(window.QUESTIONS.filter(q => passages.includes(q.id) && q.passage).map(q => q.passage));
      bank = bank.filter(q => q.passage ? texts.has(q.passage) : (!hasSk || allowed.includes(q.skill)));
    } else if (hasSk) bank = bank.filter(q => allowed.includes(q.skill));
    if (area) bank = bank.filter(q => areaId(q.skill) === area);
    else if (!assess && !extOpen()) bank = bank.filter(q => !(areaOf(q.skill) || {}).ext);   // grade 4 practice stays closed until Grade 4
    const gens = subject !== 'ela' && !hasIds && !assess ? Object.keys(GEN).filter(k => (!area || areaId(k) === area) && (!hasSk || allowed.includes(k))) : [];
    return { bank, gens };
  }

  // ---- Dad's recorded letters ----
  // Two sources, both keyed by dadKey(text): 'd' + 32-bit FNV-1a (hex) over 'dad' + '\u001f' + the letter exactly as
  // written, with {name} unfilled. Changed words give a new key, so they never play an old clip.
  // 1. Clips in the game files: window.DAD in audio/dad/manifest.js maps key -> 'audio/dad/dad_NN.m4a' (LEVEL_FORMAT.md).
  // 2. Takes recorded in Dad's Dispatch: this browser's IndexedDB only (database 'studygame_dad', store 'recordings'),
  //    never in the save (localStorage) or the report/backup file, so restore() and reset() leave them alone. Each take
  //    is also downloaded as a file for the game files. The record keeps its text, and playback requires it to match.
  // The cache is filled once at load, so the game can look a recording up at the moment a letter is shown.
  const DAD_DB = 'studygame_dad', DAD_STORE = 'recordings', dadCache = new Map(); let dadDb = null, dadSettled = false;
  const dadKey = text => { const s = 'dad\u001f' + String(text); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return 'd' + ('00000000' + h.toString(16)).slice(-8); };
  const idbReq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const dadTx = fn => dadReady.then(() => new Promise((ok, no) => {   // waits for storage to open
    if (!dadDb) return no(new Error('no storage'));
    const tx = dadDb.transaction(DAD_STORE, 'readwrite'); fn(tx.objectStore(DAD_STORE)); tx.oncomplete = () => ok(true); tx.onerror = tx.onabort = () => no(tx.error);
  }));
  const dadReady = (() => {
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(false);
      const r = indexedDB.open(DAD_DB, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(DAD_STORE)) r.result.createObjectStore(DAD_STORE, { keyPath: 'key' }); };
      return idbReq(r).then(db => { dadDb = db; return idbReq(db.transaction(DAD_STORE).objectStore(DAD_STORE).getAll()); })
        .then(rows => { for (const x of rows || []) if (x && x.key && x.blob) dadCache.set(x.key, x); return true; }).catch(() => false);
    } catch (e) { return Promise.resolve(false); }
  })().then(v => { dadSettled = true; return v; });
  const Dad = {
    ready: dadReady,
    available: () => !!dadDb,
    loaded: () => dadSettled,   // false for a moment after the page opens, while the takes are read from storage
    key: dadKey,
    has: key => dadCache.has(key),
    get: key => dadCache.get(key) || null,
    // The recording for a letter as written, or null. The stored words must match the letter's words exactly.
    forText(text) { const r = dadCache.get(dadKey(text)); return r && r.text === String(text) ? r : null; },
    list: () => [...dadCache.values()].sort((a, b) => a.t - b.t),
    put(text, kind, blob, source) {
      const rec = { key: dadKey(text), text: String(text), kind: kind || 'any', type: blob.type || 'audio/webm', blob, source: source || 'mic', t: Date.now() };
      return dadTx(st => st.put(rec)).then(() => { dadCache.set(rec.key, rec); return rec; });
    },
    del(key) { return dadTx(st => st.delete(key)).then(() => { dadCache.delete(key); return true; }); },
    // A letter's words changed and the parent chose to keep the recording: it moves to the new words.
    move(oldText, newText, kind) { const r = Dad.forText(oldText); if (!r) return Promise.resolve(null); return Dad.put(newText, kind || r.kind, r.blob, r.source).then(rec => Dad.del(r.key).then(() => rec)); },
    // A clip in the game files (audio/dad/manifest.js) for a letter as written, or null.
    fileFor(text) { const m = typeof window !== 'undefined' && window.DAD; return (m && m[dadKey(text)]) || null; },
  };

  const Learn = {
    AREAS, areaOf, areaStats, gradeStatus, gradeReached, dad: Dad,
    // Choose the one skill area a stage will work on: the weakest area that this stage has enough questions for.
    // Areas served in the last few stages are pushed back so that he is not given the same area every time.
    pickArea(spec) {
      const need = (spec.n || 3) + 1;
      const ext = extOpen();   // the grade 4 practice area is offered only from Grade 4 on
      let c = AREAS.filter(a => (spec.subject === 'mix' || !spec.subject || a.subject === spec.subject) && (!a.ext || ext))
        .map(a => { const b = bankFor({ ...spec, area: a.id }); return { a, size: b.gens.length ? 99 : b.bank.length }; }).filter(x => x.size >= need);
      if (!c.length) return null;
      const score = x => { const r = areaStats(x.a.id); return (r.rating === 0 ? .5 : 1 - r.pct) - .2 * S.recentAreas.slice(-3).filter(i => i === x.a.id).length - (x.a.ext ? .35 : 0) + Math.random() * .05; };
      c = c.map(x => ({ id: x.a.id, s: score(x) })).sort((p, q) => q.s - p.s);
      S.recentAreas.push(c[0].id); if (S.recentAreas.length > 12) S.recentAreas.shift(); save();
      return c[0].id;
    },
    // Choose the next question for a stage. spec: {subject, area, war, skills, ids, passages, assess, askedIds}
    // Within the stage's area: standards missed and due come first, then new ones, then the least mastered.
    // assess: cover as many different standards as possible, once each, with no generated items.
    next(spec) {
      const { bank, gens } = bankFor(spec), asked = spec.askedIds || [];
      const skills = [...new Set([...bank.map(q => q.skill), ...gens])];
      if (!skills.length) return null;
      if (spec.assess) {
        const left = bank.filter(q => !asked.includes(q.id)); if (!left.length) return null;
        const used = k => bank.filter(q => q.skill === k && asked.includes(q.id)).length;
        const low = Math.min(...left.map(q => used(q.skill))), pool = left.filter(q => used(q.skill) === low);
        const g = q => Math.abs((q.diff || 2) - 2), best = Math.min(...pool.map(g)), top = pool.filter(q => g(q) === best);
        return top[R(0, top.length - 1)];
      }
      const rank = k => { const s = S.skills[k]; if (!s || !s.n) return 1; if (s.due <= S.tick && s.box < 2) return 0; if (s.due <= S.tick) return 2 + s.box; return 10 + s.box; };
      const best = Math.min(...skills.map(rank));
      const pool = skills.filter(k => rank(k) === best);
      const skill = pool[R(0, pool.length - 1)];
      const lvl = st(skill).lvl;
      const mine = bank.filter(q => q.skill === skill);
      if (!mine.length) return GEN[skill](lvl);
      const unseen = mine.filter(q => !S.recent.includes(q.id) && !asked.includes(q.id));
      if (!unseen.length && GEN[skill]) return GEN[skill](lvl);
      const cand = unseen.length ? unseen : mine;
      const gap = q => Math.abs((q.diff || 1) - lvl), low = Math.min(...cand.map(gap));
      const top = cand.filter(q => gap(q) === low);
      return top[R(0, top.length - 1)];
    },
    record(q, ok, chosen) {
      const s = st(q.skill);
      if (q.label) s.label = q.label;
      S.log.push({ t: Date.now(), session: SESSION, id: q.id || null, war: q.war || null, skill: q.skill, label: q.label || null, level: s.lvl, prompt: q.prompt, choices: q.choices, chosen, answer: q.answer, ok, ...(q.mode ? { mode: q.mode } : {}) });   // mode 'action': a hands-on round (js/tasks.js)
      if (S.log.length > 5000) S.log.shift();
      S.tick++; s.n++;
      if (ok) { s.c++; s.streak++; s.box = Math.min(4, s.box + 1); if (s.streak % 3 === 0) s.lvl = Math.min(3, s.lvl + 1); }
      else { if (s.streak === 0) s.lvl = Math.max(1, s.lvl - 1); s.streak = 0; s.box = 0; }
      s.due = S.tick + (ok ? GAP[s.box] : 0);
      if (q.id) { S.recent.push(q.id); if (S.recent.length > 40) S.recent.shift(); }
      save();
    },
    report() {
      return Object.entries(S.skills).filter(([, s]) => s.n).map(([skill, s]) => ({ code: skill, skill: s.label ? `${s.label} (${skill})` : skill, attempts: s.n, correct: s.c, level: s.lvl, needsReview: s.box < 2 }))
        .sort((a, b) => (a.correct / a.attempts) - (b.correct / b.attempts));
    },
    // One row per skill area, with the standards inside it. assessOnly: count only answers given in the assessment chapter.
    areaReport(assessOnly) {
      const only = assessOnly ? e => e.war === 'assessment' : null;
      return AREAS.map(a => ({ ...a, ...areaStats(a.id, only), dollarsCents: only ? 0 : (S.money.byArea[a.id] | 0), ...Learn.timing(a.id), standards: Learn.report().filter(r => areaId(r.code) === a.id) }));
    },
    sessions() {
      const by = {};
      for (const e of S.log) { const x = by[e.session] || (by[e.session] = { start: e.session, end: e.t, n: 0, correct: 0 }); x.n++; x.end = e.t; if (e.ok) x.correct++; }
      return Object.values(by).sort((a, b) => b.start - a.start).map(x => ({ date: new Date(x.start).toLocaleString(), minutes: Math.max(1, Math.round((x.end - x.start) / 60000)), n: x.n, correct: x.correct }));
    },
    misses(n) { return S.log.filter(e => !e.ok).slice(-n).reverse(); },
    addFact(level, fact) { if (!S.journal.some(f => f.text === fact.text)) { S.journal.push({ level, text: fact.text, src: fact.src || '' }); save(); } },
    // A real person's words seen on a card (engine.js showLine): kept in the same journal list, marked by the quote id.
    addQuote(level, id, text, src) { if (!S.journal.some(f => f.quote === id)) { S.journal.push({ level, text, src: src || '', quote: id }); save(); } },
    journal() { return S.journal; },
    // A question the player or a parent marked as wrong or confusing, for the next round of fixes.
    flagQuestion(q) { S.flagged.push({ t: Date.now(), id: q.id || null, war: q.war || null, skill: q.skill, prompt: q.prompt, choices: q.choices, answer: q.answer }); save(); },
    flagged() { return S.flagged; },
    // Place in a level that is not finished yet: the missions done and the last safe spot.
    saveProgress(id, flags, home) { S.progress[id] = { flags: { ...flags }, home: { ...home } }; save(); },
    progress(id) { return S.progress[id] || null; },
    // Player settings (for example voices on or off), stored in the same save under S.settings.
    setting(k, dflt) { return S.settings && k in S.settings ? S.settings[k] : dflt; },
    setSetting(k, v) { S.settings = S.settings || {}; S.settings[k] = v; save(); },
    // Writes the whole save (progress, ratings, answer log, journal, flagged questions) to a file in the download folder.
    // The same file is the report for review outside the game and the backup that restore() reads.
    download() {
      const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), writingSummary: Learn.writingReport(), areas: Learn.areaReport().map(a => ({ id: a.id, name: a.name, ga: a.ga, star: a.star, answered: a.n, correct: a.c, recent: `${a.recentC}/${a.recentN}`, rating: a.label, earnedCents: a.dollarsCents, answersTimed: a.timed, medianSeconds: a.medianSec, shareUnder3Seconds: a.under3 })), dollars: { ...Learn.moneyReport(), note: 'All amounts in cents. earnedCents is what the game paid; adjustedCents is what a parent added or removed, kept apart; the opening balance is the conversion of unspent stars.' }, ...S }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `studygame_report_${new Date().toISOString().slice(0, 10)}.json`; a.click();
    },
    restore(text) {
      let d; try { d = JSON.parse(text); } catch (e) { return false; }
      if (!d || typeof d.skills !== 'object' || !Array.isArray(d.log)) return false;
      delete d.exported; delete d.areas; delete d.writingSummary; delete d.dollars;
      S = migrate(d); save(); return true;
    },
    // ---- stars, upgrades and badges (S.stars, S.upgrades, S.badges) ----
    UPGRADES, BADGES,
    stars() { const e = +S.stars.earned || 0, s = +S.stars.spent || 0; return { earned: e, spent: s, have: e - s }; },
    awardStars(n) { S.stars.earned = (+S.stars.earned || 0) + Math.max(0, n | 0); save(); return Learn.stars().have; },
    upLevel(id) { const u = UPGRADES.find(x => x.id === id); return u ? Math.max(0, Math.min(u.price.length, S.upgrades[id] | 0)) : 0; },
    up(id) { const u = UPGRADES.find(x => x.id === id); return u ? u.vals[Learn.upLevel(id)] : 0; },
    upPrice(id) { const u = UPGRADES.find(x => x.id === id), k = Learn.upLevel(id); return u && k < u.price.length ? u.price[k] : null; },
    // Pays the next level of an upgrade from the wallet, with change. Returns {price, paid, change} or false. S.stars is not touched.
    buy(id) {
      const p = Learn.upPrice(id), pl = p === null ? null : plan(p, S.wallet);
      if (!pl) return false;
      const level = Learn.upLevel(id) + 1; takeFrom(S.wallet, pl.used); give(S.wallet, pl.change);
      S.upgrades[id] = level; S.money.spentCents += p;
      S.money.purchases.push({ t: Date.now(), id, level, cents: p, paid: pl.used, change: pl.change }); if (S.money.purchases.length > 500) S.money.purchases.shift();
      save(); return { price: p, paid: pl.used, change: pl.change };
    },
    // ---- dollars (S.wallet, S.money) ----
    // Paid in whole cents: a right answer to a question not asked in the last 40 (S.recent) while the stage has asked
    // need + 2 questions or fewer pays $0.25; a board round (first commit right) $0.50; a writing piece $0.50, $1.00 or $1.50.
    // Retries, guesses, speed, facts read, the Archive Trials and player 2 pay nothing. None of this reads or writes
    // S.log's ok flags, S.skills or S.recent, so it cannot change a rating. Money has its own record, S.money.
    DENOMS, PAY: { quiz: 25, board: 50, write: { 1: 50, 2: 100, 3: 150 }, bonusMax: 75 },
    fmt: cents => (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toFixed(2),
    wallet() { return { ...S.wallet }; },
    walletTotal() { return wTotal(S.wallet); },
    // Call before record() for the same answer: record() adds the question to S.recent.
    firstAsk(q) { return !(q && q.id && S.recent.includes(q.id)); },
    quizPay(q, ok, asked, need) { return ok && Learn.firstAsk(q) && asked <= need + 2 ? Learn.PAY.quiz : 0; },
    // Adds earned cents to the wallet as pieces. source: quiz, board, write or bonus. area: a skill area id or 'writing'.
    earn(source, area, cents) {
      cents = Math.max(0, Math.round(cents)); if (!cents) return { cents: 0, pieces: {} };
      const pieces = give({}, cents); give(S.wallet, cents);
      const m = S.money; m.earnedCents += cents; m.bySource[source] = (m.bySource[source] || 0) + cents; if (area) m.byArea[area] = (m.byArea[area] || 0) + cents;
      save(); return { cents, pieces };
    },
    // Answer time and pay of the answer just recorded, kept on its log entry (old entries have neither).
    annotate(ms, cents) { const e = S.log[S.log.length - 1]; if (!e) return; if (typeof ms === 'number' && isFinite(ms)) e.ms = Math.max(0, Math.round(ms)); e.cents = cents | 0; save(); },
    // What buying would take from the wallet right now, without doing it: {used, paid, change} or null if the wallet is short.
    plan(cents) { return plan(cents, S.wallet); },
    // Swaps pieces up (4 quarters for a $1 bill). Pennies, nickels and dimes are left as they are. Returns {from, to} piece maps if anything changed.
    consolidate() {
      const w = S.wallet, big = {}, from = {}, to = {}; let v = 0;
      for (const k in w) if (+k >= 25) { big[k] = w[k]; v += +k * w[k]; }
      const next = give({}, v);
      for (const k in big) if ((next[k] | 0) < big[k]) from[k] = big[k] - (next[k] | 0);
      for (const k in next) if (next[k] > (big[k] | 0)) to[k] = next[k] - (big[k] | 0);
      if (!Object.keys(from).length) return null;
      for (const k in big) delete w[k]; for (const k in next) w[k] = next[k];
      save(); return { from, to };
    },
    // A parent adds (cents > 0, as the given pieces if a map is passed) or removes (cents < 0, with change) money. Logged apart from earned.
    adjust(cents, note, pieces) {
      cents = Math.round(cents); if (!cents) return false;
      const e = { t: Date.now(), cents, note: String(note || '').slice(0, 120) };
      if (cents > 0) { const p = pieces && Object.keys(pieces).length ? cleanWallet(pieces) : give({}, cents); for (const k in p) S.wallet[k] = (S.wallet[k] || 0) + p[k]; e.pieces = p; }
      else { const pl = plan(-cents, S.wallet); if (!pl) return false; takeFrom(S.wallet, pl.used); give(S.wallet, pl.change); e.pieces = pl.used; e.change = pl.change; }
      S.money.adjust.push(e); if (S.money.adjust.length > 500) S.money.adjust.shift(); save(); return true;
    },
    moneyReport() {
      const m = S.money, adj = m.adjust.reduce((a, x) => a + x.cents, 0);
      return { balanceCents: wTotal(S.wallet), earnedCents: m.earnedCents, spentCents: m.spentCents, adjustedCents: adj, openingCents: m.opening ? m.opening.cents : 0, bySource: { ...m.bySource }, byArea: { ...m.byArea },
        purchases: m.purchases.slice(-10).reverse(), adjust: m.adjust.slice(-10).reverse(), opening: m.opening, wallet: { ...S.wallet } };
    },
    // Answer times of an area from the log (entries written after the dollars started carry ms).
    timing(id) {
      const ms = S.log.filter(e => areaId(e.skill) === id && typeof e.ms === 'number').map(e => e.ms).sort((a, b) => a - b), n = ms.length;
      return { timed: n, medianSec: n ? Math.round(ms[n >> 1] / 100) / 10 : null, under3: n ? Math.round(ms.filter(x => x < 3000).length / n * 100) / 100 : null };
    },
    // Piece pictures for the wallet or any map of pieces (CSS only; see index.html .mny). o: {sm: small, one: one piece per group, empty: text if none}
    moneyHtml(w, o) {
      o = o || {}; const ks = Object.keys(w || {}).map(Number).filter(k => w[k] > 0).sort((a, b) => a - b);
      if (!ks.length) return `<span class="mny${o.sm ? ' sm' : ''}"><span class="mnyempty">${o.empty || 'No money yet'}</span></span>`;
      const piece = k => `<i class="pc ${k >= 100 ? 'bill' : 'coin'} c${k}">${k >= 100 ? '$' + k / 100 : k + '¢'}</i>`;
      return `<span class="mny${o.sm ? ' sm' : ''}">` + ks.map(k => { const n = w[k], shown = o.one ? 1 : n > 4 ? 3 : n;
        return `<span class="grp"><span class="stack${shown < n && !o.one ? ' fan' : ''}">${piece(k).repeat(shown)}</span>${n > 1 ? `<b class="cnt">×${n}</b>` : ''}</span>`; }).join('') +
        (o.total === false ? '' : `<b class="tot">${Learn.fmt(wTotal(w))}</b>`) + '</span>';
    },
    // Names of pieces for plain text: "2 quarters, $1 bill".
    pieceNames(w) {
      const nm = { 1: ['penny', 'pennies'], 5: ['nickel', 'nickels'], 10: ['dime', 'dimes'], 25: ['quarter', 'quarters'], 50: ['50-cent coin', '50-cent coins'] };
      return Object.keys(w).map(Number).filter(k => w[k] > 0).sort((a, b) => a - b).map(k => { const n = w[k], t = nm[k] ? nm[k][n > 1 ? 1 : 0] : `$${k / 100} bill${n > 1 ? 's' : ''}`; return (n > 1 ? n + ' ' : 'a ') + t; }).join(', ');
    },
    hasBadge(id) { return !!S.badges[id]; },
    // Unlocks the badge of every area now rated Strong. Returns the badges unlocked by this call (to announce once).
    checkBadges() {
      const got = BADGES.filter(b => !S.badges[b.id] && areaStats(b.area).rating === 3);
      for (const b of got) S.badges[b.id] = Date.now();
      if (got.length) save();
      return got;
    },
    // Records Grade 4 the first time every grade 3 area is Strong. Returns true only on that call (to announce once).
    checkGrade() {
      if (S.grade4 || gradeStatus().left.length) return false;
      S.grade4 = Date.now(); save(); return true;
    },
    // ---- codename and letters from Dad (S.codename, S.parentNotes, S.letterCount) ----
    // Kept only in this save (and so in the backup copy, the report file and restore), never in the game files.
    codename() { return S.codename || null; },
    setCodename(c) { S.codename = c ? { adj: String(c.adj), animal: String(c.animal), action: String(c.action), t: Date.now() } : null; save(); },
    codeShort() { const c = S.codename; return c ? `${c.adj} ${c.animal}` : ''; },
    codeFull() { const c = S.codename; return c ? `${c.adj} ${c.animal}, ${c.action}` : ''; },
    // when: 'any', 'start' (chapter start), 'return' (coming back to the game), 'hard' (after a hard stage), 'done' (level finished)
    notes() { return S.parentNotes; },
    saveNote(i, text, when) {
      text = String(text || '').trim();
      if (!text) { if (i != null && S.parentNotes[i]) S.parentNotes.splice(i, 1); save(); return; }
      if (i != null && S.parentNotes[i]) Object.assign(S.parentNotes[i], { text, when: when || 'any' });
      else S.parentNotes.push({ text, when: when || 'any', shown: 0, t: Date.now() });
      save();
    },
    deleteNote(i) { S.parentNotes.splice(i, 1); save(); },
    // A parent's letter for this moment comes first (the one shown least often); otherwise the next built-in letter in turn.
    pickLetter(kind, defaults) {
      const own = S.parentNotes.filter(n => n.text.trim() && (!n.when || n.when === 'any' || n.when === kind));
      if (own.length) { const n = own.reduce((a, b) => (b.shown | 0) < (a.shown | 0) ? b : a); n.shown = (n.shown | 0) + 1; save(); return { text: n.text, own: true }; }
      if (!defaults || !defaults.length) return null;
      const k = S.letterCount[kind] | 0; S.letterCount[kind] = k + 1; save();
      return { text: defaults[k % defaults.length], own: false };
    },
    // The per-standard level (1 to 3) the game keeps for a standard; hands-on stages (js/tasks.js) size their numbers by it.
    skillLevel(code) { return (S.skills[code] && S.skills[code].lvl) || 1; },
    // ---- writing challenges (S.writing, S.writeLevel, S.writeDrafts); js/writing.js builds the pieces ----
    // Writing never calls record(), so it never enters S.log and the skill-area ratings, badges and grade badge do not move.
    // A piece passes when every game check was met by the time it was sent (within three Checks). Three passed pieces at the
    // current level, written at that level's own step and at least two of them passed at the first Check, open the next level.
    // The level never goes down by itself; a parent can set it.
    writing() { return S.writing; },
    writeLevel() { return Math.max(1, Math.min(8, S.writeLevel | 0 || 1)); },
    setWriteLevel(n) { S.writeLevel = Math.max(1, Math.min(8, n | 0)); S.writeLevelSince = Date.now(); save(); },
    writeAtLevel() { const lv = Learn.writeLevel(); return S.writing.filter(x => x.t >= S.writeLevelSince && x.level === lv && x.step === lv); },
    // Two pieces in a row at this level that were not passed: the next piece is a shorter one.
    writeEasy() { const r = Learn.writeAtLevel().slice(-2); return r.length === 2 && r.every(x => !x.passed); },
    addWriting(p) {
      const before = Learn.writeLevel(), t = Date.now(), cut = x => String(x == null ? '' : x).slice(0, 1500);
      const piece = { ...p, id: 'w' + t.toString(36) + S.writing.length, t, session: SESSION, level: before, first: cut(p.first), sent: cut(p.sent) };
      S.writing.push(piece); if (S.writing.length > 500) S.writing.shift();
      const here = Learn.writeAtLevel(), up = before < 8 && here.filter(x => x.passed).length >= 3 && here.filter(x => x.passed && x.firstPass).length >= 2;
      if (up) { S.writeLevel = before + 1; S.writeLevelSince = t + 1; }
      if (S.writeDrafts && p.draftKey) delete S.writeDrafts[p.draftKey];
      save(); return { piece, before, after: Learn.writeLevel(), up, passed: here.filter(x => x.passed).length, first: here.filter(x => x.passed && x.firstPass).length };
    },
    deleteWriting(id) { const i = S.writing.findIndex(x => x.id === id); if (i < 0) return; S.writing.splice(i, 1); S.parentNotes = S.parentNotes.filter(n => !(n.piece === id && !(n.shown | 0))); save(); },
    writeDraft(key) { return S.writeDrafts[key] || null; },
    setWriteDraft(key, v) { if (v) S.writeDrafts[key] = v; else delete S.writeDrafts[key]; save(); },
    // Dad's note on a piece is kept with the other parent letters (when: 'writing', piece: <id>). It is shown once, as a letter,
    // at the next start or return moment; Dad's Dispatch lists it with the other letters so it can be recorded.
    writingNote(id) { return S.parentNotes.find(n => n.when === 'writing' && n.piece === id) || null; },
    saveWritingNote(id, text) {
      text = String(text || '').trim(); const n = Learn.writingNote(id);
      if (!text) { if (n) S.parentNotes.splice(S.parentNotes.indexOf(n), 1); save(); return; }
      if (n) { if (n.text !== text) { n.text = text; n.shown = 0; } } else S.parentNotes.push({ text, when: 'writing', piece: id, shown: 0, t: Date.now() });
      save();
    },
    takeWritingNote() {
      const n = S.parentNotes.find(x => x.when === 'writing' && !(x.shown | 0) && x.text.trim()); if (!n) return null;
      const p = S.writing.find(x => x.id === n.piece); n.shown = 1; save();
      return { text: n.text, about: p ? `${p.title}: "${p.sent.replace(/\s+/g, ' ')}"` : '' };
    },
    writingReport() {
      const w = S.writing, by = {}; for (const x of w) { const b = by[x.step] || (by[x.step] = { pieces: 0, passed: 0, firstPass: 0 }); b.pieces++; if (x.passed) b.passed++; if (x.firstPass) b.firstPass++; }
      return { level: Learn.writeLevel(), pieces: w.length, passed: w.filter(x => x.passed).length, firstPass: w.filter(x => x.firstPass).length, minutes: Math.round(w.reduce((a, x) => a + (x.seconds | 0), 0) / 60), byStep: by };
    },
    levelDone(id) { return !!S.levels[id]; },
    completeLevel(id) { S.levels[id] = true; delete S.progress[id]; save(); },
    reset() { S = fresh(); save(); },
    exportText() { return JSON.stringify(S, null, 1); },
  };
  window.Learn = Learn;
})();
