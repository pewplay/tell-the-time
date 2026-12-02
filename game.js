// ================================================================
//  TELL THE TIME — PewPlay
//  @bg #2e4a5a
//  @accent #f2a83a
//  @files art.js
//  Imparare a leggere l'orologio: un vero orologio da parete con
//  cassa in legno e vetro. Due giochi: leggere l'ora (scegli la
//  risposta giusta, in cifre o a parole) e regolare le lancette
//  trascinandole. Difficoltà dalle ore intere ai singoli minuti.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp, rand } = PP;
  const A = PP.art;
  const GAME_ID = 'tell-the-time';
  const LEVELS = [{ label: "O'clock", step: 60 }, { label: 'Half past', step: 30 }, { label: 'Quarters', step: 15 }, { label: '5 minutes', step: 5 }, { label: 'Any minute', step: 1 }];
  const QN = 10;
  const WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

  let mode = 0, level = 2, frozen = false;
  let G = null, geo = {};

  const fmt = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
  function words(h, m) {
    const H = WORDS[h % 12 || 12], N = WORDS[(h % 12) + 1] || 'one';
    if (m === 0) return `${H} o'clock`;
    if (m === 15) return `quarter past ${H}`;
    if (m === 30) return `half past ${H}`;
    if (m === 45) return `quarter to ${N}`;
    const nums = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine'];
    if (m < 30) return `${nums[m]}${m % 5 ? ' minutes' : ''} past ${H}`;
    return `${nums[60 - m]}${(60 - m) % 5 ? ' minutes' : ''} to ${N}`;
  }
  function randTime() { const st = LEVELS[level].step; return { h: 1 + Math.floor(Math.random() * 12), m: Math.floor(Math.random() * (60 / st)) * st }; }
  function newQ() {
    const t = randTime(); G.q = t; G.answered = false; G.picked = -1; G.feedT = 0;
    if (mode === 0) {
      const opts = [t], st = Math.max(5, LEVELS[level].step);
      const near = [{ h: t.h, m: (t.m + st) % 60 }, { h: (t.h % 12) + 1, m: t.m }, { h: t.h, m: (t.m + 30) % 60 }, { h: ((t.h + 10) % 12) + 1, m: t.m }, { h: (t.m / 5) || 12, m: (t.h % 12) * 5 }, randTime()];
      for (const o of PP.shuffle(near)) if (opts.length < 4 && !opts.some(x => x.h === o.h && x.m === o.m) && o.h >= 1 && o.h <= 12) opts.push(o);
      while (opts.length < 4) { const o = randTime(); if (!opts.some(x => x.h === o.h && x.m === o.m)) opts.push(o); }
      G.opts = PP.shuffle(opts); G.asWords = level <= 2 ? Math.random() < 0.5 : Math.random() < 0.3;
    } else { G.hand = { h: (t.h + 5) % 12 || 12, m: (t.m + 25) % 60 }; G.setH = G.hand.h * 30 + G.hand.m * 0.5; G.setM = G.hand.m * 6; }
  }
  function newGame() { G = { qi: 0, right: 0, streak: 0, stars: [], over: false }; newQ(); }
  function prep() { newGame(); }
  function start() { prep(); store.set('played', store.get('played', 0) + 1); }

  function judge(ok) {
    G.answered = true; G.ok = ok; G.feedT = 0;
    if (ok) { G.right++; G.streak++; sfx.tone(660, 0.08, 'triangle', 0.1); sfx.tone(990, 0.12, 'triangle', 0.08); PP.burst(geo.cx, geo.cy, ['#f2a83a', '#fff3c0'], 14, 180, 3, 0.6, 200); }
    else { G.streak = 0; sfx.tone(180, 0.25, 'sawtooth', 0.06); }
  }
  function next() { G.qi++; if (G.qi >= QN) return finish(); newQ(); }
  function finish() {
    G.over = true;
    const k = `best${mode}${level}`, best = store.get(k, 0), rec = G.right > best; if (rec) store.set(k, G.right);
    store.set('done', store.get('done', 0) + G.right);
    G.right >= 8 ? sfx.win() : sfx.lose(); PP.game.overDelay = 200;
    const stars = G.right >= 10 ? 3 : G.right >= 8 ? 2 : G.right >= 5 ? 1 : 0;
    PP.result({ title: stars === 3 ? 'Perfect time!' : stars >= 2 ? 'Well done!' : 'Keep practising', score: `${G.right}/${QN}`, label: LEVELS[level].label, record: rec && best > 0, stats: [{ label: 'Stars', value: '★'.repeat(stars) + '☆'.repeat(3 - stars) }, { label: 'Game', value: mode ? 'Set the clock' : 'Read the clock' }] });
  }
  function update(dt) {
    if (!G || frozen || G.over) return;
    if (G.answered) { G.feedT += dt; if (G.feedT > (G.ok ? 1.1 : 2.2)) next(); }
    if (mode === 1 && G.answered && !G.ok) { const tH = G.q.h * 30 + G.q.m * 0.5, tM = G.q.m * 6; G.setH = lerpAng(G.setH, tH, dt * 3); G.setM = lerpAng(G.setM, tM, dt * 3); }
  }
  function lerpAng(a, b, k) { let d = ((b - a) % 360 + 540) % 360 - 180; return a + d * Math.min(1, k); }

  // ── DISEGNO ─────────────────────────────────────
  function layout() {
    const W = PP.W, H = PP.H, land = W > H * 1.1;
    const R = land ? Math.min(H * 0.38, W * 0.24) : Math.min(W * 0.4, H * 0.27);
    geo = { W, H, land, R, cx: land ? W * 0.32 : W / 2, cy: land ? H * 0.53 : 70 + R * 1.15 };
    geo.panel = land ? { x: W * 0.6, y: H * 0.22, w: W * 0.36, h: H * 0.68 } : { x: 16, y: geo.cy + R * 1.25, w: W - 32, h: H - (geo.cy + R * 1.25) - 12 };
  }
  function wall(ctx, W, H) {
    A.drawSprite(ctx, 'ttwall', 0, 0, W, H, (c, w, h) => {
      c.fillStyle = '#c8d8d0'; c.fillRect(0, 0, w, h);
      // carta da parati a righe con piccoli fiori
      for (let x = 0; x < w; x += 46) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x, 0, 23, h); }
      const r = A.rng(5); for (let y = 20; y < h; y += 46) for (let x = 11; x < w; x += 46) { c.fillStyle = 'rgba(120,150,140,.35)'; for (let k = 0; k < 5; k++) { const a = k * 1.26; c.beginPath(); c.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3 + (Math.floor(x / 46) % 2) * 23, 2.2, 0, 7); c.fill(); } }
      c.fillStyle = A.pat(c, 'paper', { color: '#c8d8d0', scale: 0.8 }); c.globalAlpha = 0.35; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
      const g = c.createRadialGradient(w * 0.4, h * 0.4, 0, w / 2, h / 2, Math.max(w, h) * 0.75); g.addColorStop(0, 'rgba(255,240,210,.25)'); g.addColorStop(1, 'rgba(30,40,40,.45)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
  }
  function clockFace(c, R) {
    // cassa in legno, quadrante color crema, indici e numeri
    c.save();
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = R * 0.12; c.shadowOffsetY = R * 0.05;
    c.fillStyle = '#6a3a1a'; c.beginPath(); c.arc(0, 0, R * 1.12, 0, 7); c.fill(); c.shadowColor = 'transparent';
    c.fillStyle = A.pat(c, 'wood', { color: '#8a4a22', scale: 0.6, rings: 0.5 }); c.beginPath(); c.arc(0, 0, R * 1.12, 0, 7); c.fill();
    const rim = c.createLinearGradient(0, -R * 1.12, 0, R * 1.12); rim.addColorStop(0, 'rgba(255,220,170,.35)'); rim.addColorStop(0.5, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = rim; c.beginPath(); c.arc(0, 0, R * 1.12, 0, 7); c.fill();
    c.fillStyle = '#c8a050'; c.beginPath(); c.arc(0, 0, R * 1.01, 0, 7); c.fill();
    const face = c.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.1, 0, 0, R); face.addColorStop(0, '#fffdf2'); face.addColorStop(1, '#efe4c8'); c.fillStyle = face; c.beginPath(); c.arc(0, 0, R * 0.97, 0, 7); c.fill();
    for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, big = i % 5 === 0; c.strokeStyle = big ? '#2a2018' : 'rgba(42,32,24,.55)'; c.lineWidth = big ? R * 0.025 : R * 0.008; c.beginPath(); c.moveTo(Math.sin(a) * R * (big ? 0.82 : 0.88), -Math.cos(a) * R * (big ? 0.82 : 0.88)); c.lineTo(Math.sin(a) * R * 0.93, -Math.cos(a) * R * 0.93); c.stroke(); }
    c.fillStyle = '#2a2018'; c.font = `700 ${R * 0.17}px Georgia, 'Times New Roman', serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) { const a = h * Math.PI / 6; c.fillText(h, Math.sin(a) * R * 0.68, -Math.cos(a) * R * 0.68 + R * 0.01); }
    if (level <= 3) { c.fillStyle = '#fff1cc'; c.font = `700 ${R * 0.065}px ${PP.FONT}`; for (let m = 0; m < 60; m += 5) { const a = m * Math.PI / 30; c.fillText(String(m).padStart(2, '0'), Math.sin(a) * R * 1.065, -Math.cos(a) * R * 1.065); } }
    c.fillStyle = 'rgba(42,32,24,.45)'; c.font = `italic 600 ${R * 0.07}px Georgia, serif`; c.fillText('PewPlay', 0, R * 0.32);
    c.restore();
  }
  function hand(ctx, ang, len, w, col, R) {
    ctx.save(); ctx.rotate(ang * Math.PI / 180);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.moveTo(-w / 2 + 3, R * 0.12 + 4); ctx.lineTo(3, -len + 4); ctx.lineTo(w / 2 + 3, R * 0.12 + 4); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-w / 2, R * 0.12); ctx.lineTo(-w * 0.35, -len * 0.7); ctx.lineTo(0, -len); ctx.lineTo(w * 0.35, -len * 0.7); ctx.lineTo(w / 2, R * 0.12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function draw(ctx, W, H) {
    if (!G) prep();
    layout(); wall(ctx, W, H);
    const { cx, cy, R } = geo;
    ctx.save(); ctx.translate(cx, cy);
    const S = Math.round(R * 2.4); ctx.drawImage(A.sprite(`ttface${level}`, S, S, (c) => { c.translate(S / 2, S / 2); clockFace(c, R); }), -S / 2, -S / 2, S, S);
    let hA, mA;
    if (mode === 0) { hA = G.q.h * 30 + G.q.m * 0.5; mA = G.q.m * 6; } else { hA = G.setH; mA = G.setM; }
    hand(ctx, hA, R * 0.5, R * 0.09, '#1a1a2a', R); hand(ctx, mA, R * 0.8, R * 0.06, mode === 1 ? '#c8302a' : '#1a1a2a', R);
    { const sa = (PP.time * 6) % 360; ctx.save(); ctx.rotate(sa * Math.PI / 180); ctx.strokeStyle = 'rgba(200,48,42,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, R * 0.15); ctx.lineTo(0, -R * 0.86); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#c8a050'; ctx.beginPath(); ctx.arc(0, 0, R * 0.05, 0, 7); ctx.fill();
    // vetro
    const gl = ctx.createLinearGradient(-R, -R, R * 0.4, R * 0.4); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(0.35, 'rgba(255,255,255,.05)'); gl.addColorStop(0.36, 'rgba(255,255,255,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, R * 0.97, 0, 7); ctx.fill();
    ctx.restore();
    if (G.answered) { ctx.strokeStyle = G.ok ? 'rgba(60,180,90,.9)' : 'rgba(210,60,50,.9)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R * 1.17, 0, 7); ctx.stroke(); }
    // pannello risposte
    const P = geo.panel; G.btns = [];
    const done = G.answered;
    if (mode === 0) {
      PP.text('What time is it?', P.x + P.w / 2, P.y + 10, 20, '#1e3a44', 'center', 900);
      const bh = Math.min(60, (P.h - 40) / 4 - 10);
      G.opts.forEach((o, i) => {
        const y = P.y + 36 + i * (bh + 10), ok = o === G.q, sel = G.picked === i;
        const col = done ? (ok ? '#4ab060' : sel ? '#d84a3a' : '#8aa0a8') : '#f2a83a';
        const b = A.button(ctx, P.x, y, P.w, bh, G.asWords ? words(o.h, o.m) : fmt(o.h, o.m), { primary: true, color: col, size: G.asWords ? Math.min(18, bh * 0.32) : Math.min(26, bh * 0.45) });
        G.btns.push({ ...b, i });
      });
    } else {
      PP.text('Set the clock to', P.x + P.w / 2, P.y + 10, 18, '#1e3a44', 'center', 800);
      PP.text(fmt(G.q.h, G.q.m), P.x + P.w / 2, P.y + 50, 40, '#1e3a44', 'center', 900);
      PP.text(words(G.q.h, G.q.m), P.x + P.w / 2, P.y + 86, 15, '#3a5a64', 'center', 700);
      PP.text('Drag the red minute hand, then the short hour hand', P.x + P.w / 2, P.y + 112, 12, 'rgba(30,58,68,.7)', 'center', 700);
      const b = A.button(ctx, P.x + P.w / 2 - 80, P.y + 130, 160, 52, done ? (G.ok ? 'Correct!' : 'Not quite') : 'Check', { primary: true, color: done ? (G.ok ? '#4ab060' : '#d84a3a') : '#f2a83a', disabled: done });
      G.btns.push({ ...b, i: 'check' });
    }
    // progresso
    for (let i = 0; i < QN; i++) { ctx.fillStyle = i < G.qi ? '#f2a83a' : i === G.qi ? '#1e3a44' : 'rgba(30,58,68,.25)'; ctx.beginPath(); ctx.arc(20 + i * 18, 26, 6, 0, 7); ctx.fill(); }
    PP.text(`${G.right} right`, 20, 48, 12, '#1e3a44', 'left', 800);
    if (done && !G.ok && mode === 0) PP.text(`It's ${fmt(G.q.h, G.q.m)} — ${words(G.q.h, G.q.m)}`, geo.land ? cx : W / 2, geo.land ? H - 20 : cy + R * 1.18, 15, '#7a1e14', 'center', 850);
    PP.drawFx();
  }

  // ── INPUT ───────────────────────────────────────
  let dragH = null;
  function pointerDown(p) {
    if (!G || G.over || frozen) return;
    for (const b of G.btns || []) if (A.hit(p, b)) {
      if (G.answered) return;
      if (b.i === 'check') { const h = Math.round(G.setH / 30 - G.q.m / 60) % 12 || 12, m = Math.round(G.setM / 6) % 60; const hOk = Math.abs(((G.setH - (G.q.h * 30 + G.q.m * 0.5)) % 360 + 540) % 360 - 180) < 12; judge(m === G.q.m && hOk); void h; return; }
      G.picked = b.i; return judge(G.opts[b.i] === G.q);
    }
    if (mode === 1 && !G.answered) {
      const dx = p.x - geo.cx, dy = p.y - geo.cy, d = Math.hypot(dx, dy); if (d > geo.R * 1.1) return;
      const ang = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      // la lancetta più vicina all'angolo toccato (a parità, quella dei minuti se si tocca lontano dal centro)
      const dm = Math.abs(((ang - G.setM) % 360 + 540) % 360 - 180), dh = Math.abs(((ang - G.setH) % 360 + 540) % 360 - 180);
      dragH = d < geo.R * 0.55 && dh < 40 ? 'h' : dm <= dh || d > geo.R * 0.55 ? 'm' : 'h';
      pointerMove(p);
    }
  }
  function pointerMove(p) {
    if (!dragH || !G || G.answered) return;
    const ang = (Math.atan2(p.x - geo.cx, -(p.y - geo.cy)) * 180 / Math.PI + 360) % 360, st = Math.max(1, LEVELS[level].step === 1 ? 1 : 5) * 6;
    if (dragH === 'm') { const prev = G.setM, nm = Math.round(ang / st) * st % 360; let d = ((nm - prev) % 360 + 540) % 360 - 180; G.setM = nm; G.setH = (G.setH + d / 12 + 360) % 360; if (Math.round(nm) !== Math.round(prev)) sfx.tone(1200, 0.015, 'square', 0.02); }
    else { G.setH = ang; }
  }
  function pointerUp() { if (dragH === 'h') { const m = G.setM / 6; G.setH = (Math.round((G.setH - m * 0.5) / 30) * 30 + m * 0.5 + 360) % 360; } dragH = null; }
  function keyDown(code) { if (!G || G.answered) return; const k = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[code]; if (k !== undefined && mode === 0) { G.picked = k; judge(G.opts[k] === G.q); } if (code === 'Enter' && mode === 1) pointerDown({ x: G.btns[0].x + 2, y: G.btns[0].y + 2 }); }

  function demo(n) {
    mode = n === 2 ? 1 : 0; level = [2, 2, 3, 4][n]; start(); frozen = true;
    G.qi = [0, 3, 5, 7][n]; G.right = [0, 3, 4, 6][n];
    if (n === 3) { G.picked = G.opts.indexOf(G.q); judge(true); }
    if (n === 2) { G.q = { h: 4, m: 35 }; G.setH = 4 * 30 + 17.5 - 30; G.setM = 35 * 6; }
  }
  function icon(c, S) {
    c.fillStyle = '#c8d8d0'; c.fillRect(0, 0, S, S); c.translate(S / 2, S / 2);
    const lv = level; level = 4; clockFace(c, S * 0.4); level = lv;
    hand(c, 3 * 30 + 7.5, S * 0.2, S * 0.04, '#1a1a2a', S * 0.4); hand(c, 90, S * 0.32, S * 0.03, '#c8302a', S * 0.4);
  }

  PP.run({
    id: GAME_ID,
    title: 'Tell the Time',
    intro: 'Learn to read a real analogue clock, from o’clock to any minute.\nRead the time and choose the answer, or drag the hands to set the clock yourself.',
    stats: () => [{ label: 'Best', value: `${store.get(`best${mode}${level}`, 0)}/10`, hi: true }, { label: 'Answered right', value: store.get('done', 0) }],
    choices: () => [
      { label: 'Game', style: 'cards', value: mode, onChange: i => { mode = i; PP.showMain(); }, options: [{ label: 'Read the clock', desc: 'Pick the time shown, in numbers or words' }, { label: 'Set the clock', desc: 'Drag the hands to show the time' }] },
      { label: 'Level', options: LEVELS.map(l => l.label), value: level, onChange: i => { level = i; PP.showMain(); } },
    ],
    playLabel: 'Start',
    pauseText: () => `Question ${G.qi + 1} of ${QN}`,
    init() { mode = store.get('mode', 0); level = store.get('level', 2); },
    start() { frozen = false; store.set('mode', mode); store.set('level', level); start(); },
    update, draw, pointerDown, pointerMove, pointerUp, keyDown, demo, icon,
  });
})();
