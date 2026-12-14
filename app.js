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

  /* ---------------- state ---------------- */
  function blank() {
    return { version: 1, videos: [], ideas: [], subs: [], settings: { longTarget: 2, shortTarget: 4, subGoal: 1000 } };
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
    return {
      version: 1,
      videos: videos,
      ideas: ideas,
      subs: subs,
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
          <p class="tiny muted" style="margin-top:10px">الهدف: ${nf(s.longTarget)} فيديو لونج و${nf(s.shortTarget)} شورتس كل شهر.</p>
        </div>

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
    const html = view === 'plan' ? viewPlan() : view === 'ideas' ? viewIdeas() : view === 'subs' ? viewSubs() : viewHome();
    host.innerHTML = html;
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
    $('#brand-sub').textContent = view === 'plan' ? monthLabel(planMonth) : view === 'ideas' ? 'بنك الأفكار' : view === 'subs' ? 'متابعة المشتركين' : 'خطة الشهر';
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

  /* ---------------- sheets ---------------- */
  function openSheet(kind, id) {
    sheetKind = kind;
    openId = id || null;
    renderSheet();
    $('#scrim').hidden = false;
    $('#sheet').hidden = false;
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
          <p class="hint" style="margin-top:6px">بيمسح كل الفيديوهات والأفكار وقراءات المشتركين من الجهاز.</p>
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
      if (!src || (!Array.isArray(src.videos) && !Array.isArray(src.ideas) && !Array.isArray(src.subs))) {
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

    if (act === 'save-settings') {
      const l = parseInt(($('#set-long') || {}).value, 10);
      const sh = parseInt(($('#set-short') || {}).value, 10);
      const g = parseInt(($('#set-goal') || {}).value, 10);
      if (isFinite(l) && l > 0) state.settings.longTarget = l;
      if (isFinite(sh) && sh > 0) state.settings.shortTarget = sh;
      if (isFinite(g) && g > 0) state.settings.subGoal = g;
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
      if (!window.confirm('هيتم مسح كل الفيديوهات والأفكار والقراءات من الجهاز. متأكد؟')) return;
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
