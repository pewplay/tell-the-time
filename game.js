// ================================================================
//  TELL THE TIME — PewPlay (originale PewPlay, revisione 15/12/2026)
//  Imparare a leggere l'orologio: un vero orologio da parete con
//  cassa in legno e vetro. Due giochi: leggere l'ora (scegli la
//  risposta giusta, in cifre o a parole) e regolare le lancette
//  trascinandole, coi pulsanti o con le frecce. Cinque livelli
//  dalle ore intere ai singoli minuti, 10 domande, stelle 5/8/10.
//  Guscio comune pp-start/pp-panel, carta domanda DOM con pulsanti
//  veri, spiegazione dopo ogni risposta, pulsante Hint, tema
//  chiaro/scuro. Rifacimento profondo (16/12/2026): zero barre,
//  modalità in alto a sinistra, scoreboard grande in alto al centro
//  (domanda, puntini, risposte giuste), fullscreen rosso in alto a
//  destra anche nel menu (nascosto se non supportato/rifiutato,
//  Esc esce dal fullscreen senza pausa), niente chip/pillole.
//  Vecchie chiavi localStorage preservate:
//  mode, level, best<mode><level>, done, played, muted.
// ================================================================
(function () {
  'use strict';

  var LEVELS = [
    { label: "O'clock", short: "O'clock", step: 60 },
    { label: 'Half past', short: 'Half', step: 30 },
    { label: 'Quarters', short: 'Quarters', step: 15 },
    { label: '5 minutes', short: '5 min', step: 5 },
    { label: 'Any minute', short: 'Any', step: 1 }
  ];
  var QN = 10;
  var WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  var NUMS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine'];
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem('tell-the-time:' + k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem('tell-the-time:' + k, JSON.stringify(v)); } catch (e) { /* storage pieno o bloccato */ }
    }
  };
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var ui = {
    hudMode: $('hud-mode'), hudModeName: $('hud-mode-name'), hudModeSub: $('hud-mode-sub'),
    scoreboard: $('scoreboard'), sbQ: $('sb-q'), sbLevel: $('sb-level'),
    sbDots: $('sb-dots'), sbStreak: $('sb-streak'), sbRight: $('sb-right'),
    corner: $('corner'), btnFs: $('btn-fullscreen'), btnPause: $('btn-pause'), btnSound: $('btn-sound'),
    card: $('card'), qTitle: $('q-title'), qBody: $('q-body'), qSub: $('q-sub'), qActions: $('q-actions'),
    start: $('start'), record: $('record'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'),
    ovPrimary: $('ov-primary'), ovSecondary: $('ov-secondary'), ovMenu: $('ov-menu'),
    sr: $('sr-status')
  };

  function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function announce(msg) { if (ui.sr) ui.sr.textContent = msg; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // ── SUONI (WebAudio da codice) ────────────────────────────────
  var Snd = {
    ac: null, muted: !!store.get('muted', false),
    init: function () {
      if (!this.ac) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { this.ac = new AC(); } catch (e) { this.ac = null; } }
      }
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    },
    setMuted: function (m) { this.muted = m; store.set('muted', m); },
    ok: function () { return this.ac && this.ac.state === 'running' && !this.muted; },
    tone: function (f0, f1, dur, type, vol, delay) {
      if (!this.ok()) return;
      var t = this.ac.currentTime + (delay || 0);
      var o = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.ac.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    tick: function () { this.tone(1200, 1100, 0.02, 'square', 0.025); },
    click: function () { this.tone(660, 660, 0.05, 'square', 0.06); },
    right: function () { this.tone(660, 660, 0.08, 'triangle', 0.1); this.tone(990, 990, 0.12, 'triangle', 0.08, 0.09); },
    wrong: function () { this.tone(180, 150, 0.25, 'sawtooth', 0.05); },
    win: function () { var s = this; [523, 659, 784, 1047].forEach(function (f, i) { s.tone(f, f, 0.32, 'triangle', 0.14, i * 0.09); }); },
    lose: function () { var s = this; [392, 330, 262].forEach(function (f, i) { s.tone(f, f, 0.36, 'sawtooth', 0.07, i * 0.12); }); }
  };
  function syncSoundBtn() {
    ui.btnSound.setAttribute('aria-pressed', Snd.muted ? 'false' : 'true');
    ui.btnSound.setAttribute('aria-label', Snd.muted ? 'Sound off' : 'Sound on');
  }

  // ── TEMPO: cifre, parole, spiegazioni ─────────────────────────
  function fmt(h, m) { return h + ':' + (m < 10 ? '0' : '') + m; }
  function words(h, m) {
    var H = WORDS[h % 12 || 12], N = WORDS[(h % 12) + 1] || 'one';
    if (m === 0) return H + " o'clock";
    if (m === 15) return 'quarter past ' + H;
    if (m === 30) return 'half past ' + H;
    if (m === 45) return 'quarter to ' + N;
    if (m < 30) return NUMS[m] + (m % 5 ? (m === 1 ? ' minute' : ' minutes') : '') + ' past ' + H;
    var r = 60 - m;
    return NUMS[r] + (r % 5 ? (r === 1 ? ' minute' : ' minutes') : '') + ' to ' + N;
  }
  function minuteHandText(m) {
    if (m === 0) return 'the long hand points at 12, so it is exactly on the hour';
    var num = m / 5;
    if (m % 5 === 0) return 'the long hand points at ' + num + ', and ' + num + ' × 5 = ' + m + ' minutes';
    return 'the long hand is on the ' + m + '-minute mark';
  }
  function hourHandText(h, m) {
    var N = (h % 12) + 1;
    if (m === 0) return 'the short hand points straight at ' + h;
    if (m <= 20) return 'the short hand is just past ' + h;
    if (m < 40) return 'the short hand is halfway between ' + h + ' and ' + N;
    return 'the short hand is closer to ' + N + ' than to ' + h;
  }
  function explain(h, m) {
    return "It's " + fmt(h, m) + ' — ' + words(h, m) + ': ' + minuteHandText(m) + ', and ' + hourHandText(h, m) + '.';
  }
  function hintText() {
    var h = G.q.h, m = G.q.m;
    if (mode === 0) {
      if (m === 0) return 'Hint: the long hand points straight up at 12. Now look at where the short hand points.';
      return 'Hint: ' + minuteHandText(m) + '. Then check the short hand: ' + hourHandText(h, m).replace('the short hand ', 'it ') + '.';
    }
    if (m === 0) return 'Hint: put the long red hand straight up on 12, and the short hand straight at ' + h + '.';
    var num = m % 5 === 0 ? 'the ' + (m / 5) : 'the ' + m + '-minute mark';
    return 'Hint: the long red hand goes to ' + num + ' (' + m + ' minutes), and ' + hourHandText(h, m) + '.';
  }

  // ── STATO ─────────────────────────────────────────────────────
  var mode = clamp(+store.get('mode', 0) || 0, 0, 1);
  var level = clamp(+store.get('level', 2) || 0, 0, 4);
  var screen = 'start'; // start | play | pause | over
  var G = null, geo = { cx: 0, cy: 0, R: 100, land: true };
  var tickT = 0, fx = [], dragH = null;

  function randTime() {
    var st = LEVELS[level].step;
    return { h: 1 + Math.floor(Math.random() * 12), m: Math.floor(Math.random() * (60 / st)) * st };
  }
  function newQ() {
    var t = randTime();
    G.q = t; G.answered = false; G.ok = false; G.picked = -1; G.feedT = 0; G.hinted = false;
    if (mode === 0) {
      var opts = [t], st = Math.max(5, LEVELS[level].step);
      var near = [
        { h: t.h, m: (t.m + st) % 60 }, { h: (t.h % 12) + 1, m: t.m },
        { h: t.h, m: (t.m + 30) % 60 }, { h: ((t.h + 10) % 12) + 1, m: t.m },
        { h: (t.m / 5) || 12, m: (t.h % 12) * 5 }, randTime()
      ];
      shuffle(near).forEach(function (o) {
        if (opts.length < 4 && o.h >= 1 && o.h <= 12 && !opts.some(function (x) { return x.h === o.h && x.m === o.m; })) opts.push(o);
      });
      while (opts.length < 4) {
        var o = randTime();
        if (!opts.some(function (x) { return x.h === o.h && x.m === o.m; })) opts.push(o);
      }
      G.opts = shuffle(opts);
      G.asWords = level <= 2 ? Math.random() < 0.5 : Math.random() < 0.3;
    } else {
      G.hand = { h: (t.h + 5) % 12 || 12, m: (t.m + 25) % 60 };
      G.setH = G.hand.h * 30 + G.hand.m * 0.5;
      G.setM = G.hand.m * 6;
    }
    renderHud(); renderCard();
    announce(mode === 0 ? 'Question ' + (G.qi + 1) + '. What time is it?' :
      'Question ' + (G.qi + 1) + '. Set the clock to ' + fmt(t.h, t.m) + ', ' + words(t.h, t.m) + '.');
  }
  function startRound(m) {
    mode = m;
    store.set('mode', mode); store.set('level', level);
    store.set('played', (+store.get('played', 0) || 0) + 1);
    G = { qi: 0, right: 0, streak: 0, bestStreak: 0, over: false };
    screen = 'play';
    ui.start.classList.add('hidden');
    ui.overlay.classList.add('hidden');
    ui.hudMode.classList.remove('hidden');
    ui.scoreboard.classList.remove('hidden');
    ui.btnPause.classList.remove('hidden');
    ui.card.classList.remove('hidden');
    ui.hudModeName.textContent = mode ? 'Set the clock' : 'Read the clock';
    ui.hudModeSub.textContent = LEVELS[level].label + ' · 10 questions';
    newQ(); draw();
  }
  function toMenu() {
    screen = 'start'; G = null;
    ui.overlay.classList.add('hidden');
    ui.hudMode.classList.add('hidden');
    ui.scoreboard.classList.add('hidden');
    ui.btnPause.classList.add('hidden');
    ui.card.classList.add('hidden');
    ui.start.classList.remove('hidden');
    syncSegs(); updateRecord(); draw();
  }
  function judge(ok) {
    if (!G || G.answered) return;
    G.answered = true; G.ok = ok; G.feedT = 0;
    if (ok) {
      G.right++; G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
      Snd.right(); burst(geo.cx, geo.cy);
    } else { G.streak = 0; Snd.wrong(); }
    renderHud(); renderCard();
    announce((ok ? 'Right! ' : 'Not quite. ') + explain(G.q.h, G.q.m));
  }
  function next() {
    G.qi++;
    if (G.qi >= QN) return finish();
    newQ();
  }
  function finish() {
    G.over = true; screen = 'over';
    var k = 'best' + mode + level, best = +store.get(k, 0) || 0, rec = G.right > best;
    if (rec) store.set(k, G.right);
    store.set('done', (+store.get('done', 0) || 0) + G.right);
    var stars = G.right >= 10 ? 3 : G.right >= 8 ? 2 : G.right >= 5 ? 1 : 0;
    if (G.right >= 8) Snd.win(); else Snd.lose();
    ui.ovTitle.textContent = (mode ? 'Set the clock' : 'Read the clock') + ' · ' + LEVELS[level].label;
    ui.ovText.innerHTML =
      '<strong>' + (stars === 3 ? 'Perfect time!' : stars >= 2 ? 'Well done!' : stars === 1 ? 'Good start!' : 'Keep practising') + '</strong><br>' +
      'You got <strong>' + G.right + '/' + QN + '</strong> right &nbsp;' +
      '<span aria-label="' + stars + ' of 3 stars">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span><br>' +
      (rec && best > 0 ? 'New best for this level! ' : 'Best here: ' + Math.max(best, G.right) + '/' + QN + '. ') +
      'Best streak: ' + G.bestStreak + '.';
    ui.ovPrimary.textContent = 'Play again';
    ui.ovSecondary.textContent = 'Main menu';
    ui.ovMenu.classList.add('hidden');
    ui.btnPause.classList.add('hidden');
    ui.overlay.classList.remove('hidden');
    announce('Round over. ' + G.right + ' of ' + QN + ' right, ' + stars + ' stars.');
    draw();
  }
  function update(dt) {
    if (screen !== 'play' || !G || G.over) return;
    tickT += dt;
    if (G.answered) {
      G.feedT += dt;
      if (mode === 1 && !G.ok) {
        var tH = G.q.h * 30 + G.q.m * 0.5, tM = G.q.m * 6, k = Math.min(1, dt * 3);
        G.setH = lerpAng(G.setH, tH, k); G.setM = lerpAng(G.setM, tM, k);
      }
      if (G.feedT > (G.ok ? 1.9 : 3.4)) next();
    }
  }
  function lerpAng(a, b, k) { var d = ((b - a) % 360 + 540) % 360 - 180; return a + d * k; }
  function burst(x, y) {
    if (REDUCED) return;
    var cols = ['#f2a83a', '#fff3c0', '#4ab060', '#c8302a'];
    for (var i = 0; i < 16; i++) {
      var a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 160;
      fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: 0.6 + Math.random() * 0.3, col: cols[i % 4], r: 2.5 + Math.random() * 2.5 });
    }
  }

  // ── CARTA DOM ─────────────────────────────────────────────────
  function renderHud() {
    if (!G) return;
    ui.sbQ.textContent = Math.min(G.qi + 1, QN) + '/' + QN;
    ui.sbLevel.textContent = LEVELS[level].label;
    var dots = '';
    for (var i = 0; i < QN; i++) dots += '<i class="' + (i < G.qi ? 'done' : i === G.qi ? 'now' : '') + '"></i>';
    ui.sbDots.innerHTML = dots;
    ui.sbRight.textContent = G.right;
    ui.sbStreak.textContent = G.streak >= 2 ? '★ streak ' + G.streak : 'earn up to 3 stars';
    ui.hudModeName.textContent = mode ? 'Set the clock' : 'Read the clock';
    ui.hudModeSub.textContent = LEVELS[level].label + ' · 10 questions';
  }
  function subText() {
    if (G.answered) return (G.ok ? '✓ Right! ' : '✕ Not quite. ') + explain(G.q.h, G.q.m);
    if (G.hinted) return hintText();
    return mode === 0 ? 'Short hand = hour, long hand = minutes.' :
      'Drag the red minute hand, then the short hour hand — or use the buttons.';
  }
  function renderCard() {
    if (!G) return;
    ui.qSub.textContent = subText();
    ui.qSub.className = G.answered ? (G.ok ? 'ok' : 'bad') : '';
    var html = '';
    if (mode === 0) {
      ui.qTitle.textContent = 'What time is it?';
      ui.qBody.innerHTML = '';
      html = G.opts.map(function (o, i) {
        var cls = 'pp-btn opt', mark = '';
        if (G.answered) {
          if (o === G.q) { cls += ' right'; mark = '✓ '; }
          else if (G.picked === i) { cls += ' wrong'; mark = '✕ '; }
        }
        return '<button class="' + cls + '" type="button" data-opt="' + i + '"' + (G.answered ? ' disabled' : '') + '>' +
          '<span class="key" aria-hidden="true">' + (i + 1) + '</span>' + mark + esc(G.asWords ? words(o.h, o.m) : fmt(o.h, o.m)) + '</button>';
      }).join('');
      html += '<button class="pp-btn span2" type="button" id="btn-hint"' + (G.answered ? ' disabled' : '') + '>Hint</button>';
    } else {
      ui.qTitle.textContent = 'Set the clock to';
      ui.qBody.innerHTML = '<span class="target-time">' + fmt(G.q.h, G.q.m) + '</span>' +
        '<span class="target-words">' + esc(words(G.q.h, G.q.m)) + '</span>';
      var step = LEVELS[level].step === 1 ? 1 : 5;
      var dis = G.answered ? ' disabled' : '';
      html =
        '<button class="pp-btn" type="button" data-adj="h-1"' + dis + '>Hour −</button>' +
        '<button class="pp-btn" type="button" data-adj="h1"' + dis + '>Hour +</button>' +
        '<button class="pp-btn" type="button" data-adj="m-' + step + '"' + dis + '>Minute −' + step + '</button>' +
        '<button class="pp-btn" type="button" data-adj="m' + step + '"' + dis + '>Minute +' + step + '</button>' +
        '<button class="pp-btn" type="button" id="btn-hint"' + dis + '>Hint</button>' +
        '<button class="pp-btn primary" type="button" id="btn-check"' + dis + '>' +
          (G.answered ? (G.ok ? '✓ Correct!' : '✕ Not quite') : 'Check') + '</button>';
    }
    ui.qActions.innerHTML = html;
    Array.prototype.forEach.call(ui.qActions.querySelectorAll('[data-opt]'), function (b) {
      b.addEventListener('click', function () { Snd.init(); b.blur(); answerRead(+b.getAttribute('data-opt')); });
    });
    Array.prototype.forEach.call(ui.qActions.querySelectorAll('[data-adj]'), function (b) {
      b.addEventListener('click', function () { Snd.init(); adjust(b.getAttribute('data-adj')); });
    });
    var hint = $('btn-hint');
    if (hint) hint.addEventListener('click', function () { Snd.init(); hint.blur(); showHint(); });
    var check = $('btn-check');
    if (check) check.addEventListener('click', function () { Snd.init(); check.blur(); checkSet(); });
  }
  function answerRead(i) {
    if (!G || G.answered || screen !== 'play') return;
    G.picked = i;
    judge(G.opts[i] === G.q);
  }
  function showHint() {
    if (!G || G.answered || screen !== 'play') return;
    G.hinted = true; Snd.click(); renderCard(); announce(hintText());
  }
  function shownTime() {
    var m = ((Math.round(G.setM / 6) % 60) + 60) % 60;
    var h = ((Math.round((G.setH - m * 0.5) / 30) % 12) + 12) % 12 || 12;
    return { h: h, m: m };
  }
  function adjust(code) {
    if (!G || G.answered || screen !== 'play' || mode !== 1) return;
    var kind = code.charAt(0), d = parseInt(code.slice(1), 10);
    if (kind === 'h') G.setH = (G.setH + d * 30 + 360) % 360;
    else { G.setM = (G.setM + d * 6 + 360) % 360; G.setH = (G.setH + d * 0.5 + 360) % 360; }
    Snd.tick(); draw();
    var s = shownTime();
    announce('Clock shows ' + fmt(s.h, s.m) + '.');
  }
  function checkSet() {
    if (!G || G.answered || screen !== 'play' || mode !== 1) return;
    var m = ((Math.round(G.setM / 6) % 60) + 60) % 60;
    var hOk = Math.abs(((G.setH - (G.q.h * 30 + G.q.m * 0.5)) % 360 + 540) % 360 - 180) < 12;
    judge(m === G.q.m && hOk);
  }

  // ── DISEGNO ───────────────────────────────────────────────────
  var W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    layout(); draw();
  }
  function layout() {
    var land = W > H * 1.1;
    if (land) {
      var cardW = Math.min(350, W * 0.34), avail = W - cardW - 48;
      var small = H < 520;
      geo = { land: true, R: Math.min(avail * 0.42, H * (small ? 0.33 : 0.36)),
              cx: avail / 2 + 12, cy: H * (small ? 0.58 : 0.57) };
    } else {
      /* scoreboard on row two, plaque at the bottom: clock between */
      var R = Math.min(W * 0.40, Math.max(84, (H - 168 - 350) / 2.24));
      geo = { land: false, R: R, cx: W / 2, cy: 168 + R * 1.14 };
    }
  }
  function wall() {
    var dark = isDark();
    ctx.fillStyle = dark ? '#22333f' : '#c8d8d0';
    ctx.fillRect(0, 0, W, H);
    for (var x = 0; x < W; x += 46) {
      ctx.fillStyle = dark ? 'rgba(255,255,255,.045)' : 'rgba(255,255,255,.35)';
      ctx.fillRect(x, 0, 23, H);
    }
    ctx.fillStyle = dark ? 'rgba(160,190,180,.16)' : 'rgba(120,150,140,.35)';
    for (var y = 20; y < H; y += 46) for (var xx = 11; xx < W; xx += 46) {
      var oy = (Math.floor(xx / 46) % 2) * 23;
      for (var k = 0; k < 5; k++) {
        var a = k * 1.2566;
        ctx.beginPath(); ctx.arc(xx + Math.cos(a) * 3, y + Math.sin(a) * 3 + oy, 2.2, 0, 7); ctx.fill();
      }
    }
    /* picture rail near the top, wooden skirting along the floor */
    ctx.fillStyle = dark ? 'rgba(200,160,80,.28)' : 'rgba(106,58,26,.35)';
    ctx.fillRect(0, H * 0.055, W, 3);
    var skirtH = Math.max(26, H * 0.055);
    var skirt = ctx.createLinearGradient(0, H - skirtH, 0, H);
    if (dark) { skirt.addColorStop(0, '#3d2716'); skirt.addColorStop(1, '#241610'); }
    else { skirt.addColorStop(0, '#8a5a2e'); skirt.addColorStop(1, '#6a3a1a'); }
    ctx.fillStyle = skirt; ctx.fillRect(0, H - skirtH, W, skirtH);
    ctx.fillStyle = dark ? 'rgba(255,220,170,.18)' : 'rgba(255,240,210,.4)';
    ctx.fillRect(0, H - skirtH, W, 3);
    var g = ctx.createRadialGradient(W * 0.4, H * 0.4, 0, W / 2, H / 2, Math.max(W, H) * 0.78);
    g.addColorStop(0, dark ? 'rgba(255,220,170,.07)' : 'rgba(255,240,210,.25)');
    g.addColorStop(1, dark ? 'rgba(0,0,0,.42)' : 'rgba(30,40,40,.32)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function clockFace(R) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = R * 0.12; ctx.shadowOffsetY = R * 0.05;
    ctx.fillStyle = '#6a3a1a'; ctx.beginPath(); ctx.arc(0, 0, R * 1.12, 0, 7); ctx.fill();
    ctx.shadowColor = 'transparent';
    // venature del legno: anelli concentrici sfalsati, da codice
    ctx.strokeStyle = 'rgba(60,30,10,.35)';
    [1.085, 1.05, 1.02].forEach(function (f, i) {
      ctx.lineWidth = R * 0.012;
      ctx.beginPath(); ctx.arc(R * 0.02 * (i - 1), R * 0.015 * i, R * f, 0, 7); ctx.stroke();
    });
    var rim = ctx.createLinearGradient(0, -R * 1.12, 0, R * 1.12);
    rim.addColorStop(0, 'rgba(255,220,170,.35)'); rim.addColorStop(0.5, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(0, 0, R * 1.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8a050'; ctx.beginPath(); ctx.arc(0, 0, R * 1.01, 0, 7); ctx.fill();
    var face = ctx.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.1, 0, 0, R);
    face.addColorStop(0, '#fffdf2'); face.addColorStop(1, '#efe4c8');
    ctx.fillStyle = face; ctx.beginPath(); ctx.arc(0, 0, R * 0.97, 0, 7); ctx.fill();
    for (var i = 0; i < 60; i++) {
      var a = i * Math.PI / 30, big = i % 5 === 0;
      ctx.strokeStyle = big ? '#2a2018' : 'rgba(42,32,24,.55)';
      ctx.lineWidth = big ? R * 0.025 : R * 0.008;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * R * (big ? 0.82 : 0.88), -Math.cos(a) * R * (big ? 0.82 : 0.88));
      ctx.lineTo(Math.sin(a) * R * 0.93, -Math.cos(a) * R * 0.93);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a2018';
    ctx.font = '700 ' + (R * 0.17) + "px Georgia, 'Times New Roman', serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var h = 1; h <= 12; h++) {
      var ah = h * Math.PI / 6;
      ctx.fillText(String(h), Math.sin(ah) * R * 0.68, -Math.cos(ah) * R * 0.68 + R * 0.01);
    }
    if (level <= 3) {
      ctx.fillStyle = '#fff1cc';
      ctx.font = '700 ' + (R * 0.062) + 'px system-ui, sans-serif';
      for (var m = 0; m < 60; m += 5) {
        var am = m * Math.PI / 30;
        ctx.fillText((m < 10 ? '0' : '') + m, Math.sin(am) * R * 1.065, -Math.cos(am) * R * 1.065);
      }
    }
    ctx.fillStyle = 'rgba(42,32,24,.45)';
    ctx.font = 'italic 600 ' + (R * 0.07) + 'px Georgia, serif';
    ctx.fillText('PewPlay', 0, R * 0.32);
    ctx.restore();
  }
  function hand(ang, len, w, col, R) {
    ctx.save(); ctx.rotate(ang * Math.PI / 180);
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.moveTo(-w / 2 + 3, R * 0.12 + 4); ctx.lineTo(3, -len + 4); ctx.lineTo(w / 2 + 3, R * 0.12 + 4); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-w / 2, R * 0.12); ctx.lineTo(-w * 0.35, -len * 0.7); ctx.lineTo(0, -len);
    ctx.lineTo(w * 0.35, -len * 0.7); ctx.lineTo(w / 2, R * 0.12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function draw() {
    if (!W) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    wall();
    var cx = geo.cx, cy = geo.cy, R = geo.R;
    var hA, mA;
    if (!G) { hA = 3 * 30 + 7.5; mA = 90; }
    else if (mode === 0) { hA = G.q.h * 30 + G.q.m * 0.5; mA = G.q.m * 6; }
    else { hA = G.setH; mA = G.setM; }
    ctx.save(); ctx.translate(cx, cy);
    clockFace(R);
    hand(hA, R * 0.5, R * 0.09, '#1a1a2a', R);
    hand(mA, R * 0.8, R * 0.06, mode === 1 && G ? '#c8302a' : '#1a1a2a', R);
    if (!REDUCED) {
      var sa = (tickT * 6) % 360;
      ctx.save(); ctx.rotate(sa * Math.PI / 180);
      ctx.strokeStyle = 'rgba(200,48,42,.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, R * 0.15); ctx.lineTo(0, -R * 0.86); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#c8a050'; ctx.beginPath(); ctx.arc(0, 0, R * 0.05, 0, 7); ctx.fill();
    var gl = ctx.createLinearGradient(-R, -R, R * 0.4, R * 0.4);
    gl.addColorStop(0, 'rgba(255,255,255,.32)'); gl.addColorStop(0.35, 'rgba(255,255,255,.05)'); gl.addColorStop(0.36, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, R * 0.97, 0, 7); ctx.fill();
    ctx.restore();
    if (G && G.answered) {
      ctx.strokeStyle = G.ok ? 'rgba(60,180,90,.95)' : 'rgba(210,60,50,.95)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.17, 0, 7); ctx.stroke();
      // badge forma, non solo colore
      var bx = cx + R * 0.82, by = cy - R * 0.82;
      ctx.fillStyle = G.ok ? '#2e7d32' : '#c62828';
      ctx.beginPath(); ctx.arc(bx, by, R * 0.14, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = R * 0.035; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (G.ok) { ctx.moveTo(bx - R * 0.07, by); ctx.lineTo(bx - R * 0.02, by + R * 0.055); ctx.lineTo(bx + R * 0.075, by - R * 0.06); }
      else {
        ctx.moveTo(bx - R * 0.055, by - R * 0.055); ctx.lineTo(bx + R * 0.055, by + R * 0.055);
        ctx.moveTo(bx + R * 0.055, by - R * 0.055); ctx.lineTo(bx - R * 0.055, by + R * 0.055);
      }
      ctx.stroke();
    }
    fx.forEach(function (f) {
      ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
      ctx.fillStyle = f.col;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  var lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 0.016);
    lastT = t;
    if (screen === 'play') update(dt);
    fx = fx.filter(function (f) { return f.t < f.life; });
    fx.forEach(function (f) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt; });
    if (screen === 'play' || fx.length) draw();
  }

  // ── PAUSA ─────────────────────────────────────────────────────
  function pause() {
    if (screen !== 'play') return;
    screen = 'pause'; dragH = null;
    ui.ovTitle.textContent = 'Paused · ' + (mode ? 'Set the clock' : 'Read the clock') + ' · ' + LEVELS[level].label;
    ui.ovText.innerHTML = 'Question <strong>' + (G.qi + 1) + ' of ' + QN + '</strong> · ' + G.right + ' right so far.';
    ui.ovPrimary.textContent = 'Resume';
    ui.ovSecondary.textContent = 'Restart round';
    ui.ovMenu.classList.remove('hidden');
    ui.overlay.classList.remove('hidden');
    draw();
  }
  function resume() {
    if (screen !== 'pause') return;
    screen = 'play';
    ui.overlay.classList.add('hidden');
    draw();
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);

  // ── INPUT ─────────────────────────────────────────────────────
  function pointerPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointerdown', function (e) {
    Snd.init();
    if (screen !== 'play' || !G || G.answered || mode !== 1) return;
    var p = pointerPos(e), dx = p.x - geo.cx, dy = p.y - geo.cy, d = Math.hypot(dx, dy);
    if (d > geo.R * 1.12) return;
    var ang = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    var dm = Math.abs(((ang - G.setM) % 360 + 540) % 360 - 180);
    var dh = Math.abs(((ang - G.setH) % 360 + 540) % 360 - 180);
    dragH = d < geo.R * 0.55 && dh < 40 ? 'h' : (dm <= dh || d > geo.R * 0.55 ? 'm' : 'h');
    canvas.setPointerCapture(e.pointerId);
    pointerMove(e);
    e.preventDefault();
  });
  function pointerMove(e) {
    if (!dragH || !G || G.answered || screen !== 'play') return;
    var p = pointerPos(e);
    var ang = (Math.atan2(p.x - geo.cx, -(p.y - geo.cy)) * 180 / Math.PI + 360) % 360;
    var stepDeg = (LEVELS[level].step === 1 ? 1 : 5) * 6;
    if (dragH === 'm') {
      var prev = G.setM, nm = Math.round(ang / stepDeg) * stepDeg % 360;
      var d = ((nm - prev) % 360 + 540) % 360 - 180;
      G.setM = nm; G.setH = (G.setH + d / 12 + 360) % 360;
      if (Math.round(nm) !== Math.round(prev)) Snd.tick();
    } else G.setH = ang;
    draw();
  }
  canvas.addEventListener('pointermove', pointerMove);
  function pointerUp() {
    if (dragH === 'h' && G) {
      var m = G.setM / 6;
      G.setH = (Math.round((G.setH - m * 0.5) / 30) * 30 + m * 0.5 + 360) % 360;
      var s = shownTime();
      announce('Clock shows ' + fmt(s.h, s.m) + '.');
    }
    dragH = null; draw();
  }
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);

  document.addEventListener('keydown', function (e) {
    if (e.code === 'KeyM') { toggleSound(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.code === 'Escape' && fsElement()) return; // Esc esce dal fullscreen, niente pausa
      if (screen === 'play') { pause(); e.preventDefault(); }
      else if (screen === 'pause') { resume(); e.preventDefault(); }
      return;
    }
    if (screen !== 'play' || !G || G.answered) return;
    var onButton = e.target && e.target.tagName === 'BUTTON';
    if (mode === 0) {
      var k = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code];
      if (k !== undefined) { Snd.init(); answerRead(k); e.preventDefault(); }
    } else {
      var step = LEVELS[level].step === 1 ? 1 : 5;
      if (e.code === 'ArrowRight') { adjust('m' + step); e.preventDefault(); }
      else if (e.code === 'ArrowLeft') { adjust('m-' + step); e.preventDefault(); }
      else if (e.code === 'ArrowUp') { adjust('h1'); e.preventDefault(); }
      else if (e.code === 'ArrowDown') { adjust('h-1'); e.preventDefault(); }
      else if (e.code === 'Enter' && !onButton) { Snd.init(); checkSet(); e.preventDefault(); }
    }
    if (e.code === 'KeyH') { showHint(); e.preventDefault(); }
  });

  function toggleSound() {
    Snd.init(); Snd.setMuted(!Snd.muted); syncSoundBtn();
    if (!Snd.muted) Snd.click();
  }
  ui.btnSound.addEventListener('click', function () { toggleSound(); ui.btnSound.blur(); });

  // fullscreen: pulsante rosso dentro il gioco, anche in menu.
  // Safari iPhone non ha il fullscreen degli elementi: nascosto.
  // Se la richiesta viene rifiutata (iframe) si nasconde.
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { ui.btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) ui.btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  ui.btnFs.addEventListener('click', function () {
    ui.btnFs.blur();
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { ui.btnFs.classList.add('hidden'); });
    } catch (err) { ui.btnFs.classList.add('hidden'); }
  });
  ui.btnPause.addEventListener('click', function () { Snd.init(); ui.btnPause.blur(); pause(); });
  ui.ovPrimary.addEventListener('click', function () {
    Snd.init(); ui.ovPrimary.blur();
    if (screen === 'pause') resume(); else startRound(mode);
  });
  ui.ovSecondary.addEventListener('click', function () {
    Snd.init(); ui.ovSecondary.blur();
    if (screen === 'pause') startRound(mode); else toMenu();
  });
  ui.ovMenu.addEventListener('click', function () { Snd.init(); ui.ovMenu.blur(); toMenu(); });
  $('btn-read').addEventListener('click', function () { Snd.init(); this.blur(); startRound(0); });
  $('btn-set').addEventListener('click', function () { Snd.init(); this.blur(); startRound(1); });

  // selettori livello nelle due schede, sincronizzati
  var segBtns = [];
  Array.prototype.forEach.call(document.querySelectorAll('.seg-level'), function (seg) {
    LEVELS.forEach(function (lv, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = lv.short; b.title = lv.label;
      b.setAttribute('aria-label', 'Level ' + lv.label);
      b.addEventListener('click', function () {
        level = i; store.set('level', level); Snd.init(); Snd.click();
        syncSegs(); updateRecord(); draw();
      });
      seg.appendChild(b); segBtns.push({ b: b, i: i });
    });
  });
  function syncSegs() {
    segBtns.forEach(function (s) { s.b.setAttribute('aria-pressed', s.i === level ? 'true' : 'false'); });
  }
  function updateRecord() {
    var br = +store.get('best0' + level, 0) || 0, bs = +store.get('best1' + level, 0) || 0;
    var done = +store.get('done', 0) || 0;
    ui.record.textContent = (br || bs || done) ?
      LEVELS[level].label + ' best — Read ' + br + '/10 · Set ' + bs + '/10 · ' + done + ' answered right in all' :
      'Short hand = hour · long hand = minutes · each number is five minutes.';
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pewplay-theme', draw);

  // hook per screenshot e prove headless (arrange deterministico)
  window.__tellTheTime = {
    arrange: function (n) {
      tickT = 42;
      if (n === 1) {
        mode = 0; level = 2;
        G = { qi: 2, right: 2, streak: 2, bestStreak: 2, over: false };
        screen = 'play';
        ui.start.classList.add('hidden'); ui.overlay.classList.add('hidden');
        ui.hudMode.classList.remove('hidden'); ui.scoreboard.classList.remove('hidden'); ui.btnPause.classList.remove('hidden'); ui.card.classList.remove('hidden');
        G.q = { h: 3, m: 15 }; G.answered = false; G.picked = -1; G.hinted = false;
        G.opts = [{ h: 3, m: 45 }, G.q, { h: 4, m: 15 }, { h: 3, m: 30 }];
        G.asWords = true;
      } else if (n === 2) {
        mode = 1; level = 3;
        G = { qi: 4, right: 4, streak: 3, bestStreak: 3, over: false };
        screen = 'play';
        ui.start.classList.add('hidden'); ui.overlay.classList.add('hidden');
        ui.hudMode.classList.remove('hidden'); ui.scoreboard.classList.remove('hidden'); ui.btnPause.classList.remove('hidden'); ui.card.classList.remove('hidden');
        G.q = { h: 7, m: 35 }; G.answered = false; G.picked = -1; G.hinted = true;
        G.setM = 35 * 6; G.setH = 7 * 30 + 17.5;
      } else {
        mode = 0; level = 4;
        G = { qi: 7, right: 7, streak: 5, bestStreak: 5, over: false };
        screen = 'play';
        ui.start.classList.add('hidden'); ui.overlay.classList.add('hidden');
        ui.hudMode.classList.remove('hidden'); ui.scoreboard.classList.remove('hidden'); ui.btnPause.classList.remove('hidden'); ui.card.classList.remove('hidden');
        G.q = { h: 10, m: 47 }; G.answered = false; G.picked = -1; G.hinted = false;
        G.opts = [{ h: 11, m: 47 }, G.q, { h: 10, m: 42 }, { h: 9, m: 50 }];
        G.asWords = false;
        G.picked = 1;
        G.answered = true; G.ok = true; G.feedT = -100; // resta fermo per lo scatto
      }
      renderHud(); renderCard(); layout(); draw();
    },
    state: function () {
      return {
        screen: screen, mode: mode, level: level,
        qi: G ? G.qi : -1, right: G ? G.right : 0, streak: G ? G.streak : 0,
        q: G ? G.q : null, answered: G ? G.answered : false, ok: G ? G.ok : false,
        opts: G && G.opts ? G.opts : null, asWords: G ? !!G.asWords : false,
        setH: G ? G.setH : null, setM: G ? G.setM : null,
        shown: G && mode === 1 ? shownTime() : null,
        geo: geo, words: words, fmt: fmt
      };
    }
  };

  syncSegs(); updateRecord(); syncSoundBtn();
  resize();
  requestAnimationFrame(frame);
})();
