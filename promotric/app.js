(function () {
  'use strict';
  var EXAMS = window.EXAMS || [];
  var app = document.getElementById('app');
  var topRight = document.getElementById('topRight');
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var settings = Object.assign({ minutes: 60, pass: 60 }, LS.get('pmx.settings', {}));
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
  function history() { return LS.get('pmx.hist', {}); }
  function saveSettings() { LS.set('pmx.settings', settings); }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  /* ---------- HOME ---------- */
  function renderHome() {
    stopTimer(); clear(topRight); document.title = 'Mock Exam Practice';
    clear(app);
    var hist = history();
    var prog = LS.get('pmx.prog', null);
    var total = EXAMS.reduce(function (a, e) { return a + e.questions.length; }, 0);

    app.appendChild(h('h1', { text: 'Mock Exam Practice' }));
    app.appendChild(h('p', { class: 'muted', text: EXAMS.length + ' mock exams \u00b7 ' + total + ' unique questions \u00b7 50 questions per exam. No question is repeated across exams.' }));

    if (prog && examById(prog.id)) {
      var answered = prog.answers.filter(function (a) { return a != null; }).length;
      app.appendChild(h('div', { class: 'banner' }, [
        h('div', { text: 'You have an unfinished attempt: ' + examById(prog.id).title + ' (' + answered + '/50 answered).' }),
        h('div', { class: 'row', style: 'margin-top:8px' }, [
          h('button', { class: 'btn primary', text: 'Resume', onclick: function () { go('#/exam/' + prog.id); } }),
          h('button', { class: 'btn danger', text: 'Discard', onclick: function () { LS.del('pmx.prog'); renderHome(); } })
        ])
      ]));
    }

    var opts = h('div', { class: 'card row spread' }, [
      h('div', { class: 'row' }, [
        h('label', { text: 'Timer: ' }),
        sel([[0, 'Off'], [30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min'], [120, '120 min']], settings.minutes, function (v) { settings.minutes = +v; saveSettings(); }),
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
        if (confirm('Delete all saved scores and progress from this browser?')) { LS.del('pmx.hist'); LS.del('pmx.prog'); EXAMS.forEach(function (e) { LS.del('pmx.last.' + e.id); }); renderHome(); }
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
    var prog = LS.get('pmx.prog', null);
    if (prog && prog.id !== id && !confirm('You have an unfinished attempt of another exam. Starting this one will discard it. Continue?')) return;
    if (!prog || prog.id !== id) LS.del('pmx.prog');
    go('#/exam/' + id);
  }
  function loadAttempt(id) {
    var e = examById(id);
    var p = LS.get('pmx.prog', null);
    if (p && p.id === id && p.answers && p.answers.length === e.questions.length) return p;
    var mins = settings.minutes;
    p = { id: id, answers: e.questions.map(function () { return null; }), idx: 0, startedAt: Date.now(), minutes: mins, endsAt: mins ? Date.now() + mins * 60000 : null };
    LS.set('pmx.prog', p);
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
    function persist() { LS.set('pmx.prog', cur); }
    function draw() {
      var q = e.questions[cur.idx];
      clear(body);
      var card = h('div', { class: 'card' });
      card.appendChild(h('div', { class: 'qno', text: 'Question ' + (cur.idx + 1) + ' of ' + e.questions.length }));
      card.appendChild(h('div', { class: 'qtext', text: q.q }));
      q.o.forEach(function (t, i) {
        var b = h('button', { class: 'opt' + (cur.answers[cur.idx] === i ? ' sel' : ''), onclick: function () { choose(i); } }, [
          h('span', { class: 'k', text: q.l[i] }), h('span', { class: 't', text: t })
        ]);
        card.appendChild(b);
      });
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
    function choose(i) { cur.answers[cur.idx] = cur.answers[cur.idx] === i ? null : i; persist(); draw(); }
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
    e.questions.forEach(function (q, i) { if (cur.answers[i] === q.a) score++; });
    var secs = Math.round((Date.now() - cur.startedAt) / 1000);
    if (cur.endsAt) secs = Math.min(secs, cur.minutes * 60);
    var res = { id: cur.id, answers: cur.answers, score: score, total: e.questions.length, secs: secs, at: Date.now(), auto: !!auto };
    LS.set('pmx.last.' + cur.id, res);
    var hist = history(); (hist[cur.id] = hist[cur.id] || []).push({ s: score, t: e.questions.length, at: res.at, secs: secs });
    LS.set('pmx.hist', hist);
    LS.del('pmx.prog'); cur = null;
    go('#/result/' + res.id);
  }

  /* ---------- RESULT ---------- */
  function renderResult(id) {
    stopTimer(); clear(topRight);
    var e = examById(id), r = LS.get('pmx.last.' + id, null);
    if (!e || !r) return go('#/');
    document.title = 'Result \u2013 ' + e.title;
    clear(app);
    var pct = Math.round(r.score / r.total * 100), pass = pct >= settings.pass;
    var wrong = 0, none = 0;
    e.questions.forEach(function (q, i) { var a = r.answers[i]; if (a == null) none++; else if (a !== q.a) wrong++; });

    app.appendChild(h('div', { class: 'card score' }, [
      h('div', { class: 'muted', text: e.title + (r.auto ? ' \u00b7 time is up, auto-submitted' : '') }),
      h('div', { class: 'big', text: r.score + ' / ' + r.total }),
      h('div', {}, [h('span', { class: 'badge ' + (pass ? 'ok' : 'bad'), text: pct + '% \u00b7 ' + (pass ? 'PASS' : 'FAIL') + ' (pass mark ' + settings.pass + '%)' })]),
      h('div', { class: 'stats' }, [
        stat(r.score, 'Correct'), stat(wrong, 'Wrong'), stat(none, 'Unanswered'), stat(fmt(r.secs), 'Time taken')
      ]),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:16px' }, [
        h('button', { class: 'btn primary', text: '\u21bb Retake this exam', onclick: function () { LS.del('pmx.prog'); go('#/exam/' + id); } }),
        h('button', { class: 'btn', text: '\ud83c\udfb2 Random new exam', onclick: startRandom }),
        h('button', { class: 'btn', text: 'All exams', onclick: function () { go('#/'); } })
      ])
    ]));

    var filter = 'all';
    var tabs = h('div', { class: 'tabs' });
    var list = h('div');
    app.appendChild(h('h2', { text: 'Review: your answer vs the correct answer' }));
    app.appendChild(tabs); app.appendChild(list);

    function status(i) { var a = r.answers[i]; return a == null ? 'none' : a === e.questions[i].a ? 'ok' : 'wrong'; }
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
        card.appendChild(h('div', { class: 'qtext', style: 'margin-bottom:.6em', text: q.q }));
        q.o.forEach(function (t, k) {
          var cls = 'ropt', tag = '';
          if (k === q.a) { cls += ' correct'; tag = a === k ? 'Your answer \u2713 Correct' : 'Correct answer'; }
          else if (k === a) { cls += ' wrong'; tag = 'Your answer \u2717'; }
          card.appendChild(h('div', { class: cls }, [h('span', { class: 'k', text: q.l[k] }), h('span', { class: 't', text: t }), tag ? h('span', { class: 'tag', text: tag }) : null]));
        });
        if (a == null) card.appendChild(h('div', { class: 'muted', style: 'font-size:.85rem', text: 'You did not answer this question.' }));
        card.appendChild(h('div', { class: 'src', text: 'Source: ' + q.s }));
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
