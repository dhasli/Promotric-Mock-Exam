(function () {
  'use strict';
  var EXAMS = window.EXAMS || [], CASES = window.CASES || {};
  EXAMS.forEach(function (e) { e.questions.forEach(function (q) { q.l = q.l || 'ABCDEFGH'.split(''); }); });
  function ok(q, a) { if (a == null) return false; var t = q.t || 's'; if (t === 's') return a === q.a; if (t === 'm') return a.slice().sort().join() === q.a.slice().sort().join(); return JSON.stringify(a) === JSON.stringify(q.a); }
  var app = document.getElementById('app');
  var topRight = document.getElementById('topRight');
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var settings = Object.assign({ minutes: 100, pass: 70 }, LS.get('az104.settings', {}));
  var timerId = null;
  var cur = null; // active attempt: {id, answers[], idx, endsAt, minutes, startedAt}

  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function examById(id) { return EXAMS.filter(function (e) { return e.id === id; })[0]; }
  function history() { return LS.get('az104.hist', {}); }
  function saveSettings() { LS.set('az104.settings', settings); }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  /* ---------- HOME ---------- */
  function renderHome() {
    stopTimer(); clear(topRight); document.title = 'Mock Exam Practice';
    clear(app);
    var hist = history();
    var prog = LS.get('az104.prog', null);
    var total = EXAMS.reduce(function (a, e) { return a + e.questions.length; }, 0);

    app.appendChild(h('h1', { text: 'Mock Exam Practice' }));
    app.appendChild(h('p', { class: 'muted', text: EXAMS.length + ' mock exams \u00b7 ' + total + ' unique questions \u00b7 Aligned to the AZ-104 skills outline effective April 17, 2026.' }));

    if (prog && examById(prog.id)) {
      var answered = prog.answers.filter(function (a) { return a != null; }).length;
      app.appendChild(h('div', { class: 'banner' }, [
        h('div', { text: 'You have an unfinished attempt: ' + examById(prog.id).title + ' (' + answered + '/50 answered).' }),
        h('div', { class: 'row', style: 'margin-top:8px' }, [
          h('button', { class: 'btn primary', text: 'Resume', onclick: function () { go('#/exam/' + prog.id); } }),
          h('button', { class: 'btn danger', text: 'Discard', onclick: function () { LS.del('az104.prog'); renderHome(); } })
        ])
      ]));
    }

    var opts = h('div', { class: 'card row spread' }, [
      h('div', { class: 'row' }, [
        h('label', { text: 'Timer: ' }),
        sel([[0, 'Off'], [30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min'], [100, '100 min'], [120, '120 min']], settings.minutes, function (v) { settings.minutes = +v; saveSettings(); }),
        h('label', { text: 'Pass mark: ', style: 'margin-left:8px' }),
        sel([[50, '50%'], [60, '60%'], [70, '70%'], [80, '80%']], settings.pass, function (v) { settings.pass = +v; saveSettings(); renderHome(); })
      ]),
      h('button', { class: 'btn primary', text: '\ud83c\udfb2 Start a random new exam', onclick: startRandom })
    ]);
    app.appendChild(opts);

    app.appendChild(h('h2', { text: 'All exams' }));
    var grid = h('div', { class: 'grid' });
    EXAMS.forEach(function (e) {
      var hs = hist[e.id] || [];
      var badge;
      if (!hs.length) badge = h('span', { class: 'badge', text: 'Not attempted' });
      else {
        var best = hs.reduce(function (a, b) { return b.s > a.s ? b : a; });
        var pct = Math.round(best.s / best.t * 100);
        badge = h('span', { class: 'badge ' + (pct >= settings.pass ? 'ok' : 'bad'), text: 'Best ' + best.s + '/' + best.t + ' (' + pct + '%)' });
      }
      grid.appendChild(h('button', { class: 'card exam-card', onclick: function () { startExam(e.id); } }, [
        h('b', { text: e.title }), h('span', { class: 'muted', text: e.questions.length + ' questions' }), badge,
        hs.length ? h('span', { class: 'muted', style: 'font-size:.8rem', text: hs.length + ' attempt' + (hs.length > 1 ? 's' : '') }) : null
      ]));
    });
    app.appendChild(grid);
    if (Object.keys(hist).length) {
      app.appendChild(h('p', {}, [h('button', { class: 'btn danger', text: 'Reset all history', onclick: function () {
        if (confirm('Delete all saved scores and progress from this browser?')) { LS.del('az104.hist'); LS.del('az104.prog'); EXAMS.forEach(function (e) { LS.del('az104.last.' + e.id); }); renderHome(); }
      } })]));
    }
  }
  function sel(options, value, onchange) {
    var s = h('select', { onchange: function () { onchange(s.value); } });
    options.forEach(function (o) { var op = h('option', { value: o[0], text: o[1] }); if (o[0] == value) op.selected = true; s.appendChild(op); });
    return s;
  }
  function startRandom() {
    var hist = history();
    var fresh = EXAMS.filter(function (e) { return !(hist[e.id] || []).length; });
    var pool = fresh.length ? fresh : EXAMS;
    startExam(pool[Math.floor(Math.random() * pool.length)].id);
  }

  /* ---------- EXAM ---------- */
  function startExam(id) {
    var prog = LS.get('az104.prog', null);
    if (prog && prog.id !== id && !confirm('You have an unfinished attempt of another exam. Starting this one will discard it. Continue?')) return;
    if (!prog || prog.id !== id) LS.del('az104.prog');
    go('#/exam/' + id);
  }
  function loadAttempt(id) {
    var e = examById(id);
    var p = LS.get('az104.prog', null);
    if (p && p.id === id && p.answers && p.answers.length === e.questions.length) return p;
    var mins = settings.minutes;
    p = { id: id, answers: e.questions.map(function () { return null; }), idx: 0, startedAt: Date.now(), minutes: mins, endsAt: mins ? Date.now() + mins * 60000 : null };
    LS.set('az104.prog', p);
    return p;
  }
  function renderExam(id) {
    var e = examById(id);
    if (!e) return go('#/');
    stopTimer(); clear(topRight);
    cur = loadAttempt(id);
    if (cur.endsAt && Date.now() >= cur.endsAt) return submit(true);
    document.title = e.title + ' \u2013 Mock Exam Practice';
    clear(app);

    var timerEl = h('span', { class: 'timer' });
    var progFill = h('i');
    var countEl = h('span', { class: 'muted' });
    var bar = h('div', { class: 'exam-bar' }, [
      h('b', { text: e.title }), countEl, timerEl,
      h('button', { class: 'btn primary', text: 'Submit', onclick: function () { submit(false); } }),
      h('div', { class: 'progress' }, [progFill])
    ]);
    var body = h('div');
    var pal = h('div', { class: 'palette' });
    app.appendChild(bar); app.appendChild(body);
    app.appendChild(h('h2', { text: 'Question navigator' })); app.appendChild(pal);
    app.appendChild(h('p', { class: 'muted', style: 'font-size:.85rem', text: 'Tip: press A\u2013D (or 1\u20134) to answer, \u2190 / \u2192 to move. Click a selected answer again to clear it.' }));

    function answeredCount() { return cur.answers.filter(function (a) { return a != null; }).length; }
    function persist() { LS.set('az104.prog', cur); }
    function draw() {
      var q = e.questions[cur.idx];
      clear(body);
      var card = h('div', { class: 'card' });
      card.appendChild(h('div', { class: 'qno', text: 'Question ' + (cur.idx + 1) + ' of ' + e.questions.length }));
      if (q.k) card.appendChild(h('div', { class: 'case', text: CASES[q.k] }));
      card.appendChild(h('div', { class: 'qtext', text: q.q }));
      var A = cur.answers[cur.idx], t = q.t || 's';
      function optBtn(x, i, on, fn) { return h('button', { class: 'opt' + (on ? ' sel' : ''), onclick: fn }, [h('span', { class: 'k', text: q.l[i] }), h('span', { class: 't', text: x })]); }
      if (t === 's') q.o.forEach(function (x, i) { card.appendChild(optBtn(x, i, A === i, function () { choose(i); })); });
      if (t === 'm') { card.appendChild(h('div', { class: 'muted', text: 'Select ' + q.a.length + ' answers.' })); q.o.forEach(function (x, i) { card.appendChild(optBtn(x, i, A && A.indexOf(i) > -1, function () { var n = (A || []).slice(), p = n.indexOf(i); if (p > -1) n.splice(p, 1); else n.push(i); set(n.length ? n : null); })); }); }
      if (t === 'yn') { card.appendChild(h('div', { class: 'muted', text: 'For each statement, select Yes or No.' })); q.y.forEach(function (x, i) { var row = h('div', { class: 'ropt' }, [h('span', { class: 't', text: x })]); [['Yes', 1], ['No', 0]].forEach(function (b) { row.appendChild(h('button', { class: 'tab' + (A && A[i] === b[1] ? ' on' : ''), text: b[0], onclick: function () { var n = A ? A.slice() : q.y.map(function () { return null; }); n[i] = b[1]; set(n); } })); }); card.appendChild(row); }); }
      if (t === 'o') { card.appendChild(h('div', { class: 'muted', text: 'Select the correct order of the steps.' })); q.a.forEach(function (_, k) { var sl = h('select', { style: 'max-width:100%', onchange: function () { var n = A ? A.slice() : q.a.map(function () { return null; }); n[k] = sl.value === '' ? null : +sl.value; set(n); } }, [h('option', { value: '', text: 'Step ' + (k + 1) + ': choose\u2026' })].concat(q.o.map(function (x, i) { var o = h('option', { value: i, text: x }); if (A && A[k] === i) o.selected = true; return o; }))); card.appendChild(h('div', { class: 'ropt' }, [sl])); }); }
      card.appendChild(h('div', { class: 'row spread', style: 'margin-top:14px' }, [
        h('button', { class: 'btn', text: '\u2190 Previous', disabled: cur.idx === 0 ? 'disabled' : false, onclick: function () { move(-1); } }),
        cur.idx === e.questions.length - 1
          ? h('button', { class: 'btn primary', text: 'Finish & submit', onclick: function () { submit(false); } })
          : h('button', { class: 'btn', text: 'Next \u2192', onclick: function () { move(1); } })
      ]));
      body.appendChild(card);
      clear(pal);
      e.questions.forEach(function (_, i) {
        pal.appendChild(h('button', { class: 'pal' + (cur.answers[i] != null ? ' done' : '') + (i === cur.idx ? ' cur' : ''), text: String(i + 1), 'aria-label': 'Go to question ' + (i + 1), onclick: function () { cur.idx = i; persist(); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }));
      });
      var n = answeredCount();
      countEl.textContent = n + '/' + e.questions.length + ' answered';
      progFill.style.width = (n / e.questions.length * 100) + '%';
    }
    function set(v) { cur.answers[cur.idx] = v; persist(); draw(); }
    function choose(i) { if ((e.questions[cur.idx].t || 's') === 's') set(cur.answers[cur.idx] === i ? null : i); }
    function move(d) { var n = cur.idx + d; if (n < 0 || n >= e.questions.length) return; cur.idx = n; persist(); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    function tick() {
      if (!cur.endsAt) { timerEl.textContent = '\u23f1 ' + fmt((Date.now() - cur.startedAt) / 1000); return; }
      var left = (cur.endsAt - Date.now()) / 1000;
      timerEl.textContent = '\u23f3 ' + fmt(left);
      timerEl.className = 'timer' + (left < 300 ? ' low' : '');
      if (left <= 0) { stopTimer(); submit(true); }
    }
    window.__examKeys = function (ev) {
      if (ev.target && /input|select|textarea/i.test(ev.target.tagName)) return;
      var q = e.questions[cur.idx], k = ev.key.toLowerCase();
      var idx = q.l.map(function (x) { return x.toLowerCase(); }).indexOf(k);
      if (idx < 0 && /^[1-5]$/.test(k) && +k <= q.o.length) idx = +k - 1;
      if (idx >= 0) { choose(idx); ev.preventDefault(); }
      else if (k === 'arrowright') move(1); else if (k === 'arrowleft') move(-1);
    };
    draw(); tick(); timerId = setInterval(tick, 1000);
  }
  document.addEventListener('keydown', function (ev) { if (window.__examKeys && /^#\/exam\//.test(location.hash)) window.__examKeys(ev); });

  function submit(auto) {
    var e = examById(cur.id);
    var unanswered = cur.answers.filter(function (a) { return a == null; }).length;
    if (!auto) {
      var msg = unanswered ? 'You have ' + unanswered + ' unanswered question' + (unanswered > 1 ? 's' : '') + '. Submit anyway?' : 'Submit your answers now?';
      if (!confirm(msg)) return;
    }
    stopTimer();
    var score = 0;
    e.questions.forEach(function (q, i) { if (ok(q, cur.answers[i])) score++; });
    var secs = Math.round((Date.now() - cur.startedAt) / 1000);
    if (cur.endsAt) secs = Math.min(secs, cur.minutes * 60);
    var res = { id: cur.id, answers: cur.answers, score: score, total: e.questions.length, secs: secs, at: Date.now(), auto: !!auto };
    LS.set('az104.last.' + cur.id, res);
    var hist = history(); (hist[cur.id] = hist[cur.id] || []).push({ s: score, t: e.questions.length, at: res.at, secs: secs });
    LS.set('az104.hist', hist);
    LS.del('az104.prog'); cur = null;
    go('#/result/' + res.id);
  }

  function reviewQ(card, q, a) {
    var t = q.t || 's';
    if (t === 's' || t === 'm') q.o.forEach(function (x, k) {
      var good = t === 's' ? k === q.a : q.a.indexOf(k) > -1, mine = t === 's' ? a === k : !!(a && a.indexOf(k) > -1);
      var tag = good ? (mine ? 'Your answer \u2713 Correct' : 'Correct answer') : mine ? 'Your answer \u2717' : '';
      card.appendChild(h('div', { class: 'ropt' + (good ? ' correct' : mine ? ' wrong' : '') }, [h('span', { class: 'k', text: q.l[k] }), h('span', { class: 't', text: x }), tag ? h('span', { class: 'tag', text: tag }) : null]));
    });
    if (t === 'yn') q.y.forEach(function (x, i) {
      var m = a ? a[i] : null;
      card.appendChild(h('div', { class: 'ropt ' + (m === q.a[i] ? 'correct' : 'wrong') }, [h('span', { class: 't', text: x }), h('span', { class: 'tag', text: 'Correct: ' + (q.a[i] ? 'Yes' : 'No') + ' \u00b7 You: ' + (m == null ? '\u2014' : m ? 'Yes' : 'No') })]));
    });
    if (t === 'o') q.a.forEach(function (ix, k) {
      var m = a ? a[k] : null;
      card.appendChild(h('div', { class: 'ropt ' + (m === ix ? 'correct' : 'wrong') }, [h('span', { class: 'k', text: String(k + 1) }), h('span', { class: 't', text: q.o[ix] }), h('span', { class: 'tag', text: m === ix ? 'Correct' : 'You: ' + (m == null ? '\u2014' : q.o[m]) })]));
    });
  }
  /* ---------- RESULT ---------- */
  function renderResult(id) {
    stopTimer(); clear(topRight);
    var e = examById(id), r = LS.get('az104.last.' + id, null);
    if (!e || !r) return go('#/');
    document.title = 'Result \u2013 ' + e.title;
    clear(app);
    var pct = Math.round(r.score / r.total * 100), pass = pct >= settings.pass;
    var wrong = 0, none = 0;
    e.questions.forEach(function (q, i) { var a = r.answers[i]; if (a == null) none++; else if (!ok(q, a)) wrong++; });

    app.appendChild(h('div', { class: 'card score' }, [
      h('div', { class: 'muted', text: e.title + (r.auto ? ' \u00b7 time is up, auto-submitted' : '') }),
      h('div', { class: 'big', text: r.score + ' / ' + r.total }),
      h('div', {}, [h('span', { class: 'badge ' + (pass ? 'ok' : 'bad'), text: pct + '% \u00b7 ' + (pass ? 'PASS' : 'FAIL') + ' (pass mark ' + settings.pass + '%)' })]),
      h('div', { class: 'stats' }, [
        stat(r.score, 'Correct'), stat(wrong, 'Wrong'), stat(none, 'Unanswered'), stat(fmt(r.secs), 'Time taken')
      ]),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:16px' }, [
        h('button', { class: 'btn primary', text: '\u21bb Retake this exam', onclick: function () { LS.del('az104.prog'); go('#/exam/' + id); } }),
        h('button', { class: 'btn', text: '\ud83c\udfb2 Random new exam', onclick: startRandom }),
        h('button', { class: 'btn', text: 'All exams', onclick: function () { go('#/'); } })
      ])
    ]));

    var filter = 'all';
    var tabs = h('div', { class: 'tabs' });
    var list = h('div');
    app.appendChild(h('h2', { text: 'Review: your answer vs the correct answer' }));
    app.appendChild(tabs); app.appendChild(list);

    function status(i) { var a = r.answers[i]; return a == null ? 'none' : ok(e.questions[i], a) ? 'ok' : 'wrong'; }
    function drawTabs() {
      clear(tabs);
      [['all', 'All ' + r.total], ['wrong', 'Wrong ' + wrong], ['none', 'Unanswered ' + none], ['ok', 'Correct ' + r.score]].forEach(function (t) {
        tabs.appendChild(h('button', { class: 'tab' + (filter === t[0] ? ' on' : ''), text: t[1], onclick: function () { filter = t[0]; drawTabs(); drawList(); } }));
      });
    }
    function drawList() {
      clear(list);
      var shown = 0;
      e.questions.forEach(function (q, i) {
        var st = status(i);
        if (filter !== 'all' && filter !== st) return;
        shown++;
        var a = r.answers[i];
        var card = h('div', { class: 'card rq' });
        card.appendChild(h('div', { class: 'head' }, [
          h('span', { class: 'qno', text: 'Question ' + (i + 1) }),
          h('span', { class: 'badge ' + (st === 'ok' ? 'ok' : st === 'wrong' ? 'bad' : 'warn'), text: st === 'ok' ? 'Correct' : st === 'wrong' ? 'Wrong' : 'Unanswered' })
        ]));
        if (q.k) card.appendChild(h('div', { class: 'case', text: CASES[q.k] }));
        card.appendChild(h('div', { class: 'qtext', style: 'margin-bottom:.6em', text: q.q }));
        reviewQ(card, q, a);
        if (a == null) card.appendChild(h('div', { class: 'muted', style: 'font-size:.85rem', text: 'You did not answer this question.' }));
        if (q.x) card.appendChild(h('div', { class: 'src', text: 'Why: ' + q.x }));
        card.appendChild(h('div', { class: 'src', text: 'Skill area: ' + q.s }));
        list.appendChild(card);
      });
      if (!shown) list.appendChild(h('p', { class: 'muted', text: 'Nothing to show in this filter.' }));
    }
    drawTabs(); drawList();
    window.scrollTo(0, 0);
  }
  function stat(v, l) { return h('div', { class: 'stat' }, [h('b', { text: String(v) }), h('span', { class: 'muted', text: l })]); }

  /* ---------- ROUTER ---------- */
  function route() {
    var m = location.hash.match(/^#\/(exam|result)\/(\d+)$/);
    if (m && m[1] === 'exam') renderExam(+m[2]);
    else if (m && m[1] === 'result') renderResult(+m[2]);
    else renderHome();
  }
  window.addEventListener('hashchange', route);
  if (!EXAMS.length) app.textContent = 'No exam data found (data/exams.js).';
  else route();
})();
