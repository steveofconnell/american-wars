// New script approved by Stephen O'Connell 2026-12-18: keyboard writing challenges (steps 1 to 8); tasks.js is built around D-pad rounds that record into the ratings and engine.js is already too large.
// Writing challenges: stations where he types on the keyboard (copy, fill in, fix, one sentence, report, letter, answers, paragraph).
// Design: .workspace/notes/writing_challenges_proposal.md. Level format: the `write` field in game/LEVEL_FORMAT.md.
// Every check is a fixed rule run on the laptop; nothing is sent anywhere. Writing never calls Learn.record(), so the skill-area
// ratings are untouched; the pieces and the separate "Writing: level N of 8" are kept by Learn.addWriting (learning.js).
// engine.js calls Writing.start(spec, ctx) when he uses a station, Writing.step(K) each frame while mode is 'write', and the
// Writing.* renderers for the menu line, the progress report and the parent screen.
(() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = id => (typeof document !== 'undefined' && document.getElementById) ? document.getElementById(id) : null;
  const val = id => { const e = $(id); return e && e.value != null ? String(e.value) : ''; };
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);

  // The eight steps. Codes are Georgia ELA standards (grade 3 rows, and the K, 1 and 2 reinforce rows of the grammar chart).
  const STEPS = [null,
    { name: 'Copy a dispatch', kind: 'copy', codes: ['K.L.GC.1.4', '2.L.GC.1.13', '3.F.P.4.b'] },
    { name: 'Fill in the dispatch', kind: 'fill', codes: ['3.L.V.1.b', '3.F.P.4.b', '3.L.GC.1.20'] },
    { name: 'Fix a dispatch', kind: 'fix', codes: ['3.P.EICC.4.h', 'K.L.GC.1.4', '2.L.GC.1.12', '2.L.GC.1.13', '2.L.GC.1.17', '3.L.GC.1.18', '3.L.GC.1.34'] },
    { name: 'One sentence', kind: 'line', codes: ['K.L.GC.1.1', '2.L.GC.1.13', '3.L.V.1.b'] },
    { name: "Scout's report", kind: 'report', codes: ['3.T.T.2.d', '2.L.GC.1.12', '3.L.GC.2.b'] },
    { name: 'Dispatch to an important person', kind: 'letter', codes: ['2.L.GC.1.17', '3.P.EICC.4.a', '3.P.ST.2.a', '3.T.T.2.d'] },
    { name: 'Report back as a scout', kind: 'answer', codes: ['3.T.RA.1.c', '3.P.EICC.2.b', '3.L.GC.2.c'] },
    { name: 'Opinion or information paragraph', kind: 'paragraph', codes: ['3.T.T.3.c', '3.T.T.2.d', '3.T.SS.1.c', '3.T.SS.1.d'] },
  ];
  // Length and sentence minimums by step (an item may set minWords and minSent). A step 4 piece is exactly one sentence.
  const DEF = { 4: { minWords: 5, minSent: 1, maxSent: 1 }, 5: { minWords: 14, minSent: 2 }, 6: { minWords: 16, minSent: 3 }, 7: { minWords: 14, minSent: 2 }, 8: { minWords: 35, minSent: 4 } };
  const DATE_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'today', 'yesterday', 'morning', 'noon', 'afternoon', 'evening', 'night', 'dawn', 'sunrise', 'winter', 'spring', 'summer', 'autumn', 'fall'];
  const LINKS = ['because', 'since', 'so', 'for example', 'also', 'therefore'];
  const CLOSERS = /^(your|yours|sincerely|respectfully|thank|thanks|best|love|with|warmly|yours truly|truly)\b/i;

  // ---------- text tools ----------
  const norm = s => String(s == null ? '' : s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim();
  const toks = s => norm(s).split(' ').filter(Boolean);
  const wordsOf = s => norm(s).toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
  const END = /[.!?]["')\]]*$/;
  const sentences = t => { const s = norm(t); return s ? s.split(/(?<=[.!?]["')\]]*)\s+/) : []; };
  const rx = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const has = (t, w) => new RegExp('(^|[^A-Za-z0-9])' + rx(norm(w)) + '(s|es)?($|[^A-Za-z0-9])', 'i').test(norm(t));
  const hasExact = (t, w) => new RegExp('(^|[^A-Za-z0-9])' + rx(norm(w)) + '($|[^A-Za-z0-9])').test(norm(t));
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }   // two letters swapped is one slip
    return d[a.length][b.length]; };
  // Longest common subsequence of two token lists: which tokens of each list are matched.
  function align(a, b) {
    const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
    const ma = new Array(n).fill(false), mb = new Array(m).fill(false); let i = 0, j = 0;
    while (i < n && j < m) { if (a[i] === b[j]) { ma[i] = mb[j] = true; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
    return { ma, mb, same: d[0][0] };
  }
  // The longest run of words that appears in both lists (used to catch copying from the prompt or a source card).
  function longestRun(a, b) {
    let best = 0, prev = new Array(b.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) { const cur = new Array(b.length + 1).fill(0); for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; } prev = cur; }
    return best;
  }
  const capitalOk = t => sentences(t).every(s => { const m = s.match(/[A-Za-z]/); return !m || m[0] === m[0].toUpperCase(); });
  const iOk = t => !/(^|[^A-Za-z0-9'])i(?=$|[^A-Za-z0-9])/.test(norm(t));
  const repeated = t => { const w = wordsOf(t); if (w.length < 4) return false; for (let i = 0; i + 3 < w.length; i++) if (w[i] === w[i + 1] && w[i] === w[i + 2] && w[i] === w[i + 3]) return true;
    const c = {}; for (const x of w) c[x] = (c[x] || 0) + 1; return w.length >= 5 && Math.max(...Object.values(c)) / w.length > .5; };
  const nearMiss = (t, w) => { const ws = wordsOf(t), x = w.toLowerCase(); if (x.length < 4) return false; return ws.some(y => y !== x && Math.abs(y.length - x.length) <= 2 && lev(y, x) <= (x.length >= 5 ? 2 : 1)); };

  // ---------- items: which piece a station gives ----------
  // A station holds content for several steps; he gets the highest step at or below his writing level. null when it has none.
  function stepFor(write, level) { const have = Object.keys(write.steps || {}).map(Number).filter(n => n >= 1 && n <= 8).sort((a, b) => a - b); const ok = have.filter(n => n <= level); return ok.length ? ok[ok.length - 1] : null; }
  const parts = text => { const seg = String(text).split(/\{([^}]*)\}/); return { segs: seg.filter((_, i) => i % 2 === 0), answers: seg.filter((_, i) => i % 2 === 1) }; };
  const plainText = it => it.text != null ? String(it.text).replace(/\{([^}]*)\}/g, '$1') : '';
  const errorsOf = it => { const m = toks(it.messy), f = toks(it.fixed); return f.map((x, i) => (m[i] !== x ? i : -1)).filter(i => i >= 0); };
  // How hard an item is, for choosing a shorter one after a run of misses.
  const weight = (step, it) => step === 1 ? toks(it.text).length : step === 2 ? parts(it.text).answers.length * 10 + toks(plainText(it)).length : step === 3 ? errorsOf(it).length : (it.minWords || (DEF[step] || {}).minWords || 0);
  function pickItem(write, step, key, easy) {
    const items = [].concat(write.steps[step].items || write.steps[step]);
    if (easy) return items.slice().sort((a, b) => weight(step, a) - weight(step, b))[0];
    const n = (window.Learn ? window.Learn.writing() : []).filter(p => p.stationKey === key).length;
    return items[n % items.length];
  }

  // ---------- the checks ----------
  // Each check: id, label (the checklist line), ok, fix (what to do when it is not met), near (copy: at least 90 percent right).
  function evaluate(K, v) {
    const it = K.item, step = K.step, out = [], add = (id, label, ok, fix, near) => out.push({ id, label, ok: !!ok, fix, near: near === undefined ? !!ok : !!near });
    const cfg = K.cfg, text = v.text;
    if (step === 1) {
      const a = toks(it.text), b = toks(v.text), al = align(b, a), ratio = a.length ? al.same / Math.max(a.length, b.length) : 1, exact = norm(v.text) === norm(it.text);
      K.marks = b.map((w, i) => ({ w, bad: !al.ma[i] })); K.ratio = ratio;
      add('match', 'Matches the dispatch word for word', exact, 'Fix the underlined words.', ratio >= .9);
      if (END.test(norm(it.text))) add('end', 'Ends with . ! or ?', END.test(norm(v.text)), 'Add the mark at the end.');
    } else if (step === 2) {
      const P = parts(it.text);
      P.answers.forEach((a, i) => add('b' + i, `Blank ${i + 1} is right`, norm(v.gaps[i]).toLowerCase() === norm(a).toLowerCase() && !!norm(v.gaps[i]), `Look at the words for blank ${i + 1} again.`));
    } else if (step === 3) {
      const m = toks(it.messy), f = toks(it.fixed), bad = errorsOf(it), al = align(toks(v.text), f);
      const fixedN = bad.filter(j => al.mb[j]).length, calm = f.every((x, j) => bad.includes(j) || al.mb[j]) && toks(v.text).length === f.length;
      K.left = bad.filter(j => !al.mb[j]).map(j => f.slice(0, j).filter(x => END.test(x)).length + 1);
      add('fixed', `${fixedN} of ${bad.length} mistakes fixed`, fixedN === bad.length, 'Some mistakes are still in your sentences.');
      add('calm', 'Words that were right are still right', calm, 'Type the words that were right just as they were.');
      return out;
    } else {
      const body = step === 6 ? v.body : text, src = [it.prompt, it.dispatch, ...(it.cards || []).map(c => c.text)].join(' ');
      if (step === 6) {
        const g = norm(v.greet), c = norm(v.close), to = it.to || '', after = c.indexOf(',') >= 0 ? norm(c.slice(c.indexOf(',') + 1)) : '', cn = window.Learn ? (window.Learn.codeShort() || '') : '';
        add('greet', 'Greeting: Dear, a name and a comma', /^Dear\s+\S.*,$/.test(g) && (!to || hasExact(g, to)), `Start with Dear ${to || 'and the name'} and a comma.`);
        add('close', 'Closing, a comma and your codename or Scout', CLOSERS.test(c) && c.indexOf(',') > 0 && !!after && (/scout/i.test(after) || (cn && after.toLowerCase().startsWith(cn.toLowerCase()))), 'End with a closing word, a comma and your codename or Scout.');
      }
      add('cap', 'Every sentence starts with a capital', capitalOk(body) && !!norm(body), 'Start each sentence with a capital letter.');
      add('I', 'The word I is a capital', iOk(body), 'Write I as a capital letter.');
      add('end', 'Ends with . ! or ?', END.test(norm(body)), 'Add a period at the end.');
      add('len', `At least ${cfg.minWords} words`, wordsOf(body).length >= cfg.minWords, `Write at least ${cfg.minWords} words.`);
      const sc = sentences(body).filter(s => END.test(s)).length;
      if (cfg.maxSent === 1) add('sent', 'One sentence', sc === 1 && sentences(body).length === 1, 'Write one sentence with a period at the end.');
      else add('sent', `At least ${cfg.minSent} sentences`, sc >= cfg.minSent, `Write at least ${cfg.minSent} sentences.`);
      if (step === 5) {
        const any = (list, re) => (list || []).some(w => has(body, w)) || (re && re.test(norm(body)));
        add('who', 'Who?', any(it.who), 'Say who was there.'); add('what', 'What?', any(it.what), 'Say what they were doing.');
        add('where', 'Where?', any(it.where), 'Say where it was.');
        add('when', 'When?', any(it.when || DATE_WORDS, /\b(1[0-9]{3}|20[0-9]{2})\b/), 'Say when it was.');
      }
      if (step === 7) (it.questions || []).forEach((q, i) => add('q' + i, `Answers question ${i + 1}`, (q.anyOf || []).some(w => has(body, w)), `Answer question ${i + 1}.`));
      if (step === 8) add('link', 'Uses a linking word (because, since, so, for example, also)', LINKS.some(w => has(body, w)), 'Use a linking word such as because or for example.');
      for (const w of it.words || []) {
        const miss = !has(body, w); add('w_' + w, `Uses the word ${w}`, !miss, miss && nearMiss(body, w) ? `Check the spelling of ${w}.` : `Use the word ${w}.`);
      }
      if (it.anyOf && step !== 7) add('any', 'Uses a word from the cards', it.anyOf.some(w => has(body, w)), `Use a word from the cards, such as ${it.anyOf[0]}.`);
      const bad = (it.names || []).filter(n => has(body, n) && !hasExact(body, n)); add('names', 'Names start with a capital', !bad.length, bad.length ? `Write ${bad[0]} with capital letters.` : '');
      add('own', 'In your own words', longestRun(wordsOf(body), wordsOf(src)) < 8, 'Say it in your own words. Do not copy a whole line.');
      add('rep', 'Not one word over and over', !repeated(body), 'Use different words.');
    }
    return out;
  }
  const allOk = cs => cs.every(c => c.ok), allNear = cs => cs.every(c => c.ok || c.near);

  // ---------- reading what he typed ----------
  // A blank typed right (any capitals) is written as the original has it; a wrong one is kept as he typed it.
  const fillWith = (it, gaps) => { const P = parts(it.text); return P.segs.map((s, i) => s + (i < P.answers.length ? (norm(gaps[i]).toLowerCase() === norm(P.answers[i]).toLowerCase() && norm(gaps[i]) ? norm(P.answers[i]) : norm(gaps[i]) || '____') : '')).join(''); };
  function read(K) {
    if (K.step === 2) { const gaps = K.blanks.map((_, i) => val('wg' + i)); return { gaps, text: fillWith(K.item, gaps) }; }
    if (K.step === 6) { const greet = val('wgreet'), body = val('wtext'), close = val('wclose'); return { greet, body, close, text: [greet, body, close].map(x => x.trim()).filter(Boolean).join('\n') }; }
    const t = val('wtext'), v = { text: t, body: t };
    if (K.step === 8) { const c = $('wself'); v.self = !!(c && c.checked); }
    return v;
  }
  const draftOf = (K, v) => K.step === 2 ? { gaps: v.gaps } : K.step === 6 ? { greet: v.greet, body: v.body, close: v.close } : { text: v.text };
  function setValues(K, d) {
    const put = (id, x) => { const e = $(id); if (e) e.value = x == null ? '' : x; };
    if (!d) return;
    if (K.step === 2) (d.gaps || []).forEach((g, i) => put('wg' + i, g)); else if (K.step === 6) { put('wgreet', d.greet); put('wtext', d.body); put('wclose', d.close); } else put('wtext', d.text);
  }

  // ---------- the screen ----------
  const L = () => window.Learn;
  function checkHtml(cs) { return cs.map(c => `<div class="wck ${c.ok ? 'ok' : ''}"><span class="wmk">${c.ok ? '✓' : '○'}</span> ${esc(c.label)}</div>`).join(''); }
  function sourceHtml(K) {
    const it = K.item, r = it.real;
    if (r) return `<div class="wsrc">${esc(r.by)}${r.place ? ', ' + esc(r.place) : ''}. Source: ${esc(r.title || r.src)}</div>`;   // real words only: the quote, its author and its source
    return it.from && it.from.name ? `<div class="wsrc">From ${esc(it.from.name)}</div>` : '';
  }
  function cardHtml(K) {
    const it = K.item; let h = '';
    if (K.step === 1) h = `<div class="wcard">${esc(it.text)}</div>` + sourceHtml(K);
    else if (K.step === 2) { const P = parts(it.text); h = '<div class="wcard">' + P.segs.map((s, i) => esc(s) + (i < P.answers.length ? `<input id="wg${i}" class="wgap" size="${Math.max(6, P.answers[i].length + 3)}" maxlength="30" autocomplete="off" spellcheck="false">` : '')).join('') + '</div>' +
      '<div class="wbank">' + P.answers.map((a, i) => `Blank ${i + 1}: ` + (it.bank[i] || []).map(esc).join(' · ')).join('<br>') + '</div>' + sourceHtml(K); }
    else if (K.step === 3) h = `<div class="wcard messy">${esc(it.messy)}</div><div class="wsrc">${esc(it.from ? it.from.name : '')} wrote this. Type it again with every mistake fixed.</div>`;
    else {
      if (K.step === 7 && it.dispatch) h += `<div class="wcard">${esc(it.dispatch)}</div>` + (it.questions || []).map((q, i) => `<div class="wq">${i + 1}. ${esc(q.q)}</div>`).join('');
      else h += `<div class="wcard">${esc(it.prompt)}</div>`;
      if (K.step === 5 && it.dateline) h += `<div class="wsrc">${esc(it.dateline)}</div>`;
      if (it.cards && it.cards.length) h += '<div class="wcards">' + it.cards.map(c => `<div class="wsc">${esc(c.text)}</div>`).join('') + '</div>';
      if (K.step === 6) h += '<div class="wsrc">Model: Dear ___,   (three sentences)   Your scout, ___</div>';
      h += sourceHtml(K);
    }
    return h;
  }
  const attrs = 'autocomplete="off" autocapitalize="off" spellcheck="' + 'SPELL' + '"';
  function fieldsHtml(K) {
    const sp = L() && L().setting('writeSpell', false) ? 'true' : 'false', at = attrs.replace('SPELL', sp);
    if (K.step === 2) return '<div class="wnote">Type the missing words in the boxes. Tab goes to the next box.</div>';
    if (K.step === 1 || K.step === 3) return `<textarea id="wtext" rows="4" maxlength="400" ${at}></textarea><div id="wmarks" class="wmarks"></div>`;
    if (K.step === 6) return `<input id="wgreet" class="wline" maxlength="80" ${at}><textarea id="wtext" rows="2" maxlength="600" ${at}></textarea><input id="wclose" class="wline" maxlength="80" ${at}><div id="wmarks" class="wmarks"></div>`;
    return `<textarea id="wtext" rows="${K.step === 8 ? 5 : 4}" maxlength="900" ${at}></textarea>` + (K.step === 8 ? '<label class="wself"><input type="checkbox" id="wself"> My last sentence closes the paragraph.</label>' : '') + '<div id="wmarks" class="wmarks"></div>';
  }
  const HINT = 'Type on the keyboard.   Enter checks.   ○ or Esc leaves, and your words are kept.';
  function render(K) {
    const el = K.ctx.el, s = STEPS[K.step];
    el.className = 'panel write'; el.style.display = 'flex';
    el.innerHTML = `<div class="top">${esc(K.title)}   ·   Writing: level ${L().writeLevel()} of 8   ·   Step ${K.step}: ${esc(s.name)}</div>` + cardHtml(K) +
      `<div class="wbody"><div class="wleft">${fieldsHtml(K)}</div><div class="wright"><div id="wlist"></div></div></div><div class="hint" id="whint">${esc(HINT)}</div>`;
    const first = K.step === 2 ? 'wg0' : K.step === 6 ? 'wgreet' : 'wtext', ids = K.step === 2 ? K.blanks.map((_, i) => 'wg' + i) : K.step === 6 ? ['wgreet', 'wtext', 'wclose'] : ['wtext', 'wself'];
    for (const id of ids) { const e = $(id); if (!e) continue;
      if (id === 'wself') e.checked = false; else e.value = '';
      e.oninput = () => typed(K); e.onkeydown = ev => onKey(K, ev);
      e.onblur = () => { if ((K.phase === 'edit' || K.phase === 'help') && typeof setTimeout === 'function') setTimeout(() => { const a = document.activeElement; if (K.ctx.active() === K && (!a || a === document.body)) { const f = $(first); if (f && f.focus) f.focus(); } }, 0); }; }
    setValues(K, K.draft); K.draft = null; update(K);
    const f = $(first); if (f && f.focus) { if (typeof setTimeout === 'function') setTimeout(() => f.focus(), 0); else f.focus(); }
  }
  function update(K) {
    if (K.phase === 'result') return;
    const v = read(K), cs = evaluate(K, v); K.live = cs;
    const l = $('wlist'); if (l) l.innerHTML = checkHtml(cs);
  }
  function note(K, msg) { const m = $('wmarks'); if (m) m.innerHTML = msg || ''; }
  function typed(K) {
    if (K.phase !== 'edit' && K.phase !== 'help') return;
    update(K); const v = read(K), now = Date.now(); K.draftAt = K.draftAt || 0;
    if (now - K.draftAt > 8000) { K.draftAt = now; L().setWriteDraft(K.draftKey, draftOf(K, v)); }
  }
  function onKey(K, ev) {
    const k = ev.key;
    if (k === 'Enter' && !ev.shiftKey) { if (ev.preventDefault) ev.preventDefault(); return check(K); }
    if (k === 'Escape') { if (ev.preventDefault) ev.preventDefault(); return leave(K); }
    if (k === 'Backspace') K.backs++; else if (k && k.length === 1) K.keys++;
  }
  function leave(K) {
    if (K.phase === 'result') return;
    L().setWriteDraft(K.draftKey, draftOf(K, read(K))); close(K, { left: true });
  }
  function close(K, r) { K.phase = 'done'; K.ctx.el.innerHTML = ''; K.ctx.el.className = 'panel'; Writing.active = null; if (K.ctx.end) K.ctx.end(r); }

  // ---------- Check and send ----------
  function check(K) {
    if (K.phase === 'result' || K.phase === 'done') return;
    const v = read(K), cs = evaluate(K, v), strip = list => list.map(c => ({ id: c.id, label: c.label, ok: c.ok }));
    if (K.phase === 'help') return send(K, v, cs, allOk(cs));   // the third Check has passed: Enter sends it, passed or not
    K.tries++;
    if (K.tries === 1) K.firstCheck = { text: v.text, checks: strip(cs), all: allNear(cs) };
    if (allOk(cs)) return send(K, v, cs, true);
    const miss = cs.filter(c => !c.ok);
    update(K);
    if (K.step === 1) note(K, 'Your words: ' + K.marks.map(m => m.bad ? `<u>${esc(m.w)}</u>` : esc(m.w)).join(' '));
    else if (K.step === 3 && K.tries >= 2 && K.left && K.left.length) note(K, 'Look at ' + [...new Set(K.left)].map(n => 'sentence ' + n).join(' and ') + ' again.');
    else note(K, '');
    if (K.tries >= 3) { K.phase = 'help'; note(K, (K.step === 1 ? 'Your words: ' + K.marks.map(m => m.bad ? `<u>${esc(m.w)}</u>` : esc(m.w)).join(' ') + '<br>' : '') + 'Still to fix:<br>' + miss.map(c => '· ' + esc(c.fix || c.label)).join('<br>') + '<br><b>Enter sends it as it is.</b>'); setHint(K, 'Enter: send it   ○ or Esc: leave'); }
    else setHint(K, `Check ${K.tries} of 3. ${miss[0].fix || ''}`);
  }
  function setHint(K, t) { const h = $('whint'); if (h) h.textContent = t; }
  function send(K, v, cs, passed) {
    const helped = !passed, first = !!K.firstCheck && K.firstCheck.all && passed, n = !passed ? 1 : first ? 3 : K.tries <= 2 ? 2 : 1, step = K.step;
    const piece = { war: K.war, station: K.who, stationKey: K.key, itemId: K.item.id, draftKey: K.draftKey, step, title: K.title, prompt: K.item.prompt || K.item.dispatch || (K.item.messy ? 'Fix: ' + K.item.messy : K.item.text) || '',
      source: K.item.real ? { name: K.item.real.by, real: true, fact: K.item.real.fact, url: K.item.real.src } : { name: (K.item.from || {}).name || K.who, real: !!K.item.toReal },
      original: K.step === 1 ? K.item.text : K.step === 2 ? plainText(K.item) : K.step === 3 ? K.item.fixed : undefined,
      first: K.firstCheck ? K.firstCheck.text : v.text, firstChecks: K.firstCheck ? K.firstCheck.checks : [], sent: v.text, checks: cs.map(c => ({ id: c.id, label: c.label, ok: c.ok })),
      tries: Math.max(1, K.tries), passed, firstPass: first, helped, selfCheck: step === 8 ? !!v.self : undefined, seconds: Math.round((Date.now() - K.t0) / 1000), keys: K.keys, backs: K.backs,
      codes: STEPS[step].codes, stars: n, easy: !!K.easy };
    K.result = K.preview ? { piece, before: L().writeLevel(), after: L().writeLevel(), up: false, passed: 0, first: 0 } : L().addWriting(piece);
    if (!K.preview) { L().awardStars(n); K.paid = L().earn('write', 'writing', L().PAY.write[n]); K.swap = L().consolidate(); }   // result stars stay a tally; the dollars are the pay
    K.phase = 'result'; K.n = n; K.passed = passed; renderResult(K);
  }
  function renderResult(K) {
    const r = K.result, el = K.ctx.el, step = K.step, it = K.item, lv = L();
    let body = '';
    if (step === 1 || step === 2) body = `<div class="wcard">${esc(step === 1 ? it.text : plainText(it))}</div>` + sourceHtml(K);
    else if (step === 3) body = `<div class="wcard">${esc(it.fixed)}</div>`;
    else body = `<div class="wcard">${esc(norm(r.piece.sent))}</div>`;
    const sealed = step === 6 ? 'Sealed and sent.' : K.passed ? 'Sent.' : 'Sent, with help.';
    el.className = 'panel write'; el.style.display = 'flex';
    el.innerHTML = `<div class="top">${esc(K.title)}   ·   Step ${step}: ${esc(STEPS[step].name)}</div>` + body +
      `<div class="wresult"><div class="wbig">${esc(sealed)}   ${stars(K.n)}</div>` +
      `<div class="wlevel">Writing: level ${r.after} of 8${r.up ? `   Level up! Step ${r.after}: ${esc(STEPS[r.after].name)}` : ''}</div>` +
      (r.after < 8 && !r.up ? `<div class="wnote">Passed at this level: ${r.passed} of 3 (${r.first} at the first Check, 2 needed)</div>` : '') +
      (K.preview || !K.paid ? '' : `<div class="wnote money">This piece: <b class="gaintxt">+${lv.fmt(K.paid.cents)}</b> ${lv.moneyHtml(K.paid.pieces, { total: false })}</div>` + (K.swap ? `<div class="wnote">Swapped up: ${lv.pieceNames(K.swap.from)} for ${lv.pieceNames(K.swap.to)}.</div>` : '') + `<div class="wnote money">Your wallet: ${lv.moneyHtml(lv.wallet(), { empty: '$0.00' })}</div>`) + '</div><div class="hint">✕ continue</div>';
  }

  // ---------- per frame: the controller ----------
  function step(K) {
    const c = K.ctx, hit = c.hit;
    if (K.phase === 'result') { if (hit('a') || hit('start')) close(K, { sent: true, passed: K.passed, helped: !K.passed, result: K.result }); return; }
    if (K.phase === 'done') return;
    if (hit('b') || hit('start')) return leave(K);   // ○ or Options leaves, with the draft kept
    if (hit('a') || hit('up') || hit('down') || hit('left') || hit('right') || hit('x')) {   // every other button: say so, and give the box back its focus
      setHint(K, 'Type on the keyboard. ○ leaves.'); K.flash = 120;
      const f = $(K.step === 2 ? 'wg0' : K.step === 6 ? 'wgreet' : 'wtext'); if (f && f.focus) f.focus();
    } else if (K.flash > 0 && --K.flash === 0) setHint(K, K.phase === 'help' ? 'Enter: send it   ○ or Esc: leave' : HINT);
  }

  // ---------- starting a station ----------
  // spec: { write, who, war, id }; ctx: { el, hit, end(result), active() } ; opts: { step, preview }
  function start(spec, ctx, opts) {
    const o = opts || {}, W = spec.write, level = L().writeLevel(), st = o.step || stepFor(W, level);
    if (!st || !W.steps[st]) return null;
    const key = `${spec.war}:${spec.who}:${st}`, easy = !o.step && L().writeEasy(), item = pickItem(W, st, key, easy), d = DEF[st] || {};
    const cfg = { minWords: item.minWords || d.minWords || 0, minSent: item.minSent || d.minSent || 1, maxSent: item.maxSent || d.maxSent || 0 };
    if (st === 7 && !item.minSent) cfg.minSent = (item.questions || []).length || 2;
    if (easy && st >= 4) { cfg.minWords = Math.max(3, Math.ceil(cfg.minWords * .7)); if (!cfg.maxSent) cfg.minSent = Math.max(1, cfg.minSent - 1); }
    const K = { spec, ctx, step: st, item, key, draftKey: key + ':' + item.id, who: spec.who, war: spec.war, title: W.title || item.title || spec.who, cfg, easy, phase: 'edit', tries: 0, keys: 0, backs: 0, t0: Date.now(),
      blanks: st === 2 ? parts(item.text).answers : [], preview: !!o.preview, draft: L().writeDraft(key + ':' + item.id), marks: [] };
    K.title = item.title || W.title || spec.who;
    Writing.active = K; ctx.active = ctx.active || (() => Writing.active); render(K); return K;
  }

  // ---------- engine renderers: the menu line, the progress report, the parent screen ----------
  const menuLine = () => `<div class="wline">Writing: level ${L().writeLevel()} of 8   ·   ${esc(STEPS[L().writeLevel()].name)}</div>`;
  const when = t => new Date(t).toLocaleString();
  function reportHtml() {
    const R = L().writingReport(), w = L().writing();
    let h = `<h2>Writing</h2><div class="card">Writing: level ${R.level} of 8 (${esc(STEPS[R.level].name)}). ${R.pieces} pieces, ${R.passed} passed, ${R.firstPass} passed at the first Check, ${R.minutes} minutes at the writing desk. Writing is kept apart from the skill ratings.</div>`;
    if (w.length) h += '<table><tr><th>When</th><th>Step</th><th>Piece</th><th>Checks</th><th>Result</th></tr>' + w.slice(-20).reverse().map(p => `<tr><td>${esc(when(p.t))}</td><td>${p.step}</td><td>${esc(p.title)}</td><td>${p.tries}</td><td>${p.passed ? (p.firstPass ? 'passed at the first Check' : 'passed') : 'sent with help'}</td></tr>`).join('') + '</table>';
    return h;
  }
  const pieces = () => L().writing().slice().reverse();
  const listRows = () => [{ act: 'level' }, { act: 'spell' }, ...pieces().map(p => ({ act: 'piece', p })), { act: 'back' }];
  function listHtml(sel) {
    const rows = listRows();
    return '<h1>His writing</h1><div class="sub">↑ ↓ choose · ✕ open · ← → change the level · ○ back. What he types stays in this browser\'s save and in the report file.</div>' +
      rows.map((r, i) => { const c = `item${i === sel ? ' sel' : ''}`; return r.act === 'level' ? `<div class="${c}">Writing level: <b>${L().writeLevel()} of 8</b>   (${esc(STEPS[L().writeLevel()].name)})   ← → to change</div>`
        : r.act === 'spell' ? `<div class="${c}">Spell checker while he types: <b>${L().setting('writeSpell', false) ? 'on' : 'off'}</b>   (✕ to change)</div>`
        : r.act === 'back' ? `<div class="${c}">Back to the parent screen</div>`
        : `<div class="${c}"><span class="when">${esc(when(r.p.t))}</span> Step ${r.p.step}: ${esc(r.p.title)}   ${r.p.passed ? '✓' : '(with help)'}${L().writingNote(r.p.id) ? '   ✎ note' : ''}</div>`; }).join('') +
      (L().writing().length ? '' : '<div class="card">He has not written anything yet.</div>');
  }
  function pieceHtml(p) {
    const ck = list => (list || []).map(c => `${c.ok ? '✓' : '○'} ${esc(c.label)}`).join('<br>');
    return `<h1>${esc(p.title)}</h1><div class="sub">${esc(when(p.t))} · Step ${p.step}: ${esc(STEPS[p.step].name)} · Writing level ${p.level} · ${p.tries} Check${p.tries === 1 ? '' : 's'} · ${Math.floor(p.seconds / 60)}:${String(p.seconds % 60).padStart(2, '0')} · ${p.keys} keys, ${p.backs} backspaces</div>` +
      `<div class="card"><b>The prompt</b><br>${esc(p.prompt)}${p.source && p.source.name ? `<br><i>${esc(p.source.name)}${p.source.url ? ', ' + esc(p.source.url) : ''}</i>` : ''}</div>` +
      (p.original ? `<div class="card"><b>The original</b><br>${esc(p.original)}</div>` : '') +
      `<div class="card"><b>At the first Check</b><br>${esc(p.first).replace(/\n/g, '<br>')}<br><br>${ck(p.firstChecks)}</div><div class="card"><b>What he sent</b>${p.helped ? ' (sent with help)' : ''}<br>${esc(p.sent).replace(/\n/g, '<br>')}</div>`;
  }
  const Writing = { STEPS, DEF, start, step, stepFor, evaluate, read, check, norm, parts, errorsOf, menuLine, reportHtml, listRows, listHtml, pieceHtml, active: null };
  window.Writing = Writing;

  // Styles live here so that index.html needs only the script tag.
  if (typeof document !== 'undefined' && document.head && document.createElement) {
    const st = document.createElement('style');
    st.textContent = '#quiz.write { overflow-y: auto; padding: 2vh 2.5vw 8vh; }' +
      '#quiz.write .wcard { background: #f6efd9; color: #2a2418; font-family: Georgia, "Times New Roman", serif; font-size: 4vh; line-height: 1.3; border: .4vh solid #b8893a; border-radius: 1.2vh; padding: 1.4vh 1.6vw; margin-bottom: 1vh; }' +
      '#quiz.write .wcard.messy { color: #5a2a20; } #quiz.write .wsrc { font-size: 2.6vh; color: #c8d4ec; margin-bottom: 1vh; } #quiz.write .wq { font-size: 3.6vh; margin-bottom: .6vh; color: #ffe9a8; }' +
      '#quiz.write .wcards { display: flex; gap: 1.5vw; margin-bottom: 1vh; } #quiz.write .wsc { flex: 1; background: #232c48; border-radius: 1vh; padding: 1vh 1vw; font-size: 2.6vh; color: #dde6ff; }' +
      '#quiz.write .wbank { font-size: 3.2vh; color: #ffe9a8; margin-bottom: 1vh; } #quiz.write .wnote { font-size: 3vh; color: #c8d4ec; margin-bottom: 1vh; }' +
      '#quiz.write .wbody { display: flex; gap: 2vw; flex: 1; min-height: 0; } #quiz.write .wleft { flex: 1.9; min-width: 0; } #quiz.write .wright { flex: 1; min-width: 0; }' +
      '#quiz.write textarea, #quiz.write input.wline { width: 100%; box-sizing: border-box; font-size: 4.4vh; line-height: 1.25; font-family: Georgia, "Times New Roman", serif; background: #fffaf0; color: #2a2418; border: .4vh solid #b8893a; border-radius: 1.2vh; padding: 1vh 1vw; margin-bottom: 1vh; resize: none; }' +
      '#quiz.write input.wgap { font-size: 4.4vh; font-family: Georgia, serif; width: auto; background: #fffaf0; color: #2a2418; border: 0; border-bottom: .5vh solid #b8893a; margin: 0 .4vw; text-align: center; }' +
      '#quiz.write .wself { display: block; font-size: 3.4vh; margin: .6vh 0; } #quiz.write .wself input { width: 3vh; height: 3vh; }' +
      '#quiz.write .wmarks { font-size: 3.4vh; color: #ffe9a8; line-height: 1.4; } #quiz.write .wmarks u { text-decoration-color: #ff9a8a; text-decoration-thickness: .5vh; }' +
      '#quiz.write .wck { display: flex; font-size: 2.5vh; line-height: 1.15; margin-bottom: .4vh; color: #c8d4ec; } #quiz.write .wck.ok { color: #7fe89a; } #quiz.write .wmk { flex: none; width: 1.4em; }' +
      '#quiz.write .wresult { margin-top: 2vh; text-align: center; } #quiz.write .wbig { font-size: 6vh; color: #ffe9a8; margin-bottom: 1vh; } #quiz.write .wlevel { font-size: 4.4vh; color: #7fe89a; margin-bottom: 1vh; }' +
      '#quiz.write .hint { font-size: 2.8vh; } #menu .wline { text-align: center; font-size: 2.6vh; color: #ffe9a8; margin-bottom: 1vh; }';
    document.head.appendChild(st);
  }
})();
