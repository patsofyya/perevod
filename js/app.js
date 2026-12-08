/* Перевод: подготовка к двум экзаменам. Чистый JS, без сборки. */
(() => {
  'use strict';

  /* ================= утилиты ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return many; if (b > 1 && b < 5) return few; if (b === 1) return one; return many; };
  const IMG = n => `img/decor/${n}.webp`;
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
  const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const human = s => { const d = parseD(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const fmtDT = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtSec = s => `${Math.floor(Math.max(0, s) / 60)}:${pad(Math.max(0, Math.ceil(s)) % 60)}`;
  const TODAY_OVERRIDE = (() => { const q = new URLSearchParams(location.search).get('today'); return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : null; })();
  const today = () => TODAY_OVERRIDE || dstr(new Date());

  /* ================= экзамены и календарь ================= */
  const EXAMS = {
    'en-ru': { id: 'en-ru', date: '2026-12-15', eve: '2026-12-14', title: 'Английский → русский', short: 'EN → RU', to: 'ru', cls: 'ex-en' },
    'ru-en': { id: 'ru-en', date: '2026-12-22', eve: '2026-12-21', title: 'Русский → английский', short: 'RU → EN', to: 'en', cls: 'ex-ru' }
  };
  const EXAM_IDS = ['en-ru', 'ru-en'];
  const CAL_START = '2026-12-08', CAL_END = '2026-12-22';
  const DEFAULT_OFF = ['2026-12-08', '2026-12-10', '2026-12-19'];
  const EXAM_DAYS = [EXAMS['en-ru'].date, EXAMS['ru-en'].date];
  const isExamDay = d => EXAM_DAYS.includes(d);
  const priorityExam = (d = today()) => d <= EXAMS['en-ru'].date ? 'en-ru' : 'ru-en';

  /* ================= данные ================= */
  const TEXTS = window.TEXTS || [];
  const EXCERPTS = window.EXCERPTS || [];
  const TBY = new Map(TEXTS.map(t => [t.id, t]));
  const EBY = new Map(EXCERPTS.map(e => [e.id, e]));
  EXCERPTS.forEach(e => {
    const paras = [];
    e.sentencePairs.forEach(sp => { const last = paras[paras.length - 1]; if (last && last.p === sp.p) last.s.push(sp); else paras.push({ p: sp.p, h: sp.h, s: [sp] }); });
    e.paras = paras;
    e.original = paras.map(p => p.s.map(x => x.o).join(' ')).join('\n\n');
    const hasR = e.sentencePairs.some(x => x.r);
    e.reference = hasR ? paras.map(p => p.s.map(x => x.r || '').join(' ')).join('\n\n') : null;
  });
  TEXTS.forEach(t => {
    t.ex = t.excerpts.map(id => EBY.get(id));
    const paras = [];
    t.ex.filter(e => !e.isTitle).forEach(e => e.paras.forEach(p => { const last = paras[paras.length - 1]; if (last && last.p === p.p && last.e !== e.id) { last.o += ' ' + p.s.map(x => x.o).join(' '); last.r += ' ' + p.s.map(x => x.r || '').join(' '); } else paras.push({ p: p.p, e: e.id, h: p.h, o: p.s.map(x => x.o).join(' '), r: p.s.map(x => x.r || '').join(' ') }); }));
    t.paragraphs = paras;
  });
  const examExcerpts = ex => EXCERPTS.filter(e => e.exam === ex);
  const examTexts = ex => TEXTS.filter(t => t.exam === ex);

  // лексика: каждая запись приводится к паре en/ru; используется в обе стороны
  const LEX = [];
  TEXTS.forEach(t => (t.vocabulary || []).forEach((v, i) => {
    const en = t.exam === 'en-ru' ? v.term : v.translation;
    const ru = t.exam === 'en-ru' ? v.translation : v.term;
    LEX.push({ key: `${t.id}:${i}`, textId: t.id, en, ru, note: v.note || '' });
  }));

  /* ================= состояние ================= */
  const KEY = 'perevod-progress-v1';
  const fresh = () => ({ v: 1, createdAt: new Date().toISOString(), updatedAt: null, off: DEFAULT_OFF.slice(), ex: {}, drafts: {}, attempts: {}, fav: { ex: [], phrases: [] }, lex: { 'en-ru': {}, 'ru-en': {} }, days: {}, stickers: {}, stickersNew: {}, counts: { oral: 0, examMode: 0 }, settings: { mode: 'write', prep: 90, answer: 120, examMin: 8, examMode: 'write' }, lastTransfer: null });
  const validState = s => s && typeof s === 'object' && s.ex && typeof s.ex === 'object' && Array.isArray(s.off);
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (validState(s)) { const f = fresh(); return { ...f, ...s, settings: { ...f.settings, ...s.settings }, counts: { ...f.counts, ...s.counts }, fav: { ...f.fav, ...s.fav }, lex: { ...f.lex, ...s.lex } }; }
    } catch (e) { /* пусто */ }
    return fresh();
  }
  let st = load();
  function save() {
    st.updatedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { toast('Не удалось сохранить: в браузере мало места. Сделай экспорт.'); }
  }
  const xs = id => st.ex[id] || {};
  const passed = id => !!xs(id).r;
  const day = d => st.days[d] || (st.days[d] = { newEn: 0, newRu: 0, acts: 0 });

  /* ================= план ================= */
  const isOff = d => st.off.includes(d);
  const inCal = d => d >= CAL_START && d <= CAL_END;
  const isStudy = d => inCal(d) && !isOff(d);
  // учебные дни для новых отрывков (без выходных и без дня экзамена)
  const newDays = (from, to) => { const r = []; for (let d = from; d <= to; d = addDays(d, 1)) if (isStudy(d) && !isExamDay(d)) r.push(d); return r; };
  const nextStudy = (from, k) => { let d = from, n = 0; for (let i = 0; i < 40; i++) { d = addDays(d, 1); if (d > CAL_END) return null; if (isStudy(d)) { n++; if (n === k) return d; } } return null; };
  const remNew = ex => examExcerpts(ex).filter(e => !passed(e.id)).length;

  // сколько новых в день при заданном остатке
  function quotas(d, remEn, remRu) {
    if (!isStudy(d) || isExamDay(d) || d > CAL_END) return { en: 0, ru: 0 };
    if (d < EXAMS['en-ru'].date) {
      const n = newDays(d, EXAMS['en-ru'].eve).length || 1;
      const en = Math.ceil(remEn / n);
      const ru = remRu ? Math.min(remRu, Math.max(1, Math.round(en / 4))) : 0;
      return { en, ru };
    }
    const n = newDays(d, EXAMS['ru-en'].eve).length || 1;
    return { en: 0, ru: Math.ceil(remRu / n) };
  }
  const badPart = ex => examExcerpts(ex).filter(e => ['bad', 'part'].includes(xs(e.id).r));
  const hardest = (ex, n) => badPart(ex).sort((a, b) => (xs(a.id).r === 'bad' ? 0 : 1) - (xs(b.id).r === 'bad' ? 0 : 1) || (xs(a.id).lastDay || '').localeCompare(xs(b.id).lastDay || '')).slice(0, n).map(e => e.id);
  function dueIds(d) {
    const ids = new Set();
    EXAM_IDS.forEach(ex => {
      const E = EXAMS[ex];
      if (d > E.date) return;
      if (d === E.date) { hardest(ex, 6).forEach(id => ids.add(id)); return; }
      if (d === E.eve) badPart(ex).forEach(e => ids.add(e.id));
      examExcerpts(ex).forEach(e => { const s = xs(e.id); if (s.r && s.due && s.due <= d) ids.add(e.id); });
    });
    return [...ids];
  }
  // снимок в начале дня: остаток новых и список повторений фиксируются при первом открытии
  function ensureDay(d) {
    const D = day(d);
    if (!D.snap) { D.snap = { en: remNew('en-ru'), ru: remNew('ru-en'), rev: dueIds(d) }; save(); }
    return D;
  }
  function plan(d = today()) {
    const D = ensureDay(d);
    const q = quotas(d, D.snap.en, D.snap.ru);
    const off = isOff(d) || !inCal(d);
    const rev = off ? [] : D.snap.rev.filter(id => EBY.has(id));
    const revDone = rev.filter(id => xs(id).lastDay === d).length;
    const res = { d, off, qEn: q.en, qRu: q.ru, newEn: D.newEn, newRu: D.newRu, rev, revDone };
    res.total = q.en + q.ru + rev.length;
    res.done = Math.min(D.newEn, q.en) + Math.min(D.newRu, q.ru) + revDone;
    res.left = Math.max(0, res.total - res.done);
    res.complete = !off && res.total > 0 && res.left === 0;
    res.byExam = ex => {
      const r = rev.filter(id => EBY.get(id).exam === ex);
      const q1 = ex === 'en-ru' ? q.en : q.ru, n1 = ex === 'en-ru' ? D.newEn : D.newRu;
      const t = q1 + r.length, dn = Math.min(n1, q1) + r.filter(id => xs(id).lastDay === d).length;
      return { q: q1, newDone: n1, rev: r.length, total: t, done: dn };
    };
    return res;
  }
  // прогноз новых на будущие дни для календаря
  function projection() {
    const t = today(), p = plan(t);
    let en = Math.max(0, remNew('en-ru') - Math.max(0, p.qEn - p.newEn));
    let ru = Math.max(0, remNew('ru-en') - Math.max(0, p.qRu - p.newRu));
    const res = {};
    for (let d = addDays(t, 1); d <= CAL_END; d = addDays(d, 1)) {
      const q = quotas(d, en, ru); res[d] = q.en + q.ru; en -= q.en; ru -= q.ru;
    }
    return res;
  }
  function streak() {
    const t = today();
    const active = d => (st.days[d] && st.days[d].acts > 0);
    let n = 0, d = active(t) ? t : addDays(t, -1);
    for (let i = 0; i < 60; i++) {
      if (active(d)) n++;
      else if (!(isOff(d) || d < CAL_START)) break;
      if (d < '2026-11-01') break;
      d = addDays(d, -1);
    }
    return n;
  }
  const goodCount = () => EXCERPTS.filter(e => xs(e.id).best === 'good' || xs(e.id).r === 'good').length;

  /* ================= интервалы ================= */
  const RATE = { good: 'Хорошо', part: 'Частично', bad: 'Плохо' };
  function scheduleText(id, r) {
    const due = nextDue(id, r);
    if (r === 'bad') return 'вернётся через 2–3 отрывка';
    if (!due) return 'больше не повторяем';
    if (due === EXAMS[EBY.get(id).exam].date) return 'повторю утром в день экзамена';
    return `повторю ${human(due)}`;
  }
  function nextDue(id, r) {
    const t = today(), E = EXAMS[EBY.get(id).exam];
    if (r === 'bad') return t;
    const k = r === 'good' ? 3 : 1;
    let d = nextStudy(t, k);
    if (!d || d > E.eve) d = E.eve > t ? E.eve : null;
    if (r === 'part' && !d && t < E.date) d = E.date;
    if (r === 'good' && d === E.eve && t >= addDays(E.eve, -1)) d = null;
    return d;
  }

  /* ================= маршрутизация ================= */
  let R = { v: 'home' };
  function parseRoute() {
    const h = location.hash;
    if (h.startsWith('#p=')) return null;
    const [, v, a] = (h.replace(/^#\/?/, '') || 'home').match(/^([^/]*)\/?(.*)$/) || [];
    return { v: v || 'home', a: decodeURIComponent(a || '') };
  }
  function nav(v, a = '') { const h = `#/${v}${a ? '/' + encodeURIComponent(a) : ''}`; if (location.hash !== h) location.hash = h; else route(); }
  function route() {
    const r = parseRoute(); if (!r) return;
    stopTimers();
    if (r.v === 'excerpt' && !EBY.has(r.a)) r.v = 'home';
    if (r.v === 'text' && !TBY.has(r.a)) r.v = 'home';
    if ((r.v === 'exam' || r.v === 'lex' || r.v === 'eight') && !EXAMS[r.a]) r.v = 'home';
    if (r.v !== 'excerpt' && SS && !SS.done) { /* сессия на паузе: продолжится с «Начать занятие» */ }
    R = r;
    if (r.v === 'excerpt' && (!XV || XV.id !== r.a)) XV = newXV(r.a);
    if (r.v === 'lex' && (!LX || LX.dir !== r.a)) LX = newLX(r.a);
    render();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ================= отрисовка ================= */
  function render() {
    hideTip();
    ensureDay(today());
    const app = $('#app');
    document.body.dataset.view = R.v;
    if (R.v === 'exam') app.innerHTML = examHTML(R.a);
    else if (R.v === 'text') app.innerHTML = textHTML(R.a);
    else if (R.v === 'excerpt') app.innerHTML = excerptHTML();
    else if (R.v === 'lex') app.innerHTML = lexHTML();
    else if (R.v === 'eight') app.innerHTML = eightHTML(R.a);
    else if (R.v === 'album') app.innerHTML = albumHTML();
    else app.innerHTML = homeHTML();
    $('#keysHint').innerHTML = keysHint();
    afterRender();
  }
  function afterRender() {
    if (R.v === 'home') setTimeout(() => { const k = $('.cat-peek'); if (k) k.classList.add('show'); }, 300);
    if (R.v === 'excerpt') {
      const ta = $('#myText');
      if (ta && !XV.checked && matchMedia('(hover: hover)').matches) ta.focus({ preventScroll: true });
      if (XV.timer) startTicker();
      if (XV.oral && ['prep', 'answer'].includes(XV.oral.phase)) startTicker();
    }
    if (R.v === 'album') playStickers();
  }
  function keysHint() {
    const k = (key, t) => `<span><kbd>${key}</kbd> ${t}</span>`;
    if (R.v === 'excerpt') return XV && XV.checked ? [k('1', 'хорошо'), k('2', 'частично'), k('3', 'плохо'), k('Esc', 'назад')].join('') : [k('Ctrl + Enter', 'сверить'), k('Esc', 'назад')].join('');
    if (R.v === 'lex') return [k('Пробел', 'перевернуть'), k('1', 'знаю'), k('2', 'не знаю')].join('');
    if (R.v === 'eight') return k('Enter', 'встряхнуть шар');
    if (R.v === 'home' || R.v === 'exam') return k('Enter', 'начать занятие');
    return '';
  }
  const back = (v, a, label) => `<button class="back" data-nav="${v}" data-a="${esc(a || '')}">← ${esc(label)}</button>`;
  const daysLeft = ex => Math.max(0, daysBetween(today(), EXAMS[ex].date));
  const dots = ids => `<span class="dots">${ids.map(id => `<i class="dot ${xs(id).r || ''}"></i>`).join('')}</span>`;
  const examProgress = ex => { const all = examExcerpts(ex); const p = all.filter(e => passed(e.id)).length; const g = all.filter(e => xs(e.id).r === 'good').length; return { all: all.length, passed: p, good: g, pct: all.length ? Math.round(p / all.length * 100) : 0 }; };

  /* ================= главная ================= */
  function mascotText(p) {
    const t = today(), pe = priorityExam(t), dl = daysLeft(pe);
    if (t > CAL_END) return 'Оба экзамена позади. Горжусь тобой!';
    if (isExamDay(t)) return 'Сегодня экзамен. Ты готова! Только короткое повторение.';
    if (p.off) return 'Сегодня отдыхаем. Можно включить пластинку и ничего не учить.';
    if (p.complete) return 'Норма на сегодня выполнена! Можно отдыхать.';
    if (p.left && p.left <= 5) return `Ещё ${p.left} ${plural(p.left, 'отрывок', 'отрывка', 'отрывков')}: и на сегодня всё`;
    return pick([`До экзамена ${dl} ${plural(dl, 'день', 'дня', 'дней')}, успеваем`, 'Понемногу каждый день, и всё получится', 'Сначала повторения, потом новое']);
  }
  function examCard(ex, p) {
    const E = EXAMS[ex], pr = examProgress(ex), b = p.byExam(ex), dl = daysLeft(ex);
    const prio = priorityExam() === ex && today() <= CAL_END;
    const over = today() > E.date;
    return `<article class="card exam-card ${E.cls} ${prio ? 'prio' : ''}" data-nav="exam" data-a="${ex}" tabindex="0">
      <div class="ec-top"><div><div class="ec-title">${E.title}</div><div class="muted">${human(E.date)}</div></div>
        <img class="sticker bigben" src="${IMG('big-ben')}" alt=""></div>
      <div class="days"><b>${over ? '✓' : dl}</b><span>${over ? 'экзамен позади' : dl ? `${plural(dl, 'день', 'дня', 'дней')} до экзамена` : 'экзамен сегодня!'}</span></div>
      <div class="ec-line"><span>Пройдено отрывков</span><b>${pr.passed} / ${pr.all}</b></div>
      <div class="bar"><i style="width:${pr.pct}%"></i></div>
      <div class="ec-line small"><span>Норма сегодня</span><b>${b.total ? `${b.done} / ${b.total}` : 'нет'}</b></div>
      ${prio && !p.off ? `<div class="plan-box"><div class="plan-t">План на сегодня</div>
        <ul>${p.qEn ? `<li>новых EN → RU: <b>${Math.min(p.newEn, p.qEn)} / ${p.qEn}</b></li>` : ''}${p.qRu ? `<li>новых RU → EN: <b>${Math.min(p.newRu, p.qRu)} / ${p.qRu}</b></li>` : ''}${p.rev.length ? `<li>повторений: <b>${p.revDone} / ${p.rev.length}</b></li>` : ''}${!p.total ? '<li>сегодня ничего не нужно</li>' : ''}</ul>
        ${p.total ? `<div class="bar thin"><i style="width:${Math.round(p.done / p.total * 100)}%"></i></div>` : ''}
        ${today() === E.eve ? '<p class="small">Накануне экзамена: повторяем все «плохие» и «частичные».</p>' : ''}${isExamDay(today()) ? '<p class="small">День экзамена: только короткое повторение утром.</p>' : ''}</div>`
      : prio && p.off ? '<div class="plan-box off"><img src="' + IMG('vinyl') + '" alt=""> Сегодня выходной: норма 0</div>' : ''}
    </article>`;
  }
  function calendarHTML() {
    const t = today(), proj = projection();
    const start = t < CAL_START ? CAL_START : t > CAL_END ? CAL_START : t;
    const cells = [];
    for (let d = start; d <= CAL_END; d = addDays(d, 1)) {
      const D = st.days[d]; const dt = parseD(d);
      let cls = 'cday', icon = '', label = '';
      if (d === t) cls += ' today';
      if (isExamDay(d)) { cls += ' exam'; icon = `<img src="${IMG('heart')}" alt="">`; label = d === EXAMS['en-ru'].date ? 'EN → RU' : 'RU → EN'; }
      else if (isOff(d)) { cls += ' off'; icon = `<img src="${IMG('vinyl')}" alt="">`; label = 'отдыхаю'; }
      else if (D && D.complete) { cls += ' done'; icon = `<img src="${IMG('star')}" alt="">`; label = 'готово'; }
      else { icon = `<span class="cnum">${d === t ? plan(t).total : '≈' + (proj[d] || 0)}</span>`; label = d === t ? 'сегодня' : 'новых'; }
      const can = !isExamDay(d) && d >= t;
      cells.push(`<button class="${cls}" ${can ? `data-toggle-off="${d}" title="${isOff(d) ? 'Сделать учебным' : 'Сделать выходным'}"` : 'disabled'}><span class="wd">${WD[dt.getDay()]}</span><span class="dn">${dt.getDate()}</span><span class="ci">${icon}</span><span class="cl">${label}</span></button>`);
    }
    return `<div class="card cal-card"><div class="cal-head"><h3>Календарь до 22 декабря</h3><span class="muted small">Нажми на день, чтобы сделать его выходным или учебным. План пересчитается сам.</span></div>
      <div class="calendar">${cells.join('')}</div></div>`;
  }
  function jarHTML() {
    const g = goodCount(), total = EXCERPTS.length || 1;
    const lvl = Math.min(1, g / total);
    const top = 40, bottom = 196, h = (bottom - top) * lvl;
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const stars = [];
    const n = Math.min(g, 90);
    for (let i = 0; i < n; i++) { const y = bottom - 8 - rnd() * Math.max(4, h - 12); const x = 34 + rnd() * 92; stars.push(`<use href="#jstar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${rnd() < .5 ? '#2E4FA3' : '#7FB3E6'}" transform="rotate(${Math.round(rnd() * 60 - 30)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`); }
    return `<div class="card jar-card"><h3>Банка звёзд</h3>
      <svg class="jar" viewBox="0 0 160 210" role="img" aria-label="Звёзд: ${g}">
        <defs><symbol id="jstar" viewBox="-6 -6 12 12" width="12" height="12" overflow="visible"><path d="M0-6 1.8-1.9 6-1.9 2.6.8 3.7 5 0 2.6-3.7 5-2.6.8-6-1.9-1.8-1.9Z" transform="translate(-6 -6)"/></symbol>
          <clipPath id="jarClip"><path d="M30 44 Q24 50 24 64 L24 186 Q24 200 40 200 L120 200 Q136 200 136 186 L136 64 Q136 50 130 44 Z"/></clipPath></defs>
        <rect x="44" y="18" width="72" height="20" rx="6" fill="#DCE6F7" stroke="#2E4FA3" stroke-width="2"/>
        <g clip-path="url(#jarClip)"><rect x="20" y="${bottom - h + 4}" width="120" height="${h + 10}" fill="#EEF3FC"/>${stars.join('')}</g>
        <path d="M30 44 Q24 50 24 64 L24 186 Q24 200 40 200 L120 200 Q136 200 136 186 L136 64 Q136 50 130 44 Z" fill="rgba(220,230,247,.25)" stroke="#2E4FA3" stroke-width="2.5"/>
        <path d="M36 70 Q34 120 38 170" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/>
      </svg>
      <p class="jar-num"><b>${g}</b> ${plural(g, 'звезда', 'звезды', 'звёзд')}</p><p class="muted small">Звезда за каждый отрывок с оценкой «Хорошо».</p></div>`;
  }
  function homeHTML() {
    const p = plan(), s = streak();
    const lastTr = st.lastTransfer ? `${st.lastTransfer.dir === 'in' ? 'Загружен с другого устройства' : 'Ссылка создана'}: ${fmtDT(st.lastTransfer.at)}` : '';
    const startLabel = p.off ? 'Позаниматься в выходной' : p.complete ? 'Ещё немного сверх плана' : p.done ? 'Продолжить занятие' : 'Начать занятие';
    return `<section class="home">
      <div class="deco d1"><img src="${IMG('lily')}" alt=""></div><div class="deco d2"><img src="${IMG('star-glitter')}" alt=""></div>
      <div class="deco d3"><img src="${IMG('orchid')}" alt=""></div><div class="deco d4"><img src="${IMG('heart')}" alt=""></div>
      <div class="hello"><div class="muted">${WD[parseD(today()).getDay()]}, ${human(today())}</div><h1>Готовимся к <em>двум</em> экзаменам</h1></div>
      <div class="exam-cards">${examCard('en-ru', p)}${examCard('ru-en', p)}</div>
      <div class="start-row">
        <button class="btn btn-primary btn-start shine" data-act="start">${startLabel}<small>${p.left && !p.off ? `осталось ${p.left} ${plural(p.left, 'отрывок', 'отрывка', 'отрывков')} · сначала повторения` : 'Enter'}</small></button>
        <div class="cat-peek" aria-hidden="true"><div class="bubble">${esc(mascotText(p))}</div><img src="${IMG('cat')}" alt=""></div>
      </div>
      <div class="home-grid">
        ${calendarHTML()}
        <div class="side-col">
          <div class="card streak-card"><img class="sticker" src="${IMG('evil-eye')}" alt=""><div><b>${s}</b> ${plural(s, 'день', 'дня', 'дней')} подряд<div class="muted small">Оберег серии. Выходные её не сбрасывают.</div></div></div>
          ${jarHTML()}
        </div>
      </div>
      <p class="muted small center">${esc(lastTr)}</p>
    </section>`;
  }

  /* ================= экран экзамена ================= */
  function examHTML(ex) {
    const E = EXAMS[ex], p = plan(), b = p.byExam(ex), pr = examProgress(ex), dl = daysLeft(ex);
    const lexN = LEX.length;
    const favs = st.fav.ex.filter(id => EBY.get(id) && EBY.get(id).exam === ex);
    const phrases = st.fav.phrases.filter(f => EBY.get(f.id) && EBY.get(f.id).exam === ex);
    return `<section class="exam-page ${E.cls}">
      ${back('home', '', 'Главная')}
      <div class="card exam-head">
        <div class="eh-main"><div><h1>${E.title}</h1><div class="muted">экзамен ${human(E.date)}</div></div>
          <div class="days"><b>${dl}</b><span>${plural(dl, 'день', 'дня', 'дней')}</span></div><img class="sticker bigben" src="${IMG('big-ben')}" alt=""></div>
        <div class="eh-stats">
          <div><span>Пройдено</span><b>${pr.passed} / ${pr.all}</b><div class="bar"><i style="width:${pr.pct}%"></i></div></div>
          <div><span>Норма сегодня</span><b>${b.total ? `${b.done} / ${b.total}` : 'нет'}</b><div class="bar"><i style="width:${b.total ? Math.round(b.done / b.total * 100) : 0}%"></i></div></div>
          <div><span>Оценки</span><b class="rates"><i class="good">${pr.good}</i><i class="part">${examExcerpts(ex).filter(e => xs(e.id).r === 'part').length}</i><i class="bad">${examExcerpts(ex).filter(e => xs(e.id).r === 'bad').length}</i></b></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary shine" data-act="start" data-exam="${ex}">Начать занятие</button>
          <button class="btn btn-soft" data-nav="eight" data-a="${ex}"><img src="${IMG('8ball')}" alt="">Как на экзамене</button>
          <button class="btn btn-soft" data-nav="lex" data-a="${ex}">Лексика${lexN ? ` · ${lexN}` : ''}</button>
        </div>
      </div>
      <h2 class="sec-title">Тексты <span class="muted">${examTexts(ex).length}</span></h2>
      <div class="text-list">${examTexts(ex).map(t => `<button class="card text-row" data-nav="text" data-a="${t.id}">
        <div class="tr-main"><b>${esc(t.title)}</b><span class="muted small">${esc([t.source, t.date].filter(Boolean).join(' · '))} · ${t.ex.length} ${plural(t.ex.length, 'отрывок', 'отрывка', 'отрывков')}${t.hasReference ? '' : ' · без эталона'}</span></div>
        ${dots(t.excerpts)}</button>`).join('')}</div>
      ${favs.length || phrases.length ? `<h2 class="sec-title"><img class="sticker xs" src="${IMG('heart')}" alt=""> Избранное</h2>
        <div class="card fav-card">${favs.map(id => { const e = EBY.get(id); return `<button class="fav-row" data-nav="excerpt" data-a="${id}"><b>${esc(TBY.get(e.textId).title)}</b><span class="muted small">отрывок ${e.order || 'заголовок'}: ${esc(e.original.slice(0, 90))}…</span></button>`; }).join('')}
          ${phrases.map(f => `<div class="phrase"><span>«${esc(f.text)}»</span><button class="link" data-nav="excerpt" data-a="${f.id}">к отрывку</button><button class="icon-btn sm" data-unphrase="${esc(f.at)}" title="Убрать">✕</button></div>`).join('')}</div>` : ''}
    </section>`;
  }

  /* ================= страница текста ================= */
  let fullText = false;
  function textHTML(id) {
    const t = TBY.get(id);
    return `<section class="text-page ${EXAMS[t.exam].cls}">
      ${back('exam', t.exam, EXAMS[t.exam].title)}
      <div class="card"><div class="muted small">${esc([t.source, t.date, `${t.collection}, текст ${t.num}`].filter(Boolean).join(' · '))}</div>
        <h1 class="t-title">${esc(t.title)}</h1>${t.titleTranslation ? `<p class="muted t-tr">${esc(t.titleTranslation)}</p>` : ''}
        ${!t.hasReference ? '<p class="note">Для этого текста нет разбора с эталонным переводом: сверка покажет только лексику, оценку ставишь сама.</p>' : ''}
        <div class="btn-row"><button class="btn btn-soft" data-act="full">${fullText ? 'Список отрывков' : 'Весь текст'}</button></div></div>
      ${fullText ? `<div class="card full"><div class="cols"><div><h3>Оригинал</h3><div class="srcText" lang="${t.exam === 'en-ru' ? 'en' : 'ru'}"><p class="ttl">${esc(t.title)}</p>${t.paragraphs.map(p => `<p class="${p.h ? 'h' : ''}">${esc(p.o)}</p>`).join('')}</div></div>
          <div><h3>Эталон</h3><div class="srcText" lang="${EXAMS[t.exam].to}">${t.hasReference ? `<p class="ttl">${esc(t.titleTranslation || '')}</p>${t.paragraphs.map(p => `<p class="${p.h ? 'h' : ''}">${esc(p.r)}</p>`).join('')}` : '<p class="muted">Эталона нет.</p>'}</div></div></div></div>`
        : `<div class="ex-list">${t.ex.map(e => { const s = xs(e.id); return `<button class="card ex-row" data-nav="excerpt" data-a="${e.id}">
          <i class="dot ${s.r || ''}"></i><div><b>${e.isTitle ? 'Заголовок' : `Отрывок ${e.order}`}</b> <span class="muted small">${e.wordCount} ${plural(e.wordCount, 'слово', 'слова', 'слов')}${s.r ? ' · ' + RATE[s.r].toLowerCase() : ''}${st.fav.ex.includes(e.id) ? ' · ♥' : ''}</span>
          <p class="ex-prev">${esc(e.original.split(/\s+/).slice(0, 22).join(' '))}${e.wordCount > 22 ? '…' : ''}</p></div></button>`; }).join('')}</div>`}
    </section>`;
  }

  /* ================= экран отрывка ================= */
  let XV = null;
  const newXV = id => ({ id, checked: false, hi: null, oral: null, timer: null });
  const vocabFor = e => (TBY.get(e.textId).vocabulary || []);
  function highlight(text, vocab) {
    if (!vocab.length) return esc(text);
    const terms = vocab.map((v, i) => ({ i, t: v.term.replace(/\s*\(.*?\)\s*/g, ' ').trim() })).filter(x => x.t.length > 2).sort((a, b) => b.t.length - a.t.length);
    const marks = [];
    const low = text.toLowerCase();
    terms.forEach(x => {
      const k = x.t.toLowerCase(); let from = 0, pos;
      while ((pos = low.indexOf(k, from)) >= 0) { const end = pos + k.length; if (!marks.some(m => pos < m.end && end > m.start)) marks.push({ start: pos, end, i: x.i }); from = end; }
    });
    marks.sort((a, b) => a.start - b.start);
    let out = '', last = 0;
    marks.forEach(m => { out += esc(text.slice(last, m.start)) + `<span class="vh" data-v="${m.i}" tabindex="0">${esc(text.slice(m.start, m.end))}</span>`; last = m.end; });
    return out + esc(text.slice(last));
  }
  function origHTML(e, clickable) {
    const voc = vocabFor(e);
    let si = 0;
    return e.paras.map(p => `<p class="${p.h ? 'h' : ''}">${p.s.map(sp => { const i = si++; return `<span class="sent ${clickable ? 'click' : ''} ${XV.hi === i ? 'hi' : ''}" data-si="${i}">${highlight(sp.o, voc)}</span>`; }).join(' ')}</p>`).join('');
  }
  function refHTML(e) {
    let si = 0;
    return e.paras.map(p => `<p class="${p.h ? 'h' : ''}">${p.s.map(sp => { const i = si++; return `<span class="sent ${XV.hi === i ? 'hi' : ''}" data-ri="${i}">${esc(sp.r || '')}</span>`; }).join(' ')}</p>`).join('');
  }
  function sessionBar() {
    if (!SS || SS.done || R.v !== 'excerpt' || SS.queue[SS.pos]?.id !== XV.id) return '';
    const left = SS.queue.length - SS.pos;
    return `<div class="sess-bar"><span>Занятие: ${SS.pos + 1} / ${SS.queue.length}</span><div class="bar thin"><i style="width:${Math.round(SS.pos / SS.queue.length * 100)}%"></i></div><span class="muted small">${SS.queue[SS.pos].kind === 'rev' ? 'повторение' : 'новый'} · ещё ${left - 1}</span><button class="link" data-act="end-session">завершить</button></div>`;
  }
  function excerptHTML() {
    const e = EBY.get(XV.id), t = TBY.get(e.textId), E = EXAMS[e.exam], s = xs(e.id);
    const mode = st.settings.mode;
    const to = E.to;
    const att = st.attempts[e.id] || [];
    const isFav = st.fav.ex.includes(e.id);
    const voc = vocabFor(e);
    const timer = XV.timer ? `<div class="exam-timer ${XV.timer.left < 60 ? 'warn' : ''}"><img src="${IMG('8ball')}" alt=""> Как на экзамене · <b id="tLeft">${fmtSec(XV.timer.left)}</b></div>` : '';
    let work;
    if (mode === 'oral') work = oralHTML(e);
    else work = `<label class="lbl" for="myText">Мой перевод <span class="muted small">${to === 'ru' ? 'на русский' : 'на английский'} · сохраняется сам</span></label>
      <textarea id="myText" class="my-text" lang="${to}" spellcheck="true" ${XV.checked ? 'readonly' : ''} placeholder="${to === 'ru' ? 'Перевод на русский…' : 'Translation into English…'}">${esc(st.drafts[e.id] || '')}</textarea>`;
    const checkBtn = !XV.checked ? (mode === 'oral' && (!XV.oral || XV.oral.phase !== 'done') ? '' : `<button class="btn btn-primary btn-big" data-act="check">Сверить <small>Ctrl + Enter</small></button>`) : '';
    const compare = XV.checked ? `<div class="card compare">
        <div class="cols">
          <div><h3>${mode === 'oral' ? 'Моя запись' : 'Мой перевод'}</h3>${mode === 'oral' ? recList(e.id) : `<div class="mine fav-zone" lang="${to}">${esc(st.drafts[e.id] || '').replace(/\n/g, '<br>') || '<span class="muted">пусто</span>'}</div>`}</div>
          <div><h3>Эталон</h3>${e.reference ? `<div class="ref fav-zone" lang="${to}">${refHTML(e)}</div><p class="muted small">Нажми на предложение оригинала: подсвечу его перевод.</p>` : `<p class="muted">Эталона для этого текста нет.</p>${voc.length ? '' : '<p class="muted small">Лексики к тексту тоже нет: оцени перевод сама.</p>'}`}</div>
        </div>
        ${voc.length ? `<details class="voc" ${e.reference ? '' : 'open'}><summary>Лексика текста (${voc.length})</summary><ul>${voc.map(v => `<li><b>${esc(v.term)}</b> — ${esc(v.translation)}${v.note ? `<span class="muted small"> · ${esc(v.note)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
        <div class="rate-row">${['good', 'part', 'bad'].map((r, i) => `<button class="btn rate ${r}" data-rate="${r}"><span>${RATE[r]}</span><small><kbd>${i + 1}</kbd>${esc(scheduleText(e.id, r))}</small></button>`).join('')}</div>
      </div>` : '';
    return `<section class="excerpt-page ${E.cls}">
      <div class="ex-top">${back('text', t.id, 'К тексту')}
        <div class="seg">${[['write', 'Письменно'], ['oral', 'Устно']].map(([m, l]) => `<button class="seg-btn ${mode === m ? 'on' : ''}" data-mode="${m}">${m === 'oral' ? `<img src="${IMG('headphones')}" alt="">` : ''}${l}</button>`).join('')}</div>
        <button class="fav-btn ${isFav ? 'on' : ''}" data-act="fav" title="В избранное (если выделить фразу, сохранится она)"><img src="${IMG('heart')}" alt=""><span>${isFav ? 'В избранном' : 'В избранное'}</span></button>
      </div>
      ${sessionBar()}${timer}
      <div class="card orig-card">
        <div class="muted small">${esc(t.title)} · ${e.isTitle ? 'заголовок' : `отрывок ${e.order} из ${t.ex.length - 1}`} · ${e.wordCount} ${plural(e.wordCount, 'слово', 'слова', 'слов')}${s.r ? ` · последняя оценка: <span class="rt ${s.r}">${RATE[s.r].toLowerCase()}</span>` : ''}</div>
        <div class="orig fav-zone" lang="${e.exam === 'en-ru' ? 'en' : 'ru'}">${origHTML(e, XV.checked && !!e.reference)}</div>
      </div>
      ${XV.checked ? '' : `<div class="card work-card">${work}</div>`}
      <div class="act-bar">${checkBtn}</div>
      ${compare}
      ${att.length ? `<details class="card attempts"><summary>Прошлые попытки (${att.length})</summary>${att.slice().reverse().map(a => `<div class="att"><div class="muted small">${fmtDT(a.at)} · ${a.mode === 'oral' ? 'устно' : 'письменно'} · <span class="rt ${a.rating}">${RATE[a.rating].toLowerCase()}</span></div>${a.text ? `<p>${esc(a.text).replace(/\n/g, '<br>')}</p>` : ''}</div>`).join('')}</details>` : ''}
    </section>`;
  }

  /* ---------- устный режим ---------- */
  const REC = {}; // записи живут до перезагрузки страницы
  let mediaRec = null, recChunks = [], tick = null;
  function recList(id) {
    const r = REC[id] || [];
    return r.length ? r.map((u, i) => `<div class="rec"><span class="muted small">запись ${i + 1}</span><audio controls src="${u}"></audio></div>`).join('') : '<p class="muted small">Записи нет (микрофон не включился или запись не велась).</p>';
  }
  function oralHTML(e) {
    const o = XV.oral;
    const sel = (k, opts) => `<select class="select sm" data-setting="${k}">${opts.map(([v, l]) => `<option value="${v}" ${st.settings[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    if (!o || o.phase === 'idle') return `<div class="oral"><img class="sticker sm" src="${IMG('headphones')}" alt="">
      <div><p><b>Устный перевод.</b> Сначала подготовка, потом ответ вслух. Голос запишется, потом его можно прослушать.</p>
      <div class="set-row"><span>Подготовка</span>${sel('prep', [[60, '1 мин'], [90, '1,5 мин'], [120, '2 мин'], [0, 'без подготовки']])}<span>Ответ</span>${sel('answer', [[60, '1 мин'], [90, '1,5 мин'], [120, '2 мин'], [180, '3 мин']])}</div>
      <button class="btn btn-primary" data-act="oral-start">Начать</button></div></div>`;
    if (o.phase === 'prep') return `<div class="oral live"><div class="big-timer" id="oTimer">${fmtSec(o.left)}</div><p>Подготовка: прочитай и продумай перевод.</p><button class="btn btn-soft" data-act="oral-answer">Готова отвечать</button></div>`;
    if (o.phase === 'answer') return `<div class="oral live rec-on"><div class="big-timer" id="oTimer">${fmtSec(o.left)}</div><p>${o.recording ? '<span class="rec-dot"></span> Идёт запись. Переводи вслух.' : 'Переводи вслух (микрофон недоступен, запись не ведётся).'}</p><button class="btn btn-primary" data-act="oral-stop">Закончить</button></div>`;
    return `<div class="oral"><div><p><b>Готово.</b> Прослушай себя и сверь с эталоном.</p>${recList(e.id)}<button class="btn btn-soft" data-act="oral-start">Ещё раз</button></div></div>`;
  }
  async function oralStart() {
    XV.oral = { phase: st.settings.prep ? 'prep' : 'answer', left: st.settings.prep || st.settings.answer };
    if (XV.oral.phase === 'answer') await startRec();
    render();
  }
  async function oralAnswer() {
    XV.oral = { phase: 'answer', left: +st.settings.answer };
    await startRec();
    render();
  }
  async function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { XV.oral.recording = false; return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recChunks = [];
      mediaRec = new MediaRecorder(stream);
      const id = XV.id;
      mediaRec.ondataavailable = ev => { if (ev.data.size) recChunks.push(ev.data); };
      mediaRec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (recChunks.length) { (REC[id] = REC[id] || []).push(URL.createObjectURL(new Blob(recChunks, { type: mediaRec.mimeType || 'audio/webm' }))); }
        mediaRec = null;
        if (R.v === 'excerpt' && XV.id === id) render();
      };
      mediaRec.start();
      XV.oral.recording = true;
    } catch (err) { XV.oral.recording = false; toast('Микрофон недоступен: запись не ведётся'); }
  }
  function oralStop() {
    if (!XV.oral) return;
    XV.oral.phase = 'done';
    if (mediaRec && mediaRec.state !== 'inactive') mediaRec.stop(); else render();
  }
  function startTicker() {
    clearInterval(tick);
    let lastT = Date.now();
    tick = setInterval(() => {
      const now = Date.now(), dt = (now - lastT) / 1000; lastT = now;
      if (R.v !== 'excerpt') { clearInterval(tick); return; }
      if (XV.timer && !XV.checked) { XV.timer.left -= dt; const el = $('#tLeft'); if (el) { el.textContent = fmtSec(XV.timer.left); el.parentElement.classList.toggle('warn', XV.timer.left < 60); } if (XV.timer.left <= 0 && !XV.timer.rang) { XV.timer.rang = true; toast('Время вышло'); } }
      const o = XV.oral;
      if (o && ['prep', 'answer'].includes(o.phase)) {
        o.left -= dt; const el = $('#oTimer'); if (el) el.textContent = fmtSec(o.left);
        if (o.left <= 0) { if (o.phase === 'prep') oralAnswer(); else oralStop(); }
      }
    }, 250);
  }
  function stopTimers() { clearInterval(tick); if (mediaRec && mediaRec.state !== 'inactive') { try { mediaRec.stop(); } catch (e) { /* */ } } }

  /* ---------- сверка и оценка ---------- */
  function check() {
    if (XV.checked) return;
    if (st.settings.mode === 'write') { const ta = $('#myText'); if (ta) st.drafts[XV.id] = ta.value; }
    else if (!XV.oral || XV.oral.phase !== 'done') return;
    XV.checked = true;
    save(); render();
    const c = $('.compare'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function rate(r) {
    if (!XV || !XV.checked) return;
    const e = EBY.get(XV.id), t = today(), s = st.ex[e.id] || (st.ex[e.id] = { n: 0 });
    const D = ensureDay(t);
    const first = !s.r;
    const mode = st.settings.mode;
    s.due = nextDue(e.id, r);
    s.r = r; s.n = (s.n || 0) + 1; s.lastDay = t; s.lastAt = new Date().toISOString();
    if (r === 'good') s.best = 'good';
    if (first) { s.firstDay = t; if (e.exam === 'en-ru') D.newEn++; else D.newRu++; }
    D.acts++;
    (st.attempts[e.id] = st.attempts[e.id] || []).push({ at: s.lastAt, rating: r, mode, text: mode === 'write' ? (st.drafts[e.id] || '') : '' });
    delete st.drafts[e.id];
    if (mode === 'oral') st.counts.oral++;
    save();
    checkNorm();
    checkStickers();
    toast(r === 'good' ? 'Хорошо! +1 звезда в банку' : r === 'part' ? 'Частично: повторим' : 'Плохо: вернётся через 2–3 отрывка', r === 'good' ? 'star' : null);
    if (SS && !SS.done && SS.queue[SS.pos] && SS.queue[SS.pos].id === e.id) {
      if (r === 'bad') SS.queue.splice(Math.min(SS.queue.length, SS.pos + 1 + rand(2, 3)), 0, { id: e.id, kind: 'rev' });
      sessNext();
    } else { XV = newXV(e.id); nav('text', e.textId); }
  }
  function toggleFav() {
    const sel = window.getSelection();
    const txt = sel && sel.toString().trim();
    if (txt && sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest('.fav-zone')) {
      st.fav.phrases.push({ id: XV.id, text: txt.slice(0, 400), at: new Date().toISOString() });
      sel.removeAllRanges(); save(); toast('Формулировка в избранном', 'heart'); return;
    }
    const i = st.fav.ex.indexOf(XV.id);
    if (i >= 0) st.fav.ex.splice(i, 1); else st.fav.ex.push(XV.id);
    save(); checkStickers();
    const b = $('.fav-btn'); if (b) { b.classList.toggle('on', i < 0); b.querySelector('span').textContent = i < 0 ? 'В избранном' : 'В избранное'; }
    toast(i < 0 ? 'Отрывок в избранном' : 'Убрано из избранного', i < 0 ? 'heart' : null);
  }

  /* ================= занятие ================= */
  let SS = null;
  function startSession(exFilter) {
    const t = today(), p = plan(t);
    const ok = e => !exFilter || e.exam === exFilter;
    const pe = priorityExam(t);
    let rev = p.rev.filter(id => xs(id).lastDay !== t && ok(EBY.get(id)));
    rev.sort((a, b) => (EBY.get(a).exam === pe ? 0 : 1) - (EBY.get(b).exam === pe ? 0 : 1));
    const fresh = ex => examExcerpts(ex).filter(e => !passed(e.id));
    let news = [];
    const needEn = Math.max(0, p.qEn - p.newEn), needRu = Math.max(0, p.qRu - p.newRu);
    if (!exFilter || exFilter === 'en-ru') news.push(...fresh('en-ru').slice(0, needEn));
    if (!exFilter || exFilter === 'ru-en') news.push(...fresh('ru-en').slice(0, needRu));
    news = news.map(e => e.id);
    if (!rev.length && !news.length) {
      // сверх плана: ещё 5 новых или старые «плохие»
      const ex = exFilter || (t > EXAMS['en-ru'].date ? 'ru-en' : pe);
      news = fresh(ex).slice(0, 5).map(e => e.id);
      if (!news.length) rev = badPart(ex).map(e => e.id).slice(0, 5);
      if (!news.length && !rev.length) { toast('Все отрывки пройдены и нечего повторять. Попробуй «Как на экзамене»!'); return; }
      toast(news.length ? 'План выполнен. Берём ещё немного сверх плана' : 'Повторим слабые отрывки');
    }
    SS = { queue: [...rev.map(id => ({ id, kind: 'rev' })), ...news.map(id => ({ id, kind: 'new' }))], pos: 0, done: false, exam: exFilter || null };
    XV = newXV(SS.queue[0].id);
    nav('excerpt', SS.queue[0].id);
  }
  function sessNext() {
    SS.pos++;
    if (SS.pos >= SS.queue.length) { SS.done = true; XV = null; toast('Занятие закончено!', 'star'); nav(SS.exam ? 'exam' : 'home', SS.exam || ''); return; }
    XV = newXV(SS.queue[SS.pos].id);
    nav('excerpt', SS.queue[SS.pos].id);
  }
  function checkNorm() {
    const t = today(), p = plan(t), D = day(t);
    if (p.complete && !D.complete) { D.complete = true; save(); celebrate(); checkStickers(); }
  }

  /* ================= «Как на экзамене» ================= */
  function eightHTML(ex) {
    const E = EXAMS[ex];
    const m = st.settings.examMode;
    return `<section class="eight-page ${E.cls}">${back('exam', ex, E.title)}
      <div class="card eight-card">
        <h1>Как на экзамене</h1>
        <p class="muted">Шар выберет отрывок, который ты ещё не проходила (или давно не видела), и запустит таймер.</p>
        <button class="ball" data-act="shake" aria-label="Встряхнуть шар"><img src="${IMG('8ball')}" alt=""></button>
        <div class="set-row center"><div class="seg">${[['write', 'Письменно'], ['oral', 'Устно']].map(([v, l]) => `<button class="seg-btn ${m === v ? 'on' : ''}" data-emode="${v}">${l}</button>`).join('')}</div>
          ${m === 'write' ? `<select class="select sm" data-setting="examMin">${[5, 8, 10, 15].map(v => `<option value="${v}" ${+st.settings.examMin === v ? 'selected' : ''}>${v} мин на отрывок</option>`).join('')}</select>` : '<span class="muted small">подготовка и ответ: как в настройках устного режима</span>'}</div>
        <button class="btn btn-primary btn-big shine" data-act="shake">Встряхнуть шар <small>Enter</small></button>
        <p class="muted small">Было раз: ${st.counts.examMode}</p>
      </div></section>`;
  }
  function shake(ex) {
    const ball = $('.ball'); if (!ball || ball.classList.contains('shaking')) return;
    ball.classList.add('shaking');
    setTimeout(() => {
      const all = examExcerpts(ex).filter(e => !e.isTitle);
      const fresh = all.filter(e => !passed(e.id));
      const pool = fresh.length ? fresh : all.slice().sort((a, b) => (xs(a.id).lastAt || '').localeCompare(xs(b.id).lastAt || '')).slice(0, Math.max(5, Math.ceil(all.length / 4)));
      const e = pick(pool);
      st.counts.examMode++; st.settings.mode = st.settings.examMode; save(); checkStickers();
      SS = null;
      XV = newXV(e.id);
      if (st.settings.examMode === 'write') XV.timer = { left: st.settings.examMin * 60 };
      nav('excerpt', e.id);
    }, 1100);
  }

  /* ================= лексика ================= */
  let LX = null;
  const newLX = dir => ({ dir, text: '', hard: false, queue: null, pos: 0, flipped: false, right: 0, wrong: 0 });
  const lexState = (dir, key) => st.lex[dir][key] || {};
  const lexLearned = (dir, key) => lexState(dir, key).last === 'k';
  function lexPool() {
    return LEX.filter(x => (!LX.text || x.textId === LX.text) && (!LX.hard || (lexState(LX.dir, x.key).wrong || 0) > 0));
  }
  function lexHTML() {
    const dir = LX.dir, E = EXAMS[dir];
    const head = `${back('exam', dir, E.title)}<div class="card lex-head"><h1>Лексика · ${E.short}</h1>
      <p class="muted">${dir === 'en-ru' ? 'Показываю английский, вспоминаешь русский.' : 'Показываю русский, вспоминаешь английский.'} Термины из текстов обоих экзаменов.</p>`;
    if (!LEX.length) return `<section class="lex-page ${E.cls}">${head}<div class="empty"><img class="sticker sm" src="${IMG('cat')}" alt=""><p>Лексики пока нет: она берётся из списков Vocabulary в файлах-разборах. Когда разборы добавятся, карточки появятся здесь.</p></div></div></section>`;
    const learned = LEX.filter(x => lexLearned(dir, x.key)).length;
    const textsWith = TEXTS.filter(t => (t.vocabulary || []).length);
    if (!LX.queue || LX.pos >= LX.queue.length) {
      const pool = lexPool();
      return `<section class="lex-page ${E.cls}">${head}
        <div class="ec-line"><span>Выучено</span><b>${learned} / ${LEX.length}</b></div><div class="bar"><i style="width:${Math.round(learned / LEX.length * 100)}%"></i></div>
        <div class="set-row"><select class="select" data-lextext><option value="">Все тексты</option>${textsWith.map(t => `<option value="${t.id}" ${LX.text === t.id ? 'selected' : ''}>${esc(t.title.slice(0, 70))}</option>`).join('')}</select>
          <button class="chip ${LX.hard ? 'on' : ''}" data-act="lex-hard">Только трудные</button></div>
        ${LX.queue ? `<p class="done-line">Готово: «знаю» ${LX.right}, «не знаю» ${LX.wrong}.</p>` : ''}
        <button class="btn btn-primary btn-big" data-act="lex-start" ${pool.length ? '' : 'disabled'}>${pool.length ? `Начать: ${Math.min(20, pool.length)} ${plural(Math.min(20, pool.length), 'карточка', 'карточки', 'карточек')}` : 'Нет карточек'}</button></div></section>`;
    }
    const it = LX.queue[LX.pos], x = LEX.find(l => l.key === it.key);
    const front = dir === 'en-ru' ? x.en : x.ru, backT = dir === 'en-ru' ? x.ru : x.en;
    return `<section class="lex-page ${E.cls}">${back('exam', dir, E.title)}
      <div class="sess-bar"><span>${LX.pos + 1} / ${LX.queue.length}</span><div class="bar thin"><i style="width:${Math.round(LX.pos / LX.queue.length * 100)}%"></i></div><button class="link" data-act="lex-stop">закончить</button></div>
      <div class="flip ${LX.flipped ? 'is-flipped' : ''}" data-act="lex-flip"><div class="flip-inner">
        <div class="face front card"><span class="tag">${dir === 'en-ru' ? 'EN' : 'RU'}</span><div class="lex-word" lang="${dir === 'en-ru' ? 'en' : 'ru'}">${esc(front)}</div><p class="muted small">${esc(TBY.get(x.textId).title.slice(0, 80))}</p><p class="tap">нажми или пробел</p></div>
        <div class="face back card"><div class="lex-word sm" lang="${dir === 'en-ru' ? 'en' : 'ru'}">${esc(front)}</div><div class="lex-word ans" lang="${E.to}">${esc(backT)}</div>${x.note ? `<p class="muted">${esc(x.note)}</p>` : ''}</div>
      </div></div>
      <div class="rate-row two">${LX.flipped ? `<button class="btn rate good" data-act="lex-yes"><span>Знаю</span><small><kbd>1</kbd></small></button><button class="btn rate bad" data-act="lex-no"><span>Не знаю</span><small><kbd>2</kbd> вернётся через 2–3 карточки</small></button>` : '<button class="btn btn-primary btn-big" data-act="lex-flip">Показать перевод <small>Пробел</small></button>'}</div>
    </section>`;
  }
  function lexStart() { const pool = shuffle(lexPool().slice()).slice(0, 20); LX.queue = pool.map(x => ({ key: x.key })); LX.pos = 0; LX.flipped = false; LX.right = 0; LX.wrong = 0; render(); }
  function lexAnswer(known) {
    if (!LX.queue || !LX.flipped) return;
    const it = LX.queue[LX.pos];
    const s = st.lex[LX.dir][it.key] || (st.lex[LX.dir][it.key] = { right: 0, wrong: 0 });
    if (known) { s.right++; LX.right++; } else { s.wrong++; LX.wrong++; LX.queue.splice(Math.min(LX.queue.length, LX.pos + 1 + rand(2, 3)), 0, { key: it.key }); }
    s.last = known ? 'k' : 'u';
    day(today()).acts++;
    save(); checkStickers();
    LX.pos++; LX.flipped = false; render();
  }

  /* ================= альбом наклеек ================= */
  const STICKERS = [
    { id: 'star', img: 'star', title: 'Первая звезда', hint: 'Выполни дневную норму' },
    { id: 'star-glitter', img: 'star-glitter', title: 'Блеск', hint: '3 нормы подряд' },
    { id: 'evil-eye', img: 'evil-eye', title: 'Оберег', hint: 'Серия 5 дней' },
    { id: 'heart', img: 'heart', title: 'Любимое', hint: '10 отрывков в «Избранном»' },
    { id: 'vinyl', img: 'vinyl', title: 'Пластинка', hint: '10 устных переводов' },
    { id: 'headphones', img: 'headphones', title: 'В наушниках', hint: '25 устных переводов' },
    { id: '8ball', img: '8ball', title: 'Шар судьбы', hint: '5 раз «Как на экзамене»' },
    { id: 'lily', img: 'lily', title: 'Лилия', hint: 'Пройдены все отрывки EN → RU' },
    { id: 'orchid', img: 'orchid', title: 'Орхидея', hint: 'Пройдены все отрывки RU → EN' },
    { id: 'big-ben', img: 'big-ben', title: 'Биг-Бен', hint: 'Вся лексика EN → RU выучена' },
    { id: 'cat', img: 'cat', title: 'Котик', hint: 'Вся лексика RU → EN выучена' },
    { id: 'winner', img: 'winner', title: 'The winner takes it all', hint: 'Оба экзамена полностью готовы', big: true }
  ];
  function normsInRow() {
    let best = 0, cur = 0;
    for (let d = CAL_START; d <= CAL_END; d = addDays(d, 1)) {
      if (isOff(d)) continue;
      if (st.days[d] && st.days[d].complete) { cur++; best = Math.max(best, cur); } else if (d < today()) cur = 0;
    }
    return best;
  }
  function checkStickers() {
    const got = [];
    const give = (id, cond) => { if (cond && !st.stickers[id]) { st.stickers[id] = new Date().toISOString(); st.stickersNew[id] = true; got.push(id); } };
    const allPassed = ex => examExcerpts(ex).length > 0 && examExcerpts(ex).every(e => passed(e.id));
    const lexDone = dir => LEX.length > 0 && LEX.every(x => lexLearned(dir, x.key));
    give('star', Object.values(st.days).some(D => D.complete));
    give('star-glitter', normsInRow() >= 3);
    give('evil-eye', streak() >= 5);
    give('heart', st.fav.ex.length >= 10);
    give('vinyl', st.counts.oral >= 10);
    give('headphones', st.counts.oral >= 25);
    give('8ball', st.counts.examMode >= 5);
    give('lily', allPassed('en-ru'));
    give('orchid', allPassed('ru-en'));
    give('big-ben', lexDone('en-ru'));
    give('cat', lexDone('ru-en'));
    give('winner', allPassed('en-ru') && allPassed('ru-en') && !EXCERPTS.some(e => xs(e.id).r === 'bad') && (!LEX.length || (lexDone('en-ru') && lexDone('ru-en'))));
    if (got.length) { save(); got.forEach((id, i) => setTimeout(() => stickerToast(STICKERS.find(s => s.id === id)), 600 + i * 900)); }
  }
  function albumHTML() {
    const n = STICKERS.filter(s => st.stickers[s.id]).length;
    const cell = s => { const on = !!st.stickers[s.id]; return `<div class="slot ${on ? 'on' : ''} ${s.big ? 'big' : ''} ${st.stickersNew[s.id] ? 'fresh' : ''}" data-st="${s.id}">
      <div class="slot-img"><img src="${IMG(s.img)}" alt=""></div><b>${esc(s.title)}</b><span class="muted small">${on ? 'приклеена ' + fmtDT(st.stickers[s.id]) : esc(s.hint)}</span></div>`; };
    const small = STICKERS.filter(s => !s.big), win = STICKERS.find(s => s.big);
    return `<section class="album-page">${back('home', '', 'Главная')}
      <div class="album card"><h1>Мой альбом</h1><p class="muted">Наклеек: ${n} из ${STICKERS.length}</p>
        <div class="album-grid">${small.slice(0, 4).map(cell).join('')}${small.slice(4, 6).map(cell).join('')}${cell(win)}${small.slice(6, 8).map(cell).join('')}${small.slice(8).map(cell).join('')}</div></div></section>`;
  }
  function playStickers() {
    const fresh = Object.keys(st.stickersNew || {});
    if (!fresh.length) return;
    fresh.forEach((id, i) => { const el = $(`.slot[data-st="${id}"]`); if (el) setTimeout(() => el.classList.add('stick'), 300 + i * 500); });
    st.stickersNew = {}; save();
  }

  /* ================= праздник, тосты, подсказки ================= */
  function celebrate() {
    const el = document.createElement('div');
    el.className = 'celebrate';
    const stars = Array.from({ length: 34 }, () => `<i style="left:${Math.random() * 100}%;animation-delay:${(Math.random() * 2.4).toFixed(2)}s;animation-duration:${(3.5 + Math.random() * 2.5).toFixed(2)}s;transform:scale(${(.6 + Math.random() * .9).toFixed(2)})"><svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z" fill="${Math.random() < .5 ? '#7FB3E6' : '#2E4FA3'}"/></svg></i>`).join('');
    el.innerHTML = `<div class="fall">${stars}</div><div class="cele-box"><img src="${IMG('cats-dance')}" alt=""><p>Норма на сегодня выполнена!</p></div>`;
    el.addEventListener('click', () => el.remove());
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 5200);
    setTimeout(() => el.remove(), 6000);
  }
  function toast(text, img) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${img ? `<img src="${IMG(img)}" alt="">` : ''}<span>${esc(text)}</span>`;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3100);
  }
  function stickerToast(s) {
    const el = document.createElement('div');
    el.className = 'toast sticker-toast';
    el.innerHTML = `<img src="${IMG(s.img)}" alt=""><div><small>Новая наклейка в альбоме</small><b>${esc(s.title)}</b></div>`;
    el.addEventListener('click', () => nav('album'));
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 4700);
  }
  const tip = () => $('#tooltip');
  function hideTip() { tip().classList.add('hidden'); }
  function showTip(el) {
    const e = EBY.get(XV.id), v = vocabFor(e)[+el.dataset.v];
    if (!v) return;
    const t = tip();
    t.innerHTML = `<b>${esc(v.term)}</b><span>${esc(v.translation)}</span>${v.note ? `<em>${esc(v.note)}</em>` : ''}`;
    t.classList.remove('hidden');
    const r = el.getBoundingClientRect(), tw = t.offsetWidth;
    let x = r.left + r.width / 2 - tw / 2 + scrollX;
    x = Math.max(8 + scrollX, Math.min(x, scrollX + document.documentElement.clientWidth - tw - 8));
    t.style.left = x + 'px'; t.style.top = (r.bottom + scrollY + 8) + 'px';
  }

  /* ================= модалки ================= */
  function openModal(html) { $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); }
  function closeModal() { $('#modal').classList.add('hidden'); }
  const modalOpen = () => !$('#modal').classList.contains('hidden');
  function menuModal() {
    openModal(`<button class="icon-btn modal-x" data-close>✕</button><h2>Прогресс</h2>
      <p class="muted small">Сохраняется в этом браузере после каждого действия, включая черновики.${st.lastTransfer ? '<br>' + (st.lastTransfer.dir === 'in' ? 'Загружен с другого устройства: ' : 'Последняя ссылка: ') + fmtDT(st.lastTransfer.at) : ''}</p>
      <div class="menu-list">
        <button class="btn btn-primary" data-act="share">Перенести на другое устройство</button>
        <button class="btn btn-soft" data-act="export">Экспорт (файл со всей историей)</button>
        <button class="btn btn-soft" data-act="import">Импорт из файла</button>
        <button class="btn btn-soft danger" data-act="reset">Сбросить прогресс</button>
      </div>`);
  }

  /* ================= перенос прогресса ================= */
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function pack(str) {
    const bytes = new TextEncoder().encode(str);
    if ('CompressionStream' in window) {
      try { const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(new Uint8Array(await new Response(cs).arrayBuffer())); } catch (e) { /* без сжатия */ }
    }
    return 'u' + b64u(bytes);
  }
  async function unpack(data) {
    const kind = data[0], bytes = unb64u(data.slice(1));
    if (kind === 'z') {
      if (!('DecompressionStream' in window)) throw new Error('браузер не умеет распаковывать ссылку');
      const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new TextDecoder().decode(await new Response(ds).arrayBuffer());
    }
    if (kind === 'u') return new TextDecoder().decode(bytes);
    throw new Error('неизвестный формат');
  }
  const payload = state => ({ app: 'perevod', v: 1, savedAt: st.updatedAt || new Date().toISOString(), state });
  const LINK_MAX = 12000;
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok;
    }
  }
  async function shareLink() {
    st.lastTransfer = { at: new Date().toISOString(), dir: 'out' }; save();
    const base = `${location.origin}${location.pathname}#p=`;
    let url = base + await pack(JSON.stringify(payload(st))), cut = '';
    if (url.length > LINK_MAX) { url = base + await pack(JSON.stringify(payload({ ...st, attempts: {}, partial: 'attempts' }))); cut = 'Ссылка получилась бы слишком длинной, поэтому история прошлых попыток в неё не вошла (оценки, черновики и всё остальное перенесутся). Полную историю переносит «Экспорт».'; }
    if (url.length > LINK_MAX) { url = base + await pack(JSON.stringify(payload({ ...st, attempts: {}, drafts: {}, partial: 'attempts,drafts' }))); cut = 'Ссылка получилась бы слишком длинной, поэтому без истории попыток и без черновиков. Всё остальное перенесётся. Полную копию даёт «Экспорт».'; }
    const ok = await copyText(url);
    openModal(`<button class="icon-btn modal-x" data-close>✕</button><img class="sticker sm" src="${IMG('star-glitter')}" alt="">
      <h2>Ссылка с прогрессом</h2><p class="muted">${ok ? 'Ссылка скопирована.' : 'Скопируй ссылку вручную.'} Открой её на другом устройстве: сайт предложит загрузить прогресс от ${fmtDT(st.updatedAt)}.</p>
      ${cut ? `<div class="warn">${cut}</div>` : ''}
      <textarea class="link-box" readonly rows="3">${esc(url)}</textarea>
      <div class="btn-row center"><button class="btn btn-primary" data-act="copy-link">Скопировать ещё раз</button>${navigator.share ? '<button class="btn btn-soft" data-act="native-share">Отправить…</button>' : ''}</div>`);
    shareLink.url = url;
  }
  function askImport(p, source) {
    if (!p || p.app !== 'perevod' || !validState(p.state)) { toast('Не получилось прочитать прогресс'); return; }
    const localHas = Object.keys(st.ex).length > 0 || Object.keys(st.drafts).length > 0;
    const newer = localHas && st.updatedAt && p.savedAt && new Date(st.updatedAt) > new Date(p.savedAt);
    const n = Object.keys(p.state.ex).length;
    openModal(`<img class="sticker sm" src="${IMG('cat')}" alt=""><h2>Загрузить прогресс от ${fmtDT(p.savedAt)}?</h2>
      <p class="muted">${source}: пройдено отрывков ${n}. Прогресс на этом устройстве будет заменён.</p>
      ${p.state.partial ? `<div class="warn">В ссылке нет ${p.state.partial.includes('drafts') ? 'истории попыток и черновиков' : 'истории попыток'}: ${localHas ? 'здешние попытки сохраню' : 'их можно перенести через экспорт'}.</div>` : ''}
      ${newer ? `<div class="warn">Внимание: на этом устройстве прогресс новее (изменён ${fmtDT(st.updatedAt)}). Если загрузить, более новые данные пропадут.</div>` : ''}
      <div class="btn-row center"><button class="btn btn-primary" data-act="import-yes">Загрузить</button><button class="btn btn-soft" data-close>Отмена</button></div>`);
    askImport.pending = p;
  }
  function doImport() {
    const p = askImport.pending; if (!p) return;
    const f = fresh(), keepAtt = st.attempts, keepDr = st.drafts;
    st = { ...f, ...p.state, settings: { ...f.settings, ...p.state.settings }, counts: { ...f.counts, ...p.state.counts }, fav: { ...f.fav, ...p.state.fav }, lex: { ...f.lex, ...p.state.lex } };
    if (p.state.partial) { if (p.state.partial.includes('attempts')) st.attempts = keepAtt || {}; if (p.state.partial.includes('drafts')) st.drafts = keepDr || {}; delete st.partial; }
    st.lastTransfer = { at: new Date().toISOString(), dir: 'in', from: p.savedAt };
    save(); askImport.pending = null; closeModal(); SS = null; XV = null;
    nav('home'); toast('Прогресс загружен', 'star');
  }
  async function checkHashImport() {
    if (!location.hash.startsWith('#p=')) return false;
    const data = location.hash.slice(3);
    history.replaceState(null, '', location.pathname + location.search + '#/home');
    route();
    try { askImport(JSON.parse(await unpack(data)), 'Ссылка'); } catch (e) { toast('Ссылка повреждена или неполная: ' + e.message); }
    return true;
  }
  function exportFile() {
    const blob = new Blob([JSON.stringify(payload(st), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `perevod-progress-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importFile() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then(t => askImport(JSON.parse(t), 'Файл')).catch(() => toast('Файл не похож на прогресс')); };
    inp.click();
  }

  /* ================= события ================= */
  let draftT = null;
  document.addEventListener('input', e => {
    if (e.target.id === 'myText') { clearTimeout(draftT); const v = e.target.value; draftT = setTimeout(() => { st.drafts[XV.id] = v; if (v) day(today()); save(); }, 350); }
  });
  document.addEventListener('change', e => {
    const s = e.target.closest('[data-setting]');
    if (s) { st.settings[s.dataset.setting] = +s.value; save(); return; }
    if (e.target.matches('[data-lextext]')) { LX.text = e.target.value; render(); }
  });
  document.addEventListener('click', e => {
    const t = e.target;
    const vh = t.closest('.vh'); if (vh) { e.stopPropagation(); showTip(vh); return; }
    if (!t.closest('#tooltip')) hideTip();
    if (t.closest('[data-close]')) { closeModal(); return; }
    const sent = t.closest('.sent.click'); if (sent) { XV.hi = XV.hi === +sent.dataset.si ? null : +sent.dataset.si; $$('.sent').forEach(x => x.classList.toggle('hi', +(x.dataset.si ?? x.dataset.ri) === XV.hi)); const r = $(`.ref [data-ri="${XV.hi}"]`); if (r && innerWidth < 760) r.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const off = t.closest('[data-toggle-off]');
    if (off) { const d = off.dataset.toggleOff; const i = st.off.indexOf(d); if (i >= 0) st.off.splice(i, 1); else st.off.push(d); save(); render(); toast(i >= 0 ? `${human(d)}: учебный день` : `${human(d)}: выходной, отдыхаю`, i >= 0 ? null : 'vinyl'); return; }
    const n = t.closest('[data-nav]'); if (n && !t.closest('button:not([data-nav])')) { closeModal(); if (n.dataset.nav === 'text') fullText = false; nav(n.dataset.nav, n.dataset.a || ''); return; }
    const md = t.closest('[data-mode]'); if (md) { st.settings.mode = md.dataset.mode; save(); XV.checked = false; render(); return; }
    const em = t.closest('[data-emode]'); if (em) { st.settings.examMode = em.dataset.emode; save(); render(); return; }
    const rt = t.closest('[data-rate]'); if (rt) { rate(rt.dataset.rate); return; }
    const up = t.closest('[data-unphrase]'); if (up) { st.fav.phrases = st.fav.phrases.filter(f => f.at !== up.dataset.unphrase); save(); render(); return; }
    const a = t.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'start') startSession(a.dataset.exam || null);
    else if (act === 'menu') menuModal();
    else if (act === 'check') check();
    else if (act === 'fav') toggleFav();
    else if (act === 'full') { fullText = !fullText; render(); }
    else if (act === 'end-session') { SS.done = true; nav('home'); }
    else if (act === 'oral-start') oralStart();
    else if (act === 'oral-answer') oralAnswer();
    else if (act === 'oral-stop') oralStop();
    else if (act === 'shake') shake(R.a);
    else if (act === 'lex-start') lexStart();
    else if (act === 'lex-hard') { LX.hard = !LX.hard; render(); }
    else if (act === 'lex-flip') { if (LX.flipped && t.closest('.flip')) return; LX.flipped = !LX.flipped; $('.flip')?.classList.toggle('is-flipped', LX.flipped); render(); }
    else if (act === 'lex-yes') lexAnswer(true);
    else if (act === 'lex-no') lexAnswer(false);
    else if (act === 'lex-stop') { LX.queue = null; render(); }
    else if (act === 'share') shareLink();
    else if (act === 'copy-link') copyText(shareLink.url).then(ok => toast(ok ? 'Скопировано' : 'Не удалось скопировать'));
    else if (act === 'native-share') navigator.share({ title: 'Перевод: мой прогресс', url: shareLink.url }).catch(() => {});
    else if (act === 'export') exportFile();
    else if (act === 'import') importFile();
    else if (act === 'import-yes') doImport();
    else if (act === 'reset') openModal(`<h2>Сбросить прогресс?</h2><p class="muted">Оценки, переводы, выходные и наклейки вернутся к началу. Это нельзя отменить. Можно сначала сделать «Экспорт».</p><div class="btn-row center"><button class="btn rate bad" data-act="reset-yes">Да, сбросить</button><button class="btn btn-soft" data-close>Отмена</button></div>`);
    else if (act === 'reset-yes') { st = fresh(); save(); SS = null; XV = null; LX = null; closeModal(); nav('home'); toast('Прогресс сброшен'); }
  });
  document.addEventListener('keydown', e => {
    const k = e.key;
    if (modalOpen()) { if (k === 'Escape') closeModal(); else if (k === 'Enter' && $('[data-act="import-yes"]')) doImport(); return; }
    if (R.v === 'excerpt' && k === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); check(); return; }
    if (e.target.matches('input, textarea, select')) { if (k === 'Escape') e.target.blur(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') hideTip();
    if (R.v === 'excerpt') {
      if (XV.checked && ['1', '2', '3'].includes(k)) rate(['good', 'part', 'bad'][+k - 1]);
      else if (k === 'Escape') nav('text', EBY.get(XV.id).textId);
      return;
    }
    if (R.v === 'lex' && LX && LX.queue && LX.pos < LX.queue.length) {
      if (k === ' ') { e.preventDefault(); LX.flipped = !LX.flipped; render(); }
      else if (k === '1') lexAnswer(true); else if (k === '2') lexAnswer(false);
      return;
    }
    if (R.v === 'eight' && k === 'Enter') { e.preventDefault(); shake(R.a); return; }
    if ((R.v === 'home' || R.v === 'exam') && k === 'Enter' && !e.target.closest('button, a, [tabindex]')) { e.preventDefault(); startSession(R.v === 'exam' ? R.a : null); }
    if (k === 'Escape' && R.v !== 'home') history.back();
  });
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#p=')) checkHashImport(); else route(); });
  window.addEventListener('resize', hideTip);
  window.addEventListener('beforeunload', () => { const ta = $('#myText'); if (ta && XV) { st.drafts[XV.id] = ta.value; save(); } });

  // для автотестов
  window.__pv = { get st() { return st; }, get SS() { return SS; }, get XV() { return XV; }, plan, projection, quotas, dueIds, nextDue, startSession, rate, check, pack, unpack, nav, render, checkStickers, EXCERPTS, TEXTS, LEX, streak };

  (async () => {
    if (!(await checkHashImport())) { if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/home'); route(); }
    checkStickers();
  })();
})();
