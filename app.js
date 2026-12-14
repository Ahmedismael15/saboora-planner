/* سبورة بلانر — خطة فيديوهات قناة سبورة */
(function () {
  'use strict';

  const STAGES = ['فكرة', 'سكريبت', 'تصوير', 'مونتاج', 'ثامبنيل', 'نشر'];
  const PUBLISHED = STAGES.length - 1;
  const CHECKLIST = ['العنوان', 'الوصف', 'الوسوم', 'الثامبنيل', 'الشورتس', 'النشر'];
  const STUCK_DAYS = 7;
  const STORE_KEY = 'saboora-planner-v1';
  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const DAY = 86400000;

  /* ---------------- helpers ---------------- */
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nf = (n) => Number(n || 0).toLocaleString('en-US');

  function isoDay(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function monthKey(d) { return isoDay(d || new Date()).slice(0, 7); }
  function parseDay(s) { const p = String(s || '').split('-'); return new Date(+p[0] || 1970, (+p[1] || 1) - 1, +p[2] || 1); }
  function daysSince(s) { if (!s) return null; return Math.round((parseDay(isoDay()).getTime() - parseDay(s).getTime()) / DAY); }
  function monthLabel(mk) { const p = String(mk).split('-'); return AR_MONTHS[(+p[1] || 1) - 1] + ' ' + p[0]; }
  function shiftMonth(mk, n) { const p = mk.split('-'); return monthKey(new Date(+p[0], (+p[1] || 1) - 1 + n, 1)); }
  function fmtDay(s) { if (!s) return '—'; const p = parseDay(s); return p.getDate() + ' ' + AR_MONTHS[p.getMonth()]; }
  function dayWord(n) {
    if (n == null) return '—';
    if (n <= 0) return 'أقل من يوم';
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومين';
    if (n <= 10) return n + ' أيام';
    return n + ' يوم';
  }

  const MONEY_TARGET_DEFAULT = 1000000;
  const WEEK_HOURS_DEFAULT = 5;

  /* ---------------- money + study defaults ---------------- */
  function defaultMoney() {
    return {
      entries: [],
      target: MONEY_TARGET_DEFAULT,
      saved: 0,
      catsIn: ['شغل الصيدلية', 'شغل الميديكال ريب', 'يوتيوب', 'حاجة تانية'],
      catsOut: ['مواصلات', 'أكل', 'بيت', 'كورسات', 'تليفون وإنترنت', 'حاجة تانية']
    };
  }

  function defaultStudyTracks() {
    const reps = [];
    for (let i = 1; i <= 8; i++) reps.push({ id: 'reps-w' + i, title: 'أسبوع ' + i, done: false, doneAt: null });
    return [
      { id: 'tot', name: 'ToT — الأكاديمية البحرية', note: 'بينتهي فبراير ٢٠٢٧', modules: [] },
      { id: 'reps', name: 'دبلومة ريبسولوجي (ماركتنج)', note: '٨ أسابيع على منصة ريبسولوجي', modules: reps }
    ];
  }

  function cleanCats(list, fallback) {
    const out = (Array.isArray(list) ? list : []).map((c) => String(c || '').trim()).filter(Boolean);
    const uniq = out.filter((c, i) => out.indexOf(c) === i);
    return uniq.length ? uniq : fallback.slice();
  }

  function num(v, dflt) {
    const n = Number(v);
    return isFinite(n) ? n : dflt;
  }

  /* ---------------- state ---------------- */
  function blank() {
    return {
      version: 2,
      videos: [],
      ideas: [],
      subs: [],
      money: defaultMoney(),
      study: { weeklyHours: WEEK_HOURS_DEFAULT, sessions: [], tracks: defaultStudyTracks() },
      settings: { longTarget: 2, shortTarget: 4, subGoal: 1000 }
    };
  }

  function normalize(s) {
    const b = blank();
    if (!s || typeof s !== 'object') return b;
    const st = (s.settings && typeof s.settings === 'object') ? s.settings : {};
    const videos = (Array.isArray(s.videos) ? s.videos : []).filter((v) => v && typeof v === 'object').map((v) => {
      const stage = Math.max(0, Math.min(PUBLISHED, parseInt(v.stage, 10) || 0));
      return {
        id: v.id || uid(),
        title: String(v.title || 'فيديو'),
        type: v.type === 'short' ? 'short' : 'long',
        stage: stage,
        month: /^\d{4}-\d{2}$/.test(v.month) ? v.month : monthKey(),
        createdAt: v.createdAt || isoDay(),
        stageAt: v.stageAt || v.createdAt || isoDay(),
        publishedAt: v.publishedAt || null,
        check: (v.check && typeof v.check === 'object') ? v.check : {}
      };
    });
    const ideas = (Array.isArray(s.ideas) ? s.ideas : []).filter((i) => i && typeof i === 'object').map((i) => ({
      id: i.id || uid(), text: String(i.text || '').trim(), createdAt: i.createdAt || isoDay()
    })).filter((i) => i.text);
    const subs = (Array.isArray(s.subs) ? s.subs : []).filter((x) => x && typeof x === 'object').map((x) => ({
      id: x.id || uid(), count: Math.max(0, parseInt(x.count, 10) || 0), at: x.at || new Date().toISOString()
    })).sort((a, b) => (a.at < b.at ? -1 : 1));
    const dm = defaultMoney();
    const m = (s.money && typeof s.money === 'object') ? s.money : {};
    const entries = (Array.isArray(m.entries) ? m.entries : []).filter((e) => e && typeof e === 'object').map((e) => ({
      id: e.id || uid(),
      kind: e.kind === 'in' ? 'in' : 'out',
      amount: Math.round(Math.max(0, num(e.amount, 0)) * 100) / 100,
      cat: String(e.cat || '').trim() || 'حاجة تانية',
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : isoDay(),
      note: String(e.note || '').trim(),
      createdAt: e.createdAt || e.date || isoDay()
    })).filter((e) => e.amount > 0);
    entries.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : (a.date < b.date ? 1 : -1)));
    const money = {
      entries: entries,
      target: Math.max(1, Math.round(num(m.target, dm.target))),
      saved: Math.max(0, Math.round(num(m.saved, 0))),
      catsIn: cleanCats(m.catsIn, dm.catsIn),
      catsOut: cleanCats(m.catsOut, dm.catsOut)
    };

    const st2 = (s.study && typeof s.study === 'object') ? s.study : {};
    const rawTracks = (Array.isArray(st2.tracks) && st2.tracks.length) ? st2.tracks : defaultStudyTracks();
    const tracks = rawTracks.filter((t) => t && typeof t === 'object').map((t) => ({
      id: t.id || uid(),
      name: String(t.name || 'مسار').trim() || 'مسار',
      note: String(t.note || '').trim(),
      modules: (Array.isArray(t.modules) ? t.modules : []).filter((x) => x && typeof x === 'object').map((x) => ({
        id: x.id || uid(),
        title: String(x.title || '').trim(),
        done: !!x.done,
        doneAt: x.doneAt || null
      })).filter((x) => x.title)
    }));
    const sessions = (Array.isArray(st2.sessions) ? st2.sessions : []).filter((x) => x && typeof x === 'object').map((x) => ({
      id: x.id || uid(),
      date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : isoDay(),
      minutes: Math.max(0, Math.round(num(x.minutes, 0))),
      track: String(x.track || '')
    })).filter((x) => x.minutes > 0);
    const study = {
      weeklyHours: Math.max(0.5, num(st2.weeklyHours, WEEK_HOURS_DEFAULT)),
      sessions: sessions,
      tracks: tracks
    };

    return {
      version: 2,
      videos: videos,
      ideas: ideas,
      subs: subs,
      money: money,
      study: study,
      settings: {
        longTarget: Math.max(1, parseInt(st.longTarget, 10) || 2),
        shortTarget: Math.max(1, parseInt(st.shortTarget, 10) || 4),
        subGoal: Math.max(1, parseInt(st.subGoal, 10) || 1000)
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blank();
      return normalize(JSON.parse(raw));
    } catch (e) { return blank(); }
  }

  let state = load();
  let view = 'home';
  let planMonth = monthKey();
  let openId = null;
  let sheetKind = null;
  let draftType = 'long';
  let toastTimer = null;
  let moneyKind = 'out';
  let moneyCat = '';
  let moneyAmount = '';
  let moneyNote = '';
  let moneyDate = isoDay();
  let sessionTrack = '';
  let editKind = 'out';
  let editCat = '';

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { toast('مش قادر أحفظ على الجهاز'); }
  }

  /* ---------------- derived numbers ---------------- */
  const monthVideos = (mk) => state.videos.filter((v) => v.month === mk);
  const isDone = (v) => v.stage === PUBLISHED;
  const daysInStage = (v) => { const d = daysSince(v.stageAt); return d == null ? 0 : d; };
  const isStuck = (v) => (!isDone(v) && daysInStage(v) >= STUCK_DAYS);

  function countsFor(mk) {
    const vs = monthVideos(mk);
    const long = vs.filter((v) => v.type === 'long');
    const short = vs.filter((v) => v.type === 'short');
    return {
      longPlanned: long.length, longDone: long.filter(isDone).length,
      shortPlanned: short.length, shortDone: short.filter(isDone).length,
      total: vs.length, done: vs.filter(isDone).length
    };
  }

  const stuckVideos = () => state.videos.filter(isStuck);

  function stageBuckets() {
    const out = STAGES.map(() => ({ count: 0, stuck: 0 }));
    state.videos.forEach((v) => {
      if (isDone(v)) return;
      out[v.stage].count++;
      if (isStuck(v)) out[v.stage].stuck++;
    });
    return out;
  }

  function lastUploadDay() {
    let best = null;
    state.videos.forEach((v) => { if (isDone(v) && v.publishedAt && (!best || v.publishedAt > best)) best = v.publishedAt; });
    return best;
  }

  function subStats() {
    const s = state.subs;
    if (!s.length) return null;
    const latest = s[s.length - 1];
    const prev = s.length > 1 ? s[s.length - 2] : null;
    const delta = prev ? latest.count - prev.count : null;
    let rate = null;
    if (s.length >= 2) {
      const spanDays = (new Date(latest.at).getTime() - new Date(s[0].at).getTime()) / DAY;
      if (spanDays >= 0.5) rate = (latest.count - s[0].count) / (spanDays / 7);
    }
    const goal = state.settings.subGoal;
    let weeks = null;
    if (latest.count >= goal) weeks = 0;
    else if (rate != null && rate > 0) weeks = Math.ceil((goal - latest.count) / rate);
    return { latest, prev, delta, rate, weeks, goal, first: s[0] };
  }

  function checkCount(v) { return CHECKLIST.filter((_, i) => !!v.check[i]).length; }

  /* ---------------- money numbers ---------------- */
  const egp = (n) => nf(Math.round(n));
  const moneyKindCats = (kind) => (kind === 'in' ? state.money.catsIn : state.money.catsOut);

  function monthMoney(mk) {
    let inn = 0, out = 0;
    state.money.entries.forEach((e) => {
      if (e.date.slice(0, 7) !== mk) return;
      if (e.kind === 'in') inn += e.amount; else out += e.amount;
    });
    return { in: inn, out: out, left: inn - out };
  }

  function moneyStats() {
    const mk = monthKey();
    const cur = monthMoney(mk);
    const by = {};
    state.money.entries.forEach((e) => {
      const k = e.date.slice(0, 7);
      by[k] = by[k] || { in: 0, out: 0 };
      if (e.kind === 'in') by[k].in += e.amount; else by[k].out += e.amount;
    });
    const keys = Object.keys(by).sort().reverse().slice(0, 3);
    let rate = null;
    if (keys.length) rate = Math.round(keys.reduce((a, k) => a + (by[k].in - by[k].out), 0) / keys.length);
    const target = state.money.target;
    const saved = state.money.saved;
    const left = Math.max(0, target - saved);
    let months = null;
    if (saved >= target) months = 0;
    else if (rate != null && rate > 0) months = Math.ceil(left / rate);
    return { cur: cur, rate: rate, target: target, saved: saved, left: left, months: months, pct: target ? (saved / target) * 100 : 0 };
  }

  /* ---------------- study numbers ---------------- */
  function weekStartDate(d) {
    const x = new Date(d || new Date());
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 1) % 7)); /* الأسبوع يبدأ السبت */
    return x;
  }
  const weekKey = (d) => isoDay(weekStartDate(d));

  function hoursNum(h) {
    const v = Math.round(h * 10) / 10;
    return v % 1 === 0 ? nf(v) : v.toFixed(1);
  }

  function studyStats() {
    const ws = weekKey();
    const minutes = state.study.sessions.filter((s) => weekKey(parseDay(s.date)) === ws).reduce((a, s) => a + s.minutes, 0);
    const target = state.study.weeklyHours;
    const tracks = state.study.tracks.map((t) => {
      const done = t.modules.filter((m) => m.done).length;
      return {
        t: t, done: done, total: t.modules.length,
        next: t.modules.find((m) => !m.done) || null,
        pct: t.modules.length ? (done / t.modules.length) * 100 : 0
      };
    });
    return { hours: minutes / 60, minutes: minutes, target: target, tracks: tracks, weekStart: ws };
  }

  function revealActiveCat() {
    const on = document.querySelector('.cat-scroll .cat.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function captureMoneyDraft() {
    const a = $('#money-amount'); if (a) moneyAmount = a.value;
    const n = $('#money-note'); if (n) moneyNote = n.value;
    const d = $('#money-date'); if (d && d.value) moneyDate = d.value;
  }

  function sortMoneyEntries() {
    state.money.entries.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : (a.date < b.date ? 1 : -1)));
  }

  function addSession(minutes, track, date) {
    state.study.sessions.push({
      id: uid(), minutes: Math.max(1, Math.round(minutes)), track: track || '', date: date || isoDay()
    });
    save();
  }

  /* ---------------- small UI pieces ---------------- */
  function bar(pct, cls) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    return `<div class="bar ${cls || ''}"><i style="width:${p}%"></i></div>`;
  }

  function targetRow(label, done, target) {
    const pct = target ? (done / target) * 100 : 0;
    const cls = done >= target ? 'done' : (pct >= 50 ? '' : 'warn');
    const cnt = done >= target ? 'ok' : 'miss';
    return `<div class="target-row">
      <span class="target-label">${label}</span>
      ${bar(pct, cls)}
      <span class="target-count ${cnt}">${nf(done)} / ${nf(target)}</span>
    </div>`;
  }

  function typeChip(v) { return v.type === 'short' ? '<span class="chip blue">شورت</span>' : '<span class="chip">لونج</span>'; }

  function stageChip(v) {
    if (isDone(v)) return '<span class="chip green">اتنشر</span>';
    if (isStuck(v)) return `<span class="chip red">${STAGES[v.stage]} • واقف</span>`;
    return `<span class="chip">${STAGES[v.stage]}</span>`;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    const mk = monthKey();
    const c = countsFor(mk);
    const s = state.settings;
    const stuck = stuckVideos();
    const lu = lastUploadDay();
    const sinceUpload = lu ? daysSince(lu) : null;
    const ss = subStats();
    const active = state.videos.filter((v) => !isDone(v)).sort((a, b) => b.stage - a.stage || (a.stageAt > b.stageAt ? 1 : -1));
    const next = active[0] || null;
    const oldestStuck = stuck.slice().sort((a, b) => (a.stageAt < b.stageAt ? -1 : 1))[0] || null;

    const moneySum = moneyStats();
    const studySum = studyStats();
    const nextMods = studySum.tracks.filter((x) => x.next).map((x) => x.next.title);
    const quick = `
      <div class="card">
        <h2>ملخص سريع</h2>
        <button class="sum-row" data-act="go-money" type="button">
          <span class="ico">ج.م</span>
          <span class="grow">
            <span class="t">الفلوس</span>
            <span class="s">${nf(Math.round(moneySum.cur.in))} داخل • ${nf(Math.round(moneySum.cur.out))} خارج • فاضل ${nf(Math.round(moneySum.cur.left))} ج.م</span>
          </span>
          <span class="chev">›</span>
        </button>
        <button class="sum-row" data-act="go-study" type="button">
          <span class="ico">Aa</span>
          <span class="grow">
            <span class="t">المذاكرة</span>
            <span class="s">${hoursNum(studySum.hours)} من ${hoursNum(studySum.target)} ساعات • ${nextMods.length ? 'بعده: ' + esc(nextMods[0]) : 'خلصت الموديولات'}</span>
          </span>
          <span class="chev">›</span>
        </button>
      </div>`;

    const tiles = `
      <div class="tiles">
        <div class="tile ${stuck.length ? 'alert' : 'good'}">
          <div class="k">فيديوهات واقفة</div>
          <div class="v">${nf(stuck.length)}</div>
          <div class="s">${oldestStuck ? 'أقدمها بقالها ' + dayWord(daysInStage(oldestStuck)) : 'مفيش حاجة واقفة'}</div>
        </div>
        <div class="tile ${sinceUpload != null && sinceUpload >= 7 ? 'alert' : ''}">
          <div class="k">من آخر رفع</div>
          <div class="v">${lu ? dayWord(sinceUpload) : '—'}</div>
          <div class="s">${lu ? 'آخر فيديو ' + fmtDay(lu) : 'لسه مفيش رفع مسجل'}</div>
        </div>
      </div>`;

    const subCard = ss ? `
      <div class="card">
        <div class="between">
          <h2>المشتركين</h2>
          <span class="chip">الهدف ${nf(ss.goal)}</span>
        </div>
        <div class="row" style="align-items:flex-end;gap:12px;margin-top:8px">
          <div class="big-num">${nf(ss.latest.count)}</div>
          <div class="grow" style="padding-bottom:6px">
            <div class="small muted">${ss.delta == null ? 'أول قراءة' : (ss.delta > 0 ? `<span class="delta-up">+${nf(ss.delta)}</span>` : ss.delta < 0 ? `<span class="delta-down">${nf(ss.delta)}</span>` : '<span class="delta-flat">زي ما هو</span>')} من آخر قراءة</div>
          </div>
        </div>
        ${bar((ss.latest.count / ss.goal) * 100, ss.latest.count >= ss.goal ? 'done' : '')}
        <div class="between small muted" style="margin-top:8px">
          <span>${ss.latest.count >= ss.goal ? 'وصلت الهدف 🎉' : 'فاضل ' + nf(ss.goal - ss.latest.count)}</span>
          <span>${ss.weeks == null ? 'محتاج قراءتين على الأقل' : ss.weeks === 0 ? '' : 'حوالي ' + nf(ss.weeks) + ' أسبوع'}</span>
        </div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn sm" data-act="go-subs" type="button">سجّل قراءة</button>
        </div>
      </div>` : `
      <div class="card">
        <div class="between"><h2>المشتركين</h2><span class="chip">الهدف ${nf(s.subGoal)}</span></div>
        <p class="hint" style="margin-top:8px">لسه مسجلتش أي قراءة. سجّل عدد المشتركين عندك عشان أعرف أقولك فاضل قد إيه للـ1000.</p>
        <button class="btn primary" data-act="go-subs" type="button" style="margin-top:10px">سجّل عدد المشتركين</button>
      </div>`;

    return `
      <div class="stack">
        <div class="card">
          <div class="between">
            <h2>خطة ${monthLabel(mk)}</h2>
            <span class="chip">${nf(c.done)} منفّذ من ${nf(c.total)}</span>
          </div>
          <div class="target-block" style="margin-top:12px">
            ${targetRow('لونج', c.longDone, s.longTarget)}
            ${targetRow('شورتس', c.shortDone, s.shortTarget)}
          </div>
          <p class="tiny muted" style="margin-top:10px">الهدف: فيديوهين لونج وأربع شورتس كل شهر.</p>
        </div>

        ${quick}

        ${tiles}

        ${next ? `
        <div class="card">
          <div class="between"><h2>كمّل على إيه؟</h2>${stageChip(next)}</div>
          <p class="small" style="margin-top:8px;font-weight:600">${esc(next.title)}</p>
          <p class="tiny muted" style="margin-top:2px">${typeChip(next)} <span style="margin-inline-start:6px">قاعد في ${STAGES[next.stage]} بقاله ${dayWord(daysInStage(next))}</span></p>
          <button class="btn primary" data-act="open" data-id="${next.id}" type="button" style="margin-top:10px">افتح الفيديو</button>
        </div>` : `
        <div class="card">
          <h2>مفيش فيديوهات شغال عليها</h2>
          <p class="hint" style="margin-top:6px">ابدأ الشهر بفكرة واحدة على الأقل، والباقي هيمشي.</p>
          <button class="btn primary" data-act="go-plan" type="button" style="margin-top:10px">افتح الخطة</button>
        </div>`}

        ${subCard}
      </div>`;
  }

  function videoCard(v) {
    const done = isDone(v);
    const stuck = isStuck(v);
    const cc = checkCount(v);
    const pct = (cc / CHECKLIST.length) * 100;
    return `<button class="video ${stuck ? 'stuck' : ''} ${done ? 'done' : ''}" data-act="open" data-id="${v.id}" type="button">
      <span class="t">${esc(v.title)}</span>
      <span class="meta">${typeChip(v)}${stageChip(v)}${done ? `<span class="chip">${fmtDay(v.publishedAt)}</span>` : `<span class="chip">${dayWord(daysInStage(v))} في المرحلة</span>`}</span>
      <span class="progress-line">
        ${bar(pct, cc === CHECKLIST.length ? 'done' : '')}
        <span class="txt">تشيك ليست ${cc}/${CHECKLIST.length}</span>
      </span>
    </button>`;
  }

  function viewPlan() {
    const mk = planMonth;
    const c = countsFor(mk);
    const s = state.settings;
    const list = monthVideos(mk).slice().sort((a, b) => {
      const ad = isDone(a), bd = isDone(b);
      if (ad !== bd) return ad ? 1 : -1;
      if (a.stage !== b.stage) return b.stage - a.stage;
      return a.createdAt < b.createdAt ? -1 : 1;
    });
    const buckets = stageBuckets();
    const others = state.videos.filter((v) => v.month !== mk && !isDone(v));
    const isThisMonth = mk === monthKey();

    const stageRow = STAGES.map((name, i) => {
      const b = buckets[i];
      const cls = b.stuck ? 'stuck' : (b.count ? 'has' : '');
      return `<div class="stage-pill ${cls}">
        <span class="n">${nf(b.count)}</span>
        <span>${name}</span>
        ${b.stuck ? `<span class="tiny" style="color:var(--red)">${nf(b.stuck)} واقف</span>` : ''}
      </div>`;
    }).join('');

    return `
      <div class="stack">
        <div class="month-switch">
          <button class="nav" data-act="month-prev" type="button" aria-label="الشهر السابق">›</button>
          <div class="m">${monthLabel(mk)}${isThisMonth ? '<div class="tiny muted">الشهر الحالي</div>' : ''}</div>
          <button class="nav" data-act="month-next" type="button" aria-label="الشهر الجاي">‹</button>
        </div>

        <div class="card">
          <div class="target-block">
            ${targetRow('لونج', c.longDone, s.longTarget)}
            ${targetRow('شورتس', c.shortDone, s.shortTarget)}
          </div>
          <div class="btn-row" style="margin-top:12px">
            <button class="btn primary" data-act="add-video" type="button">+ ضيف فيديو</button>
          </div>
        </div>

        <div class="card">
          <div class="between"><h2>فين الفيديوهات واقفة</h2><span class="chip ${stuckVideos().length ? 'red' : 'green'}">${nf(stuckVideos().length)} واقف</span></div>
          <div class="stages" style="margin-top:10px">${stageRow}</div>
          <p class="tiny muted" style="margin-top:8px">الفيديو بيتحسب «واقف» لو قعد ${STUCK_DAYS} أيام في نفس المرحلة.</p>
        </div>

        <div class="section-title">فيديوهات ${monthLabel(mk)}</div>
        ${list.length ? list.map(videoCard).join('') : `<div class="empty">مفيش فيديوهات في خطة الشهر ده.<br>ابدأ بفيديو لونج واحد وشورتين.</div>`}

        ${others.length ? `<details class="old">
          <summary>فيديوهات من شهور فاتت لسه مخلصتش (${nf(others.length)})</summary>
          <div class="stack" style="margin-top:8px">${others.map(videoCard).join('')}</div>
        </details>` : ''}
      </div>`;
  }

  /* ---------------- render ---------------- */
  function render() {
    const host = $('#view');
    captureMoneyDraft();
    const html = view === 'plan' ? viewPlan()
      : view === 'ideas' ? viewIdeas()
      : view === 'money' ? viewMoney()
      : view === 'study' ? viewStudy()
      : view === 'subs' ? viewSubs()
      : viewHome();
    host.innerHTML = html;
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
    revealActiveCat();
    $('#brand-sub').textContent = view === 'plan' ? monthLabel(planMonth)
      : view === 'ideas' ? 'بنك الأفكار'
      : view === 'money' ? 'الفلوس'
      : view === 'study' ? 'المذاكرة'
      : view === 'subs' ? 'متابعة المشتركين'
      : 'خطة الشهر';
    window.scrollTo({ top: 0 });
  }

  function viewIdeas() {
    return `
      <div class="stack">
        <div class="card">
          <h2>فكرة جديدة</h2>
          <div class="field" style="margin-top:8px">
            <input id="idea-input" type="text" placeholder="اكتب الفكرة في سطر واحد" autocomplete="off" enterkeyhint="done">
          </div>
          <button class="btn primary" data-act="idea-add" type="button" style="margin-top:10px">+ ضيف الفكرة</button>
        </div>
        <div class="section-title">الأفكار (${nf(state.ideas.length)})</div>
        ${state.ideas.length ? state.ideas.slice().reverse().map((i) => `
          <div class="idea">
            <div class="txt">${esc(i.text)}</div>
            <div class="tiny muted">${fmtDay(i.createdAt)}</div>
            <div class="acts">
              <button class="btn sm" data-act="idea-promote" data-id="${i.id}" data-type="long" type="button">حوّلها لخطة الشهر (لونج)</button>
              <button class="btn sm" data-act="idea-promote" data-id="${i.id}" data-type="short" type="button">شورت</button>
              <button class="btn sm danger" data-act="idea-del" data-id="${i.id}" type="button" aria-label="امسح">✕</button>
            </div>
          </div>`).join('') : `<div class="empty">مفيش أفكار متسجلة. أي فكرة تيجي في دماغك اكتبها هنا بسرعة قبل ما تنساها.</div>`}
      </div>`;
  }

  function sparkline() {
    const s = state.subs;
    if (s.length < 2) return '';
    const w = 320, h = 64, pad = 6;
    const vals = s.map((x) => x.count);
    const min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    const span = Math.max(1, max - min);
    const pts = vals.map((v, i) => {
      const x = pad + (i * (w - 2 * pad)) / (vals.length - 1);
      const y = h - pad - ((v - min) / span) * (h - 2 * pad);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${pts}" fill="none" stroke="#3fb950" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
  }

  function viewSubs() {
    const ss = subStats();
    const s = state.settings;
    const head = ss ? `
      <div class="card">
        <div class="between"><h2>المشتركين دلوقتي</h2><span class="chip">الهدف ${nf(ss.goal)}</span></div>
        <div class="row" style="align-items:flex-end;gap:12px;margin-top:8px">
          <div class="big-num">${nf(ss.latest.count)}</div>
          <div class="grow small" style="padding-bottom:8px">
            ${ss.delta == null ? '<span class="muted">أول قراءة</span>' : ss.delta > 0 ? `<span class="delta-up">+${nf(ss.delta)}</span> <span class="muted">من آخر قراءة</span>` : ss.delta < 0 ? `<span class="delta-down">${nf(ss.delta)}</span> <span class="muted">من آخر قراءة</span>` : '<span class="delta-flat">زي آخر قراءة</span>'}
          </div>
        </div>
        ${bar((ss.latest.count / ss.goal) * 100, ss.latest.count >= ss.goal ? 'done' : '')}
        ${sparkline()}
        <div class="between small muted" style="margin-top:4px">
          <span>${ss.latest.count >= ss.goal ? 'وصلت الهدف 🎉' : 'فاضل ' + nf(ss.goal - ss.latest.count) + ' مشترك'}</span>
          <span>${ss.weeks == null ? 'محتاج قراءتين' : ss.weeks === 0 ? '' : 'حوالي ' + nf(ss.weeks) + ' أسبوع للهدف'}</span>
        </div>
        ${ss.rate != null ? `<p class="tiny muted" style="margin-top:6px">المعدل الحالي: ${ss.rate >= 0 ? '+' : ''}${ss.rate.toFixed(1)} مشترك في الأسبوع.</p>` : ''}
      </div>` : `
      <div class="card">
        <h2>المشتركين</h2>
        <p class="hint" style="margin-top:6px">سجّل العدد اللي شايفه في YouTube Studio. كل قراءة بتتحفظ، والفرق بين القراءات هو اللي بيحدد المعدل.</p>
      </div>`;

    return `
      <div class="stack">
        ${head}
        <div class="card">
          <h2>قراءة جديدة</h2>
          <div class="field" style="margin-top:8px">
            <label for="sub-input">عدد المشتركين</label>
            <input id="sub-input" type="number" inputmode="numeric" min="0" step="1" placeholder="مثلاً 186">
          </div>
          <button class="btn primary" data-act="sub-add" type="button" style="margin-top:10px">سجّل القراءة</button>
        </div>
        <div class="section-title">القراءات (${nf(state.subs.length)})</div>
        ${state.subs.length ? state.subs.slice().reverse().map((x, idx, arr) => {
          const older = arr[idx + 1];
          const d = older ? x.count - older.count : null;
          return `<div class="hist">
            <div>
              <div class="n">${nf(x.count)}</div>
              <div class="d">${fmtDay(isoDay(new Date(x.at)))}</div>
            </div>
            <div class="row">
              <span class="${d == null ? 'muted' : d > 0 ? 'delta-up' : d < 0 ? 'delta-down' : 'delta-flat'} small">${d == null ? '—' : (d > 0 ? '+' : '') + nf(d)}</span>
              <button class="btn sm danger" data-act="sub-del" data-id="${x.id}" type="button" aria-label="امسح">✕</button>
            </div>
          </div>`;
        }).join('') : `<div class="empty">مفيش قراءات لسه.</div>`}
        <div class="card tight">
          <p class="tiny muted">الهدف ${nf(s.subGoal)} مشترك هو حد اليوتيوب للمونيتايزيشن. الرقم ده مش وعد، بس بيديك معدل تمشي عليه.</p>
        </div>
      </div>`;
  }

  /* ---------------- money view ---------------- */
  function moneyRow(e) {
    const isIn = e.kind === 'in';
    return `<div class="money-row">
      <div class="grow">
        <div class="mr-top">
          <span class="mr-cat">${esc(e.cat)}</span>
          <span class="num ${isIn ? 'delta-up' : 'delta-down'}">${isIn ? '+' : '−'}${nf(Math.round(e.amount))}</span>
        </div>
        <div class="tiny muted nowrap">${fmtDay(e.date)}${e.note ? ' • ' + esc(e.note) : ''}</div>
      </div>
      <div class="mr-acts">
        <button class="icon-btn sm" data-act="money-edit" data-id="${e.id}" type="button" aria-label="تعديل">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="M14.5 5.5l4 4"/></svg>
        </button>
        <button class="icon-btn sm danger" data-act="money-del" data-id="${e.id}" type="button" aria-label="امسح">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
    </div>`;
  }

  function viewMoney() {
    const mk = monthKey();
    const ms = moneyStats();
    const cats = moneyKindCats(moneyKind);
    if (!cats.includes(moneyCat)) moneyCat = cats[0] || 'حاجة تانية';
    const rows = state.money.entries.slice(0, 40);

    return `
      <div class="stack">
        <div class="card">
          <div class="between">
            <h2>${monthLabel(mk)}</h2>
            <button class="btn sm" data-act="money-cats" type="button">الفئات</button>
          </div>
          <div class="money-sums">
            <div><div class="k">داخل</div><div class="v up">${nf(Math.round(ms.cur.in))}</div></div>
            <div><div class="k">خارج</div><div class="v down">${nf(Math.round(ms.cur.out))}</div></div>
            <div><div class="k">فاضل</div><div class="v ${ms.cur.left >= 0 ? 'up' : 'down'}">${nf(Math.round(ms.cur.left))}</div></div>
          </div>
          <p class="tiny muted" style="margin-top:8px">كل الأرقام بالجنيه المصري، ومحسوبة من الحركات اللي مسجلها الشهر ده.</p>
        </div>

        <div class="card">
          <div class="between"><h2>هدف العربية</h2><span class="chip">${nf(Math.round(ms.pct))}%</span></div>
          <div class="row" style="align-items:flex-end;gap:10px;margin-top:8px">
            <div class="big-num money">${nf(Math.round(ms.saved))}</div>
            <div class="grow small muted" style="padding-bottom:8px">من ${nf(ms.target)} ج.م</div>
          </div>
          ${bar(ms.pct, ms.saved >= ms.target ? 'done' : '')}
          <div class="between small muted" style="margin-top:8px;gap:6px">
            <span class="nowrap">${ms.saved >= ms.target ? 'وصلت الهدف 🎉' : 'فاضل ' + nf(ms.left) + ' ج.م'}</span>
            <span class="nowrap">${ms.months == null ? 'سجّل حركات عشان أحسب المعدل' : ms.months === 0 ? '' : 'حوالي ' + nf(ms.months) + ' شهر'}</span>
          </div>
          ${ms.rate != null ? `<p class="tiny muted" style="margin-top:6px">معدل التوفير الشهري من حركاتك: ${ms.rate >= 0 ? '+' : ''}${nf(ms.rate)} ج.م في الشهر.</p>` : ''}
          <div class="btn-row" style="margin-top:10px">
            <button class="btn sm" data-act="money-goal" type="button">عدّل الهدف واللي جمعته</button>
          </div>
        </div>

        <div class="card">
          <h2>سجّل حركة</h2>
          <div class="seg" id="money-kind" style="margin-top:10px">
            <button data-act="money-kind" data-kind="in" class="${moneyKind === 'in' ? 'on' : ''}" type="button">داخل</button>
            <button data-act="money-kind" data-kind="out" class="${moneyKind === 'out' ? 'on' : ''}" type="button">خارج</button>
          </div>
          <div class="field" style="margin-top:10px">
            <label for="money-amount">المبلغ (ج.م)</label>
            <input id="money-amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="${esc(moneyAmount)}">
          </div>
          <div class="cat-scroll">
            ${cats.map((c) => `<button class="cat ${c === moneyCat ? 'on' : ''}" data-act="money-cat" data-cat="${esc(c)}" type="button">${esc(c)}</button>`).join('')}
          </div>
          <div class="field" style="margin-top:10px">
            <label for="money-date">التاريخ</label>
            <input id="money-date" type="date" value="${esc(moneyDate)}">
          </div>
          <div class="field" style="margin-top:10px">
            <label for="money-note">ملاحظة (اختياري)</label>
            <input id="money-note" type="text" placeholder="مثلاً: بنزين" autocomplete="off" value="${esc(moneyNote)}">
          </div>
          <button class="btn primary" data-act="money-add" type="button" style="margin-top:12px">سجّل</button>
        </div>

        <div class="section-title">آخر الحركات (${nf(state.money.entries.length)})</div>
        ${rows.length ? `<div class="stack" style="gap:8px">${rows.map(moneyRow).join('')}</div>` : `<div class="empty">لسه مفيش حركات.<br>سجّل أول دخل أو مصروف من الكارت اللي فوق.</div>`}
      </div>`;
  }

  /* ---------------- study view ---------------- */
  function viewStudy() {
    const st = studyStats();
    const ws = parseDay(st.weekStart);
    const we = new Date(ws.getTime() + 6 * DAY);
    const wk = `السبت ${fmtDay(st.weekStart)} – الجمعة ${fmtDay(isoDay(we))}`;
    const pct = st.target ? (st.hours / st.target) * 100 : 0;

    const trackCards = st.tracks.map((x) => `
      <div class="card">
        <div class="track-head">
          <h2>${esc(x.t.name)}</h2>
          <span class="chip ${x.total && x.done === x.total ? 'green' : ''}">${nf(x.done)}/${nf(x.total)}</span>
        </div>
        ${x.t.note ? `<p class="tiny muted" style="margin-top:2px">${esc(x.t.note)}</p>` : ''}
        ${x.total ? bar(x.pct, x.done === x.total ? 'done' : '') : ''}
        <p class="small" style="margin-top:10px">${x.next ? 'اللي بعده: <b>' + esc(x.next.title) + '</b>' : (x.total ? 'خلصت كل الموديولات 🎉' : 'لسه مضفتش حاجة للمسار ده')}</p>
        ${x.total ? `<div class="stack" style="margin-top:10px;gap:8px">
          ${x.t.modules.map((md) => `
            <div class="module-row">
              <button class="check ${md.done ? 'on' : ''}" data-act="study-toggle" data-track="${x.t.id}" data-mod="${md.id}" type="button">
                <span class="box">✓</span>
                <span class="lbl">${esc(md.title)}</span>
              </button>
              <button class="icon-btn sm" data-act="module-del" data-track="${x.t.id}" data-mod="${md.id}" type="button" aria-label="امسح ${esc(md.title)}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>`).join('')}
        </div>` : ''}
        <button class="btn sm" data-act="study-module" data-track="${x.t.id}" type="button" style="margin-top:10px">+ ضيف موديول</button>
      </div>`).join('');

    const recent = state.study.sessions.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);

    return `
      <div class="stack">
        <div class="card">
          <div class="between">
            <h2>ساعات المذاكرة</h2>
            <span class="chip ${st.hours >= st.target ? 'green' : ''}">${hoursNum(st.target)} س / أسبوع</span>
          </div>
          <div class="row" style="align-items:flex-end;gap:10px;margin-top:8px">
            <div class="big-num">${hoursNum(st.hours)}</div>
            <div class="grow small muted" style="padding-bottom:8px">ساعة من ${hoursNum(st.target)}<br>${wk}</div>
          </div>
          ${bar(pct, st.hours >= st.target ? 'done' : (pct >= 50 ? '' : 'warn'))}
          <div class="btn-row" style="margin-top:12px">
            <button class="btn sm" data-act="study-log" data-min="30" type="button">٣٠ د</button>
            <button class="btn sm" data-act="study-log" data-min="60" type="button">ساعة</button>
            <button class="btn sm" data-act="study-log" data-min="120" type="button">ساعتين</button>
          </div>
          <button class="btn sm ghost" data-act="study-log-custom" type="button" style="margin-top:8px">سجّل وقت تاني</button>
          <p class="tiny muted" style="margin-top:8px">${st.minutes ? 'المسجل الأسبوع ده: ' + nf(st.minutes) + ' دقيقة.' : 'لسه مسجلتش وقت الأسبوع ده.'} الأسبوع عندي من السبت للجمعة.</p>
        </div>

        ${trackCards}

        ${recent.length ? `<div class="card tight">
          <h3>آخر جلسات</h3>
          ${recent.map((x) => `<div class="study-sess">
            <div>
              <div class="n">${nf(x.minutes)} دقيقة</div>
              <div class="d">${fmtDay(x.date)}${x.track ? ' • ' + esc((state.study.tracks.find((t) => t.id === x.track) || {}).name || '') : ''}</div>
            </div>
            <button class="icon-btn sm danger" data-act="session-del" data-id="${x.id}" type="button" aria-label="امسح">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>`).join('')}
        </div>` : ''}
      </div>`;
  }

  /* ---------------- sheets ---------------- */
  function openSheet(kind, id) {
    sheetKind = kind;
    openId = id || null;
    renderSheet();
    $('#scrim').hidden = false;
    $('#sheet').hidden = false;
    revealActiveCat();
    document.body.style.overflow = 'hidden';
  }

  function closeSheet() {
    sheetKind = null; openId = null;
    $('#scrim').hidden = true;
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
  }

  function renderSheet() {
    const title = $('#sheet-title');
    const body = $('#sheet-body');
    if (sheetKind === 'video') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) { closeSheet(); return; }
      title.textContent = 'الفيديو';
      const done = isDone(v);
      const cc = checkCount(v);
      const steps = STAGES.map((name, i) => `
        <button class="stage-pill ${i === v.stage ? 'has' : ''} ${i < v.stage ? 'done-step' : ''}" data-act="stage" data-stage="${i}" type="button">
          <span class="n">${i + 1}</span>
          <span>${name}</span>
        </button>`).join('');
      body.innerHTML = `
        <div class="field">
          <label for="v-title">اسم الفيديو</label>
          <input id="v-title" type="text" value="${esc(v.title)}" autocomplete="off">
        </div>
        <div class="seg" id="v-type">
          <button data-act="v-type" data-type="long" class="${v.type === 'long' ? 'on' : ''}" type="button">فيديو لونج</button>
          <button data-act="v-type" data-type="short" class="${v.type === 'short' ? 'on' : ''}" type="button">شورت</button>
        </div>

        <div class="card tight">
          <div class="between">
            <h3>المرحلة الحالية: ${STAGES[v.stage]}</h3>
            <span class="chip ${done ? 'green' : isStuck(v) ? 'red' : ''}">${done ? 'اتنشر' : dayWord(daysInStage(v))}</span>
          </div>
          <div class="stages" style="margin-top:10px">${steps}</div>
          <p class="tiny muted" style="margin-top:8px">اضغط على أي مرحلة تنقلها ليها، أو استخدم الزرار اللي تحت.</p>
          <div class="btn-row" style="margin-top:10px">
            <button class="btn sm" data-act="prev-stage" type="button" ${v.stage === 0 ? 'disabled' : ''}>رجوع</button>
            <button class="btn sm primary" data-act="next-stage" type="button" ${done ? 'disabled' : ''}>التالي: ${done ? 'خلص' : STAGES[Math.min(PUBLISHED, v.stage + 1)]}</button>
          </div>
        </div>

        <div class="card tight">
          <div class="between"><h3>تشيك ليست الرفع</h3><span class="chip ${cc === CHECKLIST.length ? 'green' : ''}">${cc}/${CHECKLIST.length}</span></div>
          <div class="stack" style="margin-top:10px;gap:8px">
            ${CHECKLIST.map((label, i) => `
              <button class="check ${v.check[i] ? 'on' : ''}" data-act="check" data-i="${i}" type="button">
                <span class="box">✓</span>
                <span class="lbl">${label}</span>
              </button>`).join('')}
          </div>
          ${done && cc < CHECKLIST.length ? `<div class="warn-box" style="margin-top:10px">الفيديو متنشر بس التشيك ليست ناقصة (${CHECKLIST.length - cc} خطوة). اقفلها عشان تبقى عارف إن كل حاجة اتعملت.</div>` : ''}
        </div>

        <div class="card tight">
          <div class="between small"><span class="muted">اتضاف</span><span>${fmtDay(v.createdAt)}</span></div>
          <div class="between small" style="margin-top:6px"><span class="muted">${done ? 'اتنشر' : 'دخل المرحلة'}</span><span>${fmtDay(done ? v.publishedAt : v.stageAt)}</span></div>
        </div>

        <button class="btn danger" data-act="del-video" type="button">امسح الفيديو</button>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'add') {
      title.textContent = 'ضيف فيديو للخطة';
      body.innerHTML = `
        <div class="field">
          <label for="new-title">اسم الفيديو أو الفكرة</label>
          <input id="new-title" type="text" placeholder="مثلاً: إزاي تنظم وردياتك" autocomplete="off">
        </div>
        <div class="seg" id="new-type">
          <button data-act="new-type" data-type="long" class="${draftType === 'long' ? 'on' : ''}" type="button">فيديو لونج</button>
          <button data-act="new-type" data-type="short" class="${draftType === 'short' ? 'on' : ''}" type="button">شورت</button>
        </div>
        <p class="tiny muted">هيتضاف على خطة ${monthLabel(planMonth)} ويبدأ من مرحلة «فكرة».</p>
        <button class="btn primary" data-act="save-video" type="button">ضيف للخطة</button>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'money-goal') {
      const m = state.money;
      title.textContent = 'هدف العربية';
      body.innerHTML = `
        <div class="card tight">
          <div class="field">
            <label for="goal-target">الهدف الكلي (ج.م)</label>
            <input id="goal-target" type="number" inputmode="numeric" min="1" value="${m.target}">
          </div>
          <div class="field" style="margin-top:10px">
            <label for="goal-saved">اللي جمعته لحد دلوقتي (ج.م)</label>
            <input id="goal-saved" type="number" inputmode="numeric" min="0" value="${m.saved}">
          </div>
          <button class="btn primary" data-act="save-goal" type="button" style="margin-top:12px">حفظ</button>
        </div>
        <p class="hint">المعدل الشهري بحسبه من الحركات اللي مسجلها (متوسط آخر ٣ شهور فيها حركات)، فكل ما تسجل يبقى أدق.</p>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'money-cats') {
      title.textContent = 'فئات الفلوس';
      const block = (key, label) => `
        <div class="card tight">
          <h3>${label}</h3>
          <div class="cat-wrap" style="margin-top:10px">
            ${state.money[key].map((c) => `<span class="cat on">${esc(c)}<button data-act="cat-del" data-kind="${key}" data-cat="${esc(c)}" type="button" aria-label="امسح ${esc(c)}">✕</button></span>`).join('')}
          </div>
          <div class="row" style="margin-top:10px;gap:8px">
            <input class="grow" id="new-cat-${key}" type="text" placeholder="فئة جديدة" autocomplete="off">
            <button class="btn sm" data-act="cat-add" data-kind="${key}" type="button">ضيف</button>
          </div>
        </div>`;
      body.innerHTML = block('catsIn', 'فئات الدخل') + block('catsOut', 'فئات المصروف') + `<button class="btn" data-act="close" type="button">قفل</button>`;
      return;
    }

    if (sheetKind === 'money-edit') {
      const e = state.money.entries.find((x) => x.id === openId);
      if (!e) { closeSheet(); return; }
      title.textContent = 'تعديل الحركة';
      const cats = moneyKindCats(editKind);
      if (!cats.includes(editCat)) editCat = cats[0] || 'حاجة تانية';
      body.innerHTML = `
        <div class="seg" id="edit-kind">
          <button data-act="edit-kind" data-kind="in" class="${editKind === 'in' ? 'on' : ''}" type="button">داخل</button>
          <button data-act="edit-kind" data-kind="out" class="${editKind === 'out' ? 'on' : ''}" type="button">خارج</button>
        </div>
        <div class="field">
          <label for="edit-amount">المبلغ (ج.م)</label>
          <input id="edit-amount" type="number" inputmode="decimal" min="0" step="0.01" value="${e.amount}">
        </div>
        <div class="cat-scroll">
          ${cats.map((c) => `<button class="cat ${c === editCat ? 'on' : ''}" data-act="edit-cat" data-cat="${esc(c)}" type="button">${esc(c)}</button>`).join('')}
        </div>
        <div class="field">
          <label for="edit-date">التاريخ</label>
          <input id="edit-date" type="date" value="${e.date}">
        </div>
        <div class="field">
          <label for="edit-note">ملاحظة (اختياري)</label>
          <input id="edit-note" type="text" value="${esc(e.note)}" autocomplete="off">
        </div>
        <button class="btn primary" data-act="save-money-edit" type="button">حفظ التعديل</button>
        <button class="btn danger" data-act="money-del" data-id="${e.id}" type="button">امسح الحركة</button>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'study-module') {
      const trackId = openId;
      const tr = state.study.tracks.find((t) => t.id === trackId);
      if (!tr) { closeSheet(); return; }
      title.textContent = 'موديول جديد';
      body.innerHTML = `
        <p class="small muted">هيتضاف على: <b>${esc(tr.name)}</b></p>
        <div class="field">
          <label for="mod-title">اسم الموديول أو المحاضرة</label>
          <input id="mod-title" type="text" placeholder="مثلاً: محاضرة ٣ — أساليب التدريب" autocomplete="off">
        </div>
        <button class="btn primary" data-act="save-module" data-track="${tr.id}" type="button">ضيف</button>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'study-log') {
      title.textContent = 'سجّل وقت مذاكرة';
      if (!state.study.tracks.some((t) => t.id === sessionTrack)) sessionTrack = '';
      body.innerHTML = `
        <div class="field">
          <label for="log-hours">عدد الساعات</label>
          <input id="log-hours" type="number" inputmode="decimal" min="0.25" step="0.25" placeholder="1" value="">
        </div>
        <div class="field">
          <label for="log-date">التاريخ</label>
          <input id="log-date" type="date" value="${isoDay()}">
        </div>
        <p class="tiny muted">المسار (اختياري):</p>
        <div class="cat-wrap">
          <button class="cat ${sessionTrack === '' ? 'on' : ''}" data-act="log-track" data-track="" type="button">عام</button>
          ${state.study.tracks.map((t) => `<button class="cat ${sessionTrack === t.id ? 'on' : ''}" data-act="log-track" data-track="${t.id}" type="button">${esc(t.name)}</button>`).join('')}
        </div>
        <button class="btn primary" data-act="save-session" type="button">سجّل</button>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }

    if (sheetKind === 'settings') {
      const s = state.settings;
      title.textContent = 'الإعدادات';
      body.innerHTML = `
        <div class="card tight">
          <h3>الهدف الشهري</h3>
          <div class="row" style="margin-top:10px">
            <div class="field grow">
              <label for="set-long">فيديوهات لونج</label>
              <input id="set-long" type="number" min="1" max="30" inputmode="numeric" value="${s.longTarget}">
            </div>
            <div class="field grow">
              <label for="set-short">شورتس</label>
              <input id="set-short" type="number" min="1" max="60" inputmode="numeric" value="${s.shortTarget}">
            </div>
          </div>
          <div class="field" style="margin-top:10px">
            <label for="set-goal">هدف المشتركين</label>
            <input id="set-goal" type="number" min="1" inputmode="numeric" value="${s.subGoal}">
          </div>
          <div class="field" style="margin-top:10px">
            <label for="set-hours">هدف ساعات المذاكرة في الأسبوع</label>
            <input id="set-hours" type="number" min="0.5" step="0.5" inputmode="decimal" value="${state.study.weeklyHours}">
          </div>
          <button class="btn sm" data-act="save-settings" type="button" style="margin-top:10px">حفظ الأهداف</button>
        </div>

        <div class="card tight">
          <h3>النسخ الاحتياطي</h3>
          <p class="hint" style="margin-top:6px">البيانات محفوظة على الموبايل بس. نزّل نسخة كل فترة، ولو غيّرت الموبايل رجّعها من الملف.</p>
          <div class="btn-row" style="margin-top:10px">
            <button class="btn sm" data-act="backup" type="button">نزّل نسخة</button>
            <button class="btn sm" data-act="restore" type="button">رجّع من ملف</button>
          </div>
          <input id="restore-file" type="file" accept="application/json,.json" hidden>
        </div>

        <div class="card tight">
          <h3>تثبيت على الموبايل</h3>
          <p class="hint" style="margin-top:6px">من كروم على أندرويد: قايمة النقط التلاتة ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». بعد كده بيفتح زي أي أبليكيشن، ويشتغل من غير نت.</p>
          <button class="btn sm" data-act="install" type="button" style="margin-top:10px">ثبّت التطبيق</button>
        </div>

        <div class="card tight">
          <h3>تصفير</h3>
          <p class="hint" style="margin-top:6px">بيمسح كل حاجة من الجهاز: الفيديوهات، الأفكار، قراءات المشتركين، حركات الفلوس، والمذاكرة.</p>
          <button class="btn sm danger" data-act="reset" type="button" style="margin-top:10px">امسح كل البيانات</button>
        </div>

        <p class="tiny muted center">سبورة بلانر • بياناتك على جهازك • يشتغل أوفلاين</p>
        <button class="btn" data-act="close" type="button">قفل</button>
      `;
      return;
    }
  }

  /* ---------------- actions ---------------- */
  function setStage(v, stage) {
    stage = Math.max(0, Math.min(PUBLISHED, stage));
    if (stage === v.stage) return;
    v.stage = stage;
    v.stageAt = isoDay();
    v.publishedAt = stage === PUBLISHED ? (v.publishedAt || isoDay()) : null;
    save();
  }

  function addVideo(title, type, month) {
    const v = {
      id: uid(), title: title.trim(), type: type === 'short' ? 'short' : 'long',
      stage: 0, month: month || monthKey(), createdAt: isoDay(), stageAt: isoDay(),
      publishedAt: null, check: {}
    };
    state.videos.push(v);
    save();
    return v;
  }

  function backup() {
    const payload = { app: 'saboora-planner', exportedAt: new Date().toISOString(), data: state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saboora-planner-' + isoDay() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('نزّلت نسخة احتياطية');
  }

  function restoreFrom(file) {
    const fr = new FileReader();
    fr.onload = function () {
      let parsed = null;
      try { parsed = JSON.parse(String(fr.result)); } catch (e) { toast('الملف مش JSON صحيح'); return; }
      const src = (parsed && parsed.data) ? parsed.data : parsed;
      const hasData = src && (Array.isArray(src.videos) || Array.isArray(src.ideas) || Array.isArray(src.subs)
        || (src.money && typeof src.money === 'object') || (src.study && typeof src.study === 'object'));
      if (!hasData) {
        toast('الملف مش نسخة من سبورة بلانر');
        return;
      }
      if (!window.confirm('هيتم استبدال كل البيانات الحالية بالنسخة اللي في الملف. نكمل؟')) return;
      state = normalize(src);
      save();
      render();
      if (sheetKind) renderSheet();
      toast('رجعت النسخة الاحتياطية');
    };
    fr.readAsText(file);
  }

  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
  });

  document.addEventListener('click', function (e) {
    const tab = e.target.closest('#tabs .tab');
    if (tab) {
      view = tab.dataset.view;
      render();
      return;
    }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const id = el.dataset.id;

    if (act === 'open') { openSheet('video', id); return; }
    if (act === 'close') { closeSheet(); return; }
    if (act === 'go-plan') { view = 'plan'; render(); return; }
    if (act === 'go-subs') { view = 'subs'; render(); return; }
    if (act === 'month-prev') { planMonth = shiftMonth(planMonth, -1); render(); return; }
    if (act === 'month-next') { planMonth = shiftMonth(planMonth, 1); render(); return; }

    if (act === 'add-video') { draftType = 'long'; openSheet('add'); return; }
    if (act === 'new-type') {
      draftType = el.dataset.type;
      document.querySelectorAll('#new-type button').forEach((b) => b.classList.toggle('on', b.dataset.type === draftType));
      return;
    }
    if (act === 'save-video') {
      const input = $('#new-title');
      const title = input ? input.value.trim() : '';
      if (!title) { toast('اكتب اسم الفيديو الأول'); if (input) input.focus(); return; }
      const v = addVideo(title, draftType, planMonth);
      closeSheet();
      view = 'plan';
      render();
      openSheet('video', v.id);
      return;
    }

    if (act === 'v-type') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      v.type = el.dataset.type === 'short' ? 'short' : 'long';
      save(); renderSheet(); render();
      return;
    }
    if (act === 'stage') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      setStage(v, parseInt(el.dataset.stage, 10));
      renderSheet(); render();
      return;
    }
    if (act === 'next-stage' || act === 'prev-stage') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      setStage(v, v.stage + (act === 'next-stage' ? 1 : -1));
      if (isDone(v) && checkCount(v) === 0) toast('الفيديو بقى في مرحلة النشر');
      renderSheet(); render();
      return;
    }
    if (act === 'check') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      const i = parseInt(el.dataset.i, 10);
      v.check[i] = !v.check[i];
      save(); renderSheet(); render();
      return;
    }
    if (act === 'del-video') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      if (!window.confirm('تمسح «' + v.title + '» من الخطة؟')) return;
      state.videos = state.videos.filter((x) => x.id !== v.id);
      save(); closeSheet(); render();
      toast('اتمسح');
      return;
    }

    if (act === 'idea-add') {
      const input = $('#idea-input');
      const text = input ? input.value.trim() : '';
      if (!text) { if (input) input.focus(); return; }
      state.ideas.push({ id: uid(), text: text, createdAt: isoDay() });
      save(); render();
      const again = $('#idea-input');
      if (again) again.focus();
      toast('اتسجلت الفكرة');
      return;
    }
    if (act === 'idea-promote') {
      const idea = state.ideas.find((x) => x.id === id);
      if (!idea) return;
      const v = addVideo(idea.text, el.dataset.type, monthKey());
      state.ideas = state.ideas.filter((x) => x.id !== id);
      save();
      view = 'plan';
      planMonth = monthKey();
      render();
      openSheet('video', v.id);
      toast('نزلت في خطة الشهر');
      return;
    }
    if (act === 'idea-del') {
      state.ideas = state.ideas.filter((x) => x.id !== id);
      save(); render();
      return;
    }

    if (act === 'sub-add') {
      const input = $('#sub-input');
      const n = input ? parseInt(input.value, 10) : NaN;
      if (!isFinite(n) || n < 0) { toast('اكتب رقم صحيح'); if (input) input.focus(); return; }
      const today = isoDay();
      const last = state.subs[state.subs.length - 1];
      if (last && isoDay(new Date(last.at)) === today) {
        last.count = n;
        last.at = new Date().toISOString();
      } else {
        state.subs.push({ id: uid(), count: n, at: new Date().toISOString() });
        state.subs.sort((a, b) => (a.at < b.at ? -1 : 1));
      }
      save(); render();
      toast('اتسجلت القراءة');
      return;
    }
    if (act === 'sub-del') {
      state.subs = state.subs.filter((x) => x.id !== id);
      save(); render();
      return;
    }

    if (act === 'go-money') { view = 'money'; render(); return; }
    if (act === 'go-study') { view = 'study'; render(); return; }

    if (act === 'money-kind') {
      captureMoneyDraft();
      moneyKind = el.dataset.kind === 'in' ? 'in' : 'out';
      moneyCat = '';
      render();
      return;
    }
    if (act === 'money-cat') {
      captureMoneyDraft();
      moneyCat = el.dataset.cat || '';
      render();
      const a = $('#money-amount');
      if (a) a.focus();
      return;
    }
    if (act === 'money-add') {
      const amtEl = $('#money-amount');
      const amount = amtEl ? parseFloat(amtEl.value) : NaN;
      if (!isFinite(amount) || amount <= 0) { toast('اكتب مبلغ أكبر من صفر'); if (amtEl) amtEl.focus(); return; }
      const noteEl = $('#money-note');
      const dateEl = $('#money-date');
      const date = dateEl && dateEl.value ? dateEl.value : isoDay();
      state.money.entries.push({
        id: uid(), kind: moneyKind, amount: Math.round(amount * 100) / 100,
        cat: moneyCat || moneyKindCats(moneyKind)[0], date: date,
        note: noteEl ? noteEl.value.trim() : '', createdAt: new Date().toISOString()
      });
      sortMoneyEntries();
      moneyAmount = ''; moneyNote = ''; moneyDate = isoDay();
      if (amtEl) amtEl.value = '';
      if (noteEl) noteEl.value = '';
      if (dateEl) dateEl.value = moneyDate;
      save(); render();
      toast(moneyKind === 'in' ? 'اتسجل الدخل' : 'اتسجل المصروف');
      return;
    }
    if (act === 'money-edit') {
      const e = state.money.entries.find((x) => x.id === id);
      if (!e) return;
      editKind = e.kind; editCat = e.cat;
      openSheet('money-edit', e.id);
      return;
    }
    if (act === 'edit-kind') {
      editKind = el.dataset.kind === 'in' ? 'in' : 'out';
      editCat = '';
      renderSheet();
      return;
    }
    if (act === 'edit-cat') {
      editCat = el.dataset.cat || '';
      renderSheet();
      return;
    }
    if (act === 'save-money-edit') {
      const e = state.money.entries.find((x) => x.id === openId);
      if (!e) return;
      const amount = parseFloat(($('#edit-amount') || {}).value);
      if (!isFinite(amount) || amount <= 0) { toast('اكتب مبلغ أكبر من صفر'); return; }
      const dv = ($('#edit-date') || {}).value;
      e.kind = editKind;
      e.amount = Math.round(amount * 100) / 100;
      e.cat = editCat || moneyKindCats(editKind)[0];
      e.date = dv || e.date;
      e.note = (($('#edit-note') || {}).value || '').trim();
      sortMoneyEntries();
      save(); closeSheet(); render();
      toast('اتعدلت الحركة');
      return;
    }
    if (act === 'money-del') {
      const e = state.money.entries.find((x) => x.id === id);
      if (!e) return;
      if (!window.confirm('تمسح حركة ' + nf(Math.round(e.amount)) + ' ج.م (' + e.cat + ')؟')) return;
      state.money.entries = state.money.entries.filter((x) => x.id !== e.id);
      save();
      if (sheetKind === 'money-edit') closeSheet();
      render();
      toast('اتمسحت');
      return;
    }
    if (act === 'money-goal') { openSheet('money-goal'); return; }
    if (act === 'save-goal') {
      const t = parseInt(($('#goal-target') || {}).value, 10);
      const sv = parseInt(($('#goal-saved') || {}).value, 10);
      if (isFinite(t) && t > 0) state.money.target = t;
      if (isFinite(sv) && sv >= 0) state.money.saved = sv;
      save(); closeSheet(); render();
      toast('اتحفظ الهدف');
      return;
    }
    if (act === 'money-cats') { openSheet('money-cats'); return; }
    if (act === 'cat-add') {
      const key = el.dataset.kind;
      const input = $('#new-cat-' + key);
      const val = input ? input.value.trim() : '';
      if (!val) { if (input) input.focus(); return; }
      if (!state.money[key].includes(val)) state.money[key].push(val);
      save(); renderSheet(); render();
      const again = $('#new-cat-' + key);
      if (again) again.focus();
      return;
    }
    if (act === 'cat-del') {
      const key = el.dataset.kind;
      const cat = el.dataset.cat;
      if (state.money[key].length <= 1) { toast('لازم تفضل فئة واحدة على الأقل'); return; }
      state.money[key] = state.money[key].filter((c) => c !== cat);
      save(); renderSheet(); render();
      return;
    }

    if (act === 'study-toggle') {
      const tr = state.study.tracks.find((t) => t.id === el.dataset.track);
      if (!tr) return;
      const md = tr.modules.find((m) => m.id === el.dataset.mod);
      if (!md) return;
      md.done = !md.done;
      md.doneAt = md.done ? isoDay() : null;
      save(); render();
      return;
    }
    if (act === 'module-del') {
      const tr = state.study.tracks.find((t) => t.id === el.dataset.track);
      if (!tr) return;
      const md = tr.modules.find((m) => m.id === el.dataset.mod);
      if (!md) return;
      if (!window.confirm('تمسح «' + md.title + '» من المسار؟')) return;
      tr.modules = tr.modules.filter((m) => m.id !== md.id);
      save(); render();
      toast('اتمسح الموديول');
      return;
    }
    if (act === 'study-module') { openSheet('study-module', el.dataset.track); return; }
    if (act === 'save-module') {
      const tr = state.study.tracks.find((t) => t.id === el.dataset.track);
      if (!tr) return;
      const input = $('#mod-title');
      const val = input ? input.value.trim() : '';
      if (!val) { toast('اكتب اسم الموديول'); if (input) input.focus(); return; }
      tr.modules.push({ id: uid(), title: val, done: false, doneAt: null });
      save(); closeSheet(); render();
      toast('اتضاف الموديول');
      return;
    }
    if (act === 'study-log') {
      const min = parseInt(el.dataset.min, 10) || 30;
      addSession(min, '', isoDay());
      render();
      toast('اتسجل ' + min + ' دقيقة');
      return;
    }
    if (act === 'study-log-custom') { openSheet('study-log'); return; }
    if (act === 'log-track') {
      sessionTrack = el.dataset.track || '';
      renderSheet();
      return;
    }
    if (act === 'save-session') {
      const hv = parseFloat(($('#log-hours') || {}).value);
      if (!isFinite(hv) || hv <= 0) { toast('اكتب عدد ساعات صحيح'); return; }
      const dv = ($('#log-date') || {}).value;
      addSession(Math.round(hv * 60), sessionTrack, dv || isoDay());
      closeSheet(); render();
      toast('اتسجلت الجلسة');
      return;
    }
    if (act === 'session-del') {
      state.study.sessions = state.study.sessions.filter((x) => x.id !== id);
      save(); render();
      return;
    }

    if (act === 'save-settings') {
      const l = parseInt(($('#set-long') || {}).value, 10);
      const sh = parseInt(($('#set-short') || {}).value, 10);
      const g = parseInt(($('#set-goal') || {}).value, 10);
      const h = parseFloat(($('#set-hours') || {}).value);
      if (isFinite(l) && l > 0) state.settings.longTarget = l;
      if (isFinite(sh) && sh > 0) state.settings.shortTarget = sh;
      if (isFinite(g) && g > 0) state.settings.subGoal = g;
      if (isFinite(h) && h >= 0.5) state.study.weeklyHours = h;
      save(); render(); renderSheet();
      toast('اتحفظت الأهداف');
      return;
    }
    if (act === 'backup') { backup(); return; }
    if (act === 'restore') {
      const f = $('#restore-file');
      if (f) f.click();
      return;
    }
    if (act === 'install') {
      if (installPrompt) {
        installPrompt.prompt();
        installPrompt = null;
      } else {
        toast('من قايمة المتصفح: تثبيت التطبيق');
      }
      return;
    }
    if (act === 'reset') {
      if (!window.confirm('هيتم مسح كل الفيديوهات والأفكار والقراءات وحركات الفلوس والمذاكرة من الجهاز. متأكد؟')) return;
      state = blank();
      save(); render(); renderSheet();
      toast('اتمسحت كل البيانات');
      return;
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'restore-file' && e.target.files && e.target.files[0]) {
      restoreFrom(e.target.files[0]);
      e.target.value = '';
      return;
    }
    if (e.target.id === 'v-title') {
      const v = state.videos.find((x) => x.id === openId);
      if (!v) return;
      const t = e.target.value.trim();
      if (t) { v.title = t; save(); render(); }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'idea-input') { e.preventDefault(); document.querySelector('[data-act="idea-add"]').click(); }
    else if (e.target.id === 'new-title') { e.preventDefault(); document.querySelector('[data-act="save-video"]').click(); }
    else if (e.target.id === 'sub-input') { e.preventDefault(); document.querySelector('[data-act="sub-add"]').click(); }
    else if (e.target.id === 'money-amount' || e.target.id === 'money-note') { e.preventDefault(); const b = document.querySelector('[data-act="money-add"]'); if (b) b.click(); }
    else if (e.target.id === 'mod-title') { e.preventDefault(); const b = document.querySelector('[data-act="save-module"]'); if (b) b.click(); }
    else if (e.target.id === 'log-hours') { e.preventDefault(); const b = document.querySelector('[data-act="save-session"]'); if (b) b.click(); }
    else if (e.target.id === 'goal-target' || e.target.id === 'goal-saved') { e.preventDefault(); const b = document.querySelector('[data-act="save-goal"]'); if (b) b.click(); }
    else if (e.target.id === 'edit-amount' || e.target.id === 'edit-note') { e.preventDefault(); const b = document.querySelector('[data-act="save-money-edit"]'); if (b) b.click(); }
    else if (e.target.id && e.target.id.indexOf('new-cat-') === 0) { e.preventDefault(); const b = document.querySelector('[data-act="cat-add"]'); if (b) b.click(); }
  });

  $('#sheet-close').addEventListener('click', closeSheet);
  $('#scrim').addEventListener('click', closeSheet);
  $('#btn-settings').addEventListener('click', () => openSheet('settings'));
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheetKind) closeSheet(); });

  /* ---------------- boot ---------------- */
  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* offline غير متاح */ });
    });
  }
})();
