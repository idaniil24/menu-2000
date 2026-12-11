{
  const D = window.MENU_DATA, A = window.MENU_ART;
  const SID = 140299;
  const SHOP = 'https://web.kuper.ru/perekrestok?sid=' + SID;
  const prodUrl = (p) => p.slug ? 'https://web.kuper.ru/product/' + p.slug + '?sid=' + SID : searchUrl(p.sq || p.t);
  const searchUrl = (q) => 'https://web.kuper.ru/perekrestok/search?sid=' + SID + '&q=' + encodeURIComponent(q);
  const lentaUrl = (q) => 'https://lenta.com/search/?searchText=' + encodeURIComponent(q);
  const WHERE = { k: 'Купер', l: 'Лента' };
  const SLOTS = [['b', 'Завтрак'], ['l', 'Обед'], ['s', 'Перекус'], ['d', 'Ужин'], ['e', 'Вечер']];
  const SLOT_N = Object.fromEntries(SLOTS);
  const SLOT_GEN = { b: 'завтрак', l: 'обед', s: 'перекус', d: 'ужин', e: 'десерт' };
  const DAYS_ACC = ['в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу', 'в воскресенье'];
  const TYPE = { b: 'b', l: 'm', s: 's', d: 'm', e: 'e' };
  const TYPE_N = { b: 'Завтраки', m: 'Обеды и ужины', s: 'Перекусы', e: 'Вечерний десерт' };
  const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const DAYS_DAT = ['понедельнику', 'вторнику', 'среде', 'четвергу', 'пятнице', 'субботе', 'воскресенью'];
  const DAYS_GEN = ['понедельника', 'вторника', 'среды', 'четверга', 'пятницы', 'субботы', 'воскресенья'];
  const DAYS_F = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const DISH = Object.fromEntries(D.DISHES.map((d) => [d.id, d]));
  const LS_KEY = 'menu.state.v1', LS_CHECK = 'menu.checked.v1';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el) => (el || document).querySelector(s);
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
  const dec = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* без хранилища тоже работаем */ } }
  };
  const ICON = {
    swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /* ---------- состояние ---------- */
  function defaults() { return { v: 1, weeks: clone(D.WEEKS), cur: 0, her: 0.8, two: { b: 1, l: 1, s: 1, d: 1, e: 1 }, kcal: 2000, prod: {}, where: {} }; }
  const ALIAS = { e_apple: 'e_zef' }; // убранные блюда → чем заменить в сохранённых неделях
  function slotVal(v, k, fallback) {
    const arr = Array.isArray(v) ? v.slice() : [];
    if (ALIAS[arr[0]]) arr[0] = ALIAS[arr[0]];
    const id = DISH[arr[0]] && DISH[arr[0]].t === TYPE[k] ? arr[0] : fallback[0];
    const d = DISH[id];
    if (!d.sides) return [id];
    return [id, d.sides.includes(arr[1]) ? arr[1] : d.sides[0]];
  }
  function valid(st) {
    if (!st || typeof st !== 'object' || !Array.isArray(st.weeks) || !st.weeks.length) return null;
    const out = defaults();
    out.weeks = st.weeks.slice(0, 30).map((w, i) => ({
      name: w && typeof w.name === 'string' ? w.name.slice(0, 40) : 'Неделя ' + (i + 1),
      days: Array.from({ length: 7 }, (_, di) => {
        const d = (w && Array.isArray(w.days) && w.days[di]) || {};
        const o = {};
        for (const [k] of SLOTS) o[k] = slotVal(d[k], k, D.WEEKS[0].days[di][k]);
        return o;
      })
    }));
    out.cur = Math.min(Math.max(0, st.cur | 0), out.weeks.length - 1);
    if (typeof st.her === 'number') out.her = Math.min(1, Math.max(0.3, st.her));
    if (st.two && typeof st.two === 'object') for (const [k] of SLOTS) out.two[k] = st.two[k] ? 1 : 0;
    if (typeof st.kcal === 'number' && st.kcal >= 1200 && st.kcal <= 4000) out.kcal = Math.round(st.kcal);
    if (st.prod && typeof st.prod === 'object') for (const k in st.prod) if (D.ING[k] && Number.isInteger(st.prod[k]) && st.prod[k] >= 0 && st.prod[k] < D.ING[k].pr.length) out.prod[k] = st.prod[k];
    if (st.where && typeof st.where === 'object') for (const k in st.where) if (D.ING[k] && st.where[k] === 'l') out.where[k] = 'l';
    return out;
  }
  let S = null;
  try { S = valid(JSON.parse(ls.get(LS_KEY) || 'null')); } catch (e) { S = null; }
  if (!S) S = defaults();
  let checked = {};
  try { checked = JSON.parse(ls.get(LS_CHECK) || '{}') || {}; } catch (e) { checked = {}; }
  const week = () => S.weeks[S.cur];

  /* ---------- расчёты ---------- */
  const prodOf = (ing) => D.ING[ing].pr[S.prod[ing] || 0] || D.ING[ing].pr[0];
  const nut = (ing) => { const p = prodOf(ing); return p.k != null ? p : D.ING[ing]; };
  function ingList(id, side) {
    const d = DISH[id]; let l = d.ing.slice(); if (d.sides && side && D.SIDES[side]) l = l.concat(D.SIDES[side].ing);
    return l.map(([ing, q]) => { const pq = prodOf(ing).pq; return pq ? [ing, q * pq] : [ing, q]; });
  }
  // Блюдо с выбором продукта (рыба): короткое имя выбранного варианта и данные для картинки
  const pickOf = (id) => { const d = DISH[id]; return d.pick ? prodOf(d.pick) : null; };
  const svgOf = (id, side, cls) => { const p = pickOf(id); return A.svg(id, side, cls, p ? { red: !!p.red, } : null); };
  const whereOf = (ing) => S.where[ing] === 'l' ? 'l' : 'k';
  function macros(id, side) {
    const t = { k: 0, p: 0, f: 0, c: 0 };
    for (const [ing, q] of ingList(id, side)) { const n = nut(ing), m = D.ING[ing].u === 'pcs' ? q : q / 100; t.k += n.k * m; t.p += n.p * m; t.f += n.f * m; t.c += n.c * m; }
    return t;
  }
  function dayTot(day) { const t = { k: 0, p: 0 }; for (const [k] of SLOTS) { const m = macros(day[k][0], day[k][1]); t.k += m.k; t.p += m.p; } return t; }
  const mult = (k) => 1 + (S.two[k] ? S.her : 0);

  function cookPlan(w) {
    const ev = [], open = {};
    w.days.forEach((day, di) => {
      for (const [k] of SLOTS) {
        const [id, side] = day[k], d = DISH[id];
        if (d.quick) continue;
        const occ = { di, k, side };
        const cur = open[id];
        if (d.keeps > 0 && cur && di - cur.cook <= d.keeps) { cur.occ.push(occ); continue; }
        const e = { id, cook: k === 'd' ? di : di - 1, when: k === 'd' ? 'к ужину' : 'вечером', occ: [occ] };
        if (d.keeps === 0 && k !== 'd') { e.cook = di; e.when = 'утром'; }
        ev.push(e);
        if (d.keeps > 0) open[id] = e; else delete open[id];
      }
    });
    const rank = { 'утром': 0, 'к ужину': 1, 'вечером': 2 };
    return ev.sort((a, b) => a.cook - b.cook || rank[a.when] - rank[b.when]);
  }
  function eventOf(di, k) { return cookPlan(week()).find((e) => e.occ.some((o) => o.di === di && o.k === k)); }

  /* ---------- порции, свежесть, остатки ---------- */
  const DELIV = -1; // продукты приезжают в воскресенье перед неделей
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
  // Сколько порций в одной готовке, сколько продуктов на неё и до какого дня есть
  function batchInfo(e) {
    const me = e.occ.length, her = e.occ.filter((o) => S.two[o.k]).length, need = {};
    e.occ.forEach((o) => { const m = mult(o.k); for (const [ing, q] of ingList(e.id, o.side)) need[ing] = (need[ing] || 0) + q * m; });
    return { me, her, n: me + her, need, last: Math.max(...e.occ.map((o) => o.di)) };
  }
  const lifeOf = (ing) => { const p = prodOf(ing); return p.frozen ? 0 : (p.life || D.ING[ing].life || 0); };
  // Продукты, которые не доживут в холодильнике до дня готовки: их морозим сразу или докупаем позже
  function freshness(w) {
    const uses = {};
    const add = (ing, day, q, id) => (uses[ing] = uses[ing] || []).push({ day, q, id });
    cookPlan(w).forEach((e) => { const b = batchInfo(e); for (const ing in b.need) add(ing, e.cook, b.need[ing], e.id); });
    w.days.forEach((day, di) => { for (const [k] of SLOTS) { const [id, side] = day[k]; if (!DISH[id].quick) continue; const m = mult(k); for (const [ing, q] of ingList(id, side)) add(ing, di, q * m, id); } });
    const res = {};
    for (const ing in uses) {
      const life = lifeOf(ing); if (!life) continue;
      const late = uses[ing].filter((u) => u.day - DELIV > life);
      if (!late.length) continue;
      res[ing] = { q: late.reduce((t, u) => t + u.q, 0), from: Math.min(...late.map((u) => u.day)), late, freeze: !!D.ING[ing].freeze };
    }
    return res;
  }
  // Что останется от упаковок и куда это деть
  function leftover(ing, qty) {
    const I = D.ING[ing], p = prodOf(ing);
    if (I.cat === 'pantry' || p.kg || !p.w || !(I.life || I.freeze) || p.frozen) return null;
    const packs = Math.max(1, Math.ceil(qty / p.w - 0.07)), left = packs * p.w - qty;
    if (left < Math.max(p.w * 0.2, I.u === 'pcs' ? 2 : 60)) return null;
    const wk = week(), inWeek = new Set(wk.days.flatMap((d) => SLOTS.map(([k]) => d[k][0])));
    const mainOf = (d) => d.ing.filter(([i]) => D.ING[i].cat !== 'pantry').sort((x, y) => y[1] * (D.ING[y[0]].u === 'pcs' ? 50 : 1) - x[1] * (D.ING[x[0]].u === 'pcs' ? 50 : 1))[0][0];
    const cands = D.DISHES.filter((d) => mainOf(d) === ing).sort((a, b) => (inWeek.has(b.id) ? 1 : 0) - (inWeek.has(a.id) ? 1 : 0));
    let tip = '';
    for (const d of cands) {
      const per = d.ing.find(([i]) => i === ing)[1] * (prodOf(ing).pq || 1) * (1 + S.her);
      const meals = Math.floor(left / per);
      if (meals >= 1 && d.t === 'm') { tip = `хватит ещё на ${meals} ${plural(meals, 'приём', 'приёма', 'приёмов')} «${d.n}» на двоих: поставь в план или заморозь`; break; }
      if (meals >= 1) { tip = `хватит ещё на ${meals} ${plural(meals, 'раз', 'раза', 'раз')} «${d.n}»`; break; }
    }
    if (!tip) tip = I.cat === 'meat' || I.cat === 'fish' ? 'заморозь до следующей недели' : I.freeze ? 'заморозь, пригодится на следующей неделе' : 'доешь в перекус или добавь в завтрак';
    return { left, packs, txt: (I.u === 'pcs' ? Math.round(left) + ' шт.' : massTxt(left, I.u)), tip };
  }

  function shopping(w) {
    const need = {};
    w.days.forEach((day) => { for (const [k] of SLOTS) { const m = mult(k); for (const [ing, q] of ingList(day[k][0], day[k][1])) need[ing] = (need[ing] || 0) + q * m; } });
    return need;
  }
  function buy(ing, qty) {
    const I = D.ING[ing], p = prodOf(ing);
    if (p.kg) { const g = Math.max(qty, I.min || 0); return { txt: '≈ ' + massTxt(g, 'g'), cost: (g / 1000) * p.price }; }
    const packs = Math.max(1, Math.ceil(qty / p.w - 0.07));
    return { txt: packs + ' уп.', cost: packs * p.price };
  }
  function shopTotal(w) { let t = 0; const need = shopping(w); for (const ing in need) if (D.ING[ing].cat !== 'pantry') t += buy(ing, need[ing]).cost; return t; }

  function massTxt(q, u) {
    if (u === 'ml') return q >= 1000 ? dec(q / 1000) + ' л' : fmt(q >= 50 ? Math.round(q / 10) * 10 : q) + ' мл';
    if (q >= 1000) return dec(q / 1000) + ' кг';
    return fmt(q >= 50 ? Math.round(q / 5) * 5 : Math.max(1, q)) + ' г';
  }
  function qtyTxt(ing, q) {
    const I = D.ING[ing];
    if (I.hideQty) return 'по вкусу';
    if (I.cup) return Math.max(1, Math.round(q)) + ' чаш.';
    if (I.u === 'pcs') { const r = Math.max(0.25, Math.round(q * 4) / 4); return (r < 1 ? { 0.25: '¼', 0.5: '½', 0.75: '¾' }[r] : Math.round(q)) + ' шт.'; }
    if (ing === 'garlic') return Math.max(1, Math.round(q / 5)) + ' зубч.';
    if (I.spoon && q < I.spoon[0] * 6) { const n = Math.max(0.5, Math.round((q / I.spoon[0]) * 2) / 2); return dec(n) + ' ' + I.spoon[1]; }
    return massTxt(q, I.u);
  }
  const kc = (id, side) => fmt(macros(id, side).k);

  /* ---------- генератор недели ---------- */
  function shuffle(a) { return a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]); }
  function genOnce() {
    const batch = shuffle(D.DISHES.filter((d) => d.tag === 'batch').map((d) => d.id));
    const [a, b, c, dd, e] = batch;
    const fish = shuffle(D.DISHES.filter((d) => d.tag === 'fish').map((d) => d.id));
    const fun = shuffle(D.DISHES.filter((d) => d.tag === 'fun').map((d) => d.id));
    const bf = shuffle(D.DISHES.filter((d) => d.t === 'b').map((d) => d.id)).slice(0, 3);
    const ci = bf.indexOf('b_cass'); if (ci > -1 && ci !== 2) { bf[ci] = bf[2]; bf[2] = 'b_cass'; }
    const brk = [bf[0], bf[1], bf[0], bf[1], bf[2], bf[2], bf[2]];
    const L = [a, a, b, c, c, dd, dd], Dn = [fish[0], b, c, fish[1 % fish.length], fun[0], fun[1 % fun.length], e];
    const snacks = D.DISHES.filter((d) => d.t === 's').map((d) => d.id);
    const eve = ['e_yog', 'e_yog', 'e_yog', 'e_zef', 'e_choc', 'e_kefir'];
    const cnt = {};
    const mk = (id) => {
      const d = DISH[id]; if (!d.sides) return [id];
      const opts = d.sides.filter((x) => x !== 'none');
      if (!opts.length || id === 'm_bolo' || d.tag === 'fun') return [id, d.sides[0]];
      const n = cnt[id] || 0; cnt[id] = n + 1; return [id, opts[n % opts.length]];
    };
    let prev = '';
    return Array.from({ length: 7 }, (_, i) => {
      let s; do { s = snacks[Math.floor(Math.random() * snacks.length)]; } while (s === prev); prev = s;
      return { b: [brk[i]], l: mk(L[i]), s: [s], d: mk(Dn[i]), e: [eve[Math.floor(Math.random() * eve.length)]] };
    });
  }
  // Несколько попыток: берём неделю, где самый тяжёлый день не выше потолка; иначе облегчаем перекус и вечер.
  function genWeek() {
    const cap = S.kcal - 30;
    const peak = (days) => Math.max(...days.map((d) => dayTot(d).k));
    let best = null, bestPeak = Infinity;
    for (let i = 0; i < 40; i++) {
      const w = genOnce(), p = peak(w);
      if (p < bestPeak) { best = w; bestPeak = p; }
      if (p <= cap) break;
    }
    best.forEach((d) => { if (dayTot(d).k > cap) { d.e = ['e_kefir']; if (dayTot(d).k > cap) d.s = ['s_yog']; } });
    return best;
  }

  /* ---------- сохранение ---------- */
  let dbDoc = null, dbReady = false, lastRemote = '', saveTimer = 0, syncState = 'local', writing = false, again = false;
  function flush() {
    if (!dbDoc || !dbReady) return;
    if (writing) { again = true; return; }
    const now = JSON.stringify(S);
    if (now === lastRemote) return;
    lastRemote = now; writing = true;
    Promise.resolve().then(() => dbDoc.set({ s: now, t: Date.now() }))
      .then(() => setSync('shared'), () => setSync('local'))
      .then(() => { writing = false; if (again) { again = false; flush(); } });
  }
  function save() {
    ls.set(LS_KEY, JSON.stringify(S));
    if (room.code) schedulePush();
    if (!dbDoc || !dbReady) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 600);
  }
  function saveChecked() { ls.set(LS_CHECK, JSON.stringify(checked)); if (room.code) schedulePush(); }
  function setSync(x) { syncState = x; const el = $('#sync'); if (el) el.textContent = syncText(); }
  const syncText = () => room.code ? (room.err || `Общий план с кодом ${room.code}: изменения видны на обоих телефонах через пару секунд.`) : syncState === 'shared' ? 'План сохраняется на всех устройствах, где открыта эта страница.' : 'План сохраняется в этом браузере.';

  /* ---------- общий план на двоих через свой сервер (server/sync.py) ---------- */
  const API = String(window.MENU_SYNC_URL || '').replace(/\/+$/, '');
  const LS_ROOM = 'menu.room.v1', CODE_RE = /^[a-z2-9]{12}$/;
  const serverOn = () => !!API && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
  const room = { code: '', rev: -1, busy: false, dirty: false, err: '', last: '' };
  if (serverOn() && CODE_RE.test(ls.get(LS_ROOM) || '')) room.code = ls.get(LS_ROOM);
  const inviteCode = (() => { try { const c = new URLSearchParams(location.search).get('room') || ''; return CODE_RE.test(c) ? c : ''; } catch (e) { return ''; } })();
  const payload = () => ({ state: S, checked });
  const shareLink = () => location.origin + location.pathname + '?room=' + room.code;
  async function api(method, path, body) {
    const r = await fetch(API + path, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
    return { status: r.status, j };
  }
  function applyRemote(data) {
    const st = valid(data && data.state);
    if (!st) return false;
    S = st; checked = data.checked && typeof data.checked === 'object' ? data.checked : {};
    ls.set(LS_KEY, JSON.stringify(S)); ls.set(LS_CHECK, JSON.stringify(checked));
    room.last = JSON.stringify(payload());
    if (!modal) render();
    return true;
  }
  async function pull() {
    if (!room.code || room.busy || room.dirty) return;
    room.busy = true;
    try {
      const { status, j } = await api('GET', '/api/rooms/' + room.code);
      if (status === 404) room.err = 'Общий план с этим кодом не найден на сервере. Отключись и создай новый.';
      else if (status !== 200) throw new Error(status);
      else { room.err = ''; if (j.rev !== room.rev) { room.rev = j.rev; if (!applyRemote(j.data)) room.dirty = true; } }
    } catch (e) { room.err = 'Нет связи с сервером: план сохраняется на этом телефоне и уйдёт, когда связь появится.'; }
    room.busy = false; setSync('room');
  }
  async function push() {
    if (!room.code) return;
    if (room.busy) { schedulePush(); return; }
    const now = JSON.stringify(payload());
    if (now === room.last) { room.dirty = false; return; }
    room.busy = true;
    try {
      const { status, j } = await api('PUT', '/api/rooms/' + room.code, { rev: room.rev, data: payload() });
      if (status === 200) { room.rev = j.rev; room.last = now; room.err = ''; room.dirty = false; }
      else if (status === 409) { room.rev = j.rev; room.dirty = false; room.busy = false; applyRemote(j.data); toast('План только что поменяли на другом телефоне. Показываю свежую версию, повтори своё изменение.'); }
      else throw new Error(status);
    } catch (e) { room.err = 'Нет связи с сервером: изменения сохранены на этом телефоне и уйдут, когда связь появится.'; }
    room.busy = false; setSync('room');
  }
  let pushTimer = 0;
  function schedulePush() { room.dirty = true; clearTimeout(pushTimer); pushTimer = setTimeout(push, 500); }
  async function createRoom() {
    const { status, j } = await api('POST', '/api/rooms');
    if (status !== 201 || !CODE_RE.test(j.code || '')) throw new Error(status);
    room.code = j.code; room.rev = j.rev; room.last = ''; ls.set(LS_ROOM, room.code);
    await push();
  }
  async function joinRoom(code) {
    const { status, j } = await api('GET', '/api/rooms/' + code);
    if (status === 404) return 'none';
    if (status !== 200) throw new Error(status);
    room.code = code; room.rev = j.rev; room.err = ''; ls.set(LS_ROOM, code);
    if (!applyRemote(j.data)) { room.last = ''; await push(); }
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ничего */ }
    return 'ok';
  }
  function roomBlock() {
    if (!serverOn()) return '';
    if (room.code) return `<fieldset class="set room"><legend>Общий план на двоих</legend><p>Код: <b class="code">${esc(room.code)}</b></p><p class="mut">Отправь ссылку девушке: она откроет её у себя и нажмёт «Подключиться». Меню, покупки и отметки «куплено» станут общими.</p><div class="acts"><button type="button" class="btn" data-roomcopy>Скопировать ссылку</button><button type="button" class="ghost" data-roomleave>Отключиться</button></div><p class="mut small">${esc(shareLink())}</p></fieldset>`;
    return `<fieldset class="set room"><legend>Общий план на двоих</legend><p class="mut">Одно меню и один список покупок на два телефона: что отметил один, видит второй.</p><div class="acts"><button type="button" class="btn" data-roomnew>Создать общий план</button></div><label for="roomcode">Или введи код со второго телефона</label><div class="place"><input id="roomcode" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="12" placeholder="12 букв и цифр"><button type="button" class="ghost" data-roomjoin>Подключиться</button></div><p class="mut small">При подключении план на этом телефоне заменится общим.</p></fieldset>`;
  }
  const inviteBar = () => serverOn() && inviteCode && inviteCode !== room.code ? `<div class="invite"><p><b>Тебя позвали в общий план.</b> Меню и покупки будут общими с тем, кто прислал ссылку. План на этом телефоне заменится общим.</p><button type="button" class="btn" data-roomjoin="${inviteCode}">Подключиться</button></div>` : '';
  if (serverOn()) {
    setInterval(() => { if (!room.code || document.visibilityState !== 'visible') return; if (room.dirty) push(); else pull(); }, 4000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    if (room.code) setTimeout(pull, 0);
  }

  /* ---------- общий интерфейс ---------- */
  let tab = 'plan', modal = null, filter = 'all', undo = null;
  const TABS = [['plan', 'План'], ['cook', 'Готовка'], ['shop', 'Покупки'], ['dishes', 'Блюда'], ['rules', 'Правила']];

  function render() {
    $('#tabs').innerHTML = TABS.map(([id, n]) => `<button type="button" data-tab="${id}" class="${tab === id ? 'on' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${n}</button>`).join('');
    const showWeeks = tab === 'plan' || tab === 'cook' || tab === 'shop';
    const wb = $('#weekbar');
    wb.hidden = !showWeeks;
    if (showWeeks) wb.innerHTML = `<div class="weeks">${S.weeks.map((w, i) => `<button type="button" class="chip ${i === S.cur ? 'on' : ''}" data-week="${i}">${esc(w.name)}</button>`).join('')}<button type="button" class="chip add" data-newweek>+ Новая неделя</button></div><div class="wact"><button type="button" class="ghost" data-shuffle>Перемешать неделю</button>${S.weeks.length > 1 ? '<button type="button" class="ghost" data-delweek>Удалить неделю</button>' : ''}</div>`;
    const v = $('#view');
    v.innerHTML = inviteBar() + (tab === 'plan' ? viewPlan() : tab === 'cook' ? viewCook() : tab === 'shop' ? viewShop() : tab === 'dishes' ? viewDishes() : viewRules());
    if (modal) renderModal();
  }

  function stats() {
    const w = week(), tots = w.days.map(dayTot);
    const avg = tots.reduce((s, t) => s + t.k, 0) / 7, avgP = tots.reduce((s, t) => s + t.p, 0) / 7;
    const cooks = cookPlan(w).length;
    return `<div class="stats"><div><b>≈ ${fmt(avg)}</b><span>ккал в день у тебя</span></div><div><b>≈ ${fmt(avgP)} г</b><span>белка в день</span></div><div><b>≈ ${fmt(shopTotal(w))} ₽</b><span>продукты на неделю${S.two.d ? ' на двоих' : ''}</span></div><div><b>${cooks}</b><span>раз к плите за неделю</span></div></div>`;
  }

  function viewPlan() {
    const w = week();
    const days = w.days.map((day, di) => {
      const t = dayTot(day), pct = Math.min(100, (t.k / S.kcal) * 100);
      const cls = t.k > S.kcal ? 'over' : t.k > S.kcal - 100 ? 'near' : '';
      return `<article class="day"><header><h3>${DAYS_F[di]}</h3><p class="kc ${cls}"><b>${fmt(t.k)}</b> ккал · ${fmt(t.p)} г белка</p><div class="bar ${cls}"><i style="width:${pct.toFixed(1)}%"></i></div></header><ul>${SLOTS.map(([k, n]) => {
        const [id, side] = day[k], d = DISH[id];
        const pk = pickOf(id);
        const sideTxt = d.sides && side && side !== 'none' ? (side === 'pasta' && prodOf('pasta').sn ? prodOf('pasta').sn : D.SIDES[side].n).toLowerCase() + ' · ' : '';
        const sub = (pk && pk.sn ? pk.sn.toLowerCase() + ' · ' : '') + sideTxt + kc(id, side) + ' ккал';
        return `<li class="slot"><button type="button" class="sl" data-open="${di}:${k}"><span class="lab">${n}</span>${svgOf(id, side, 'art sm')}<span class="nm"><b>${esc(d.n)}</b><small>${sub}</small></span></button><button type="button" class="sw" data-swap="${di}:${k}" aria-label="Заменить: ${esc(n)}, ${DAYS_F[di]}" title="Заменить на другое">${ICON.swap}</button></li>`;
      }).join('')}</ul></article>`;
    }).join('');
    return `${stats()}<p class="hint">Нажми на блюдо — откроется рецепт, продукты и замены. Стрелки справа меняют блюдо на случайное из того же раздела.</p><div class="days">${days}</div>`;
  }

  function dayLabel(i) { return i < 0 ? 'Воскресенье, перед неделей' : DAYS_F[i]; }
  function viewCook() {
    const w = week(), ev = cookPlan(w), fr = freshness(w);
    const items = ev.map((e, i) => ({ day: e.cook, rank: { 'утром': 1, 'к ужину': 2, 'вечером': 3 }[e.when], e, i }));
    // напоминания: разморозить то, что заморозили после доставки, и магазинную замороженную рыбу
    ev.forEach((e) => {
      const b = batchInfo(e);
      for (const ing in b.need) {
        const I = D.ING[ing], p = prodOf(ing);
        if (I.cat !== 'meat' && I.cat !== 'fish') continue;
        const f = fr[ing];
        if (f && f.freeze && f.late.some((u) => u.day === e.cook && u.id === e.id)) items.push({ day: e.cook - 1, rank: 4, txt: `Вечером достань из морозилки: ${I.n.toLowerCase()}, ${qtyTxt(ing, b.need[ing])}. Переложи в холодильник, завтра «${DISH[e.id].n}».` });
        else if (p.frozen) items.push({ day: e.cook, rank: 0, txt: `Утром переложи из морозилки в холодильник: ${p.sn ? p.sn.toLowerCase() : 'рыба'}, ${qtyTxt(ing, b.need[ing])}. К ужину оттает.` });
      }
    });
    items.sort((x, y) => x.day - y.day || x.rank - y.rank);
    const groups = [];
    items.forEach((it) => { let g = groups[groups.length - 1]; if (!g || g.day !== it.day) groups.push(g = { day: it.day, list: [] }); g.list.push(it); });

    const freeze = Object.entries(fr).filter(([, f]) => f.freeze), later = Object.entries(fr).filter(([, f]) => !f.freeze);
    const after = `<section class="after"><h3>Сразу после доставки</h3>${freeze.length ? `<p>До дня готовки это в холодильнике не долежит. Разложи по пакетам и заморозь:</p><ul>${freeze.map(([ing, f]) => `<li><b>${esc(D.ING[ing].n)}</b> — ${qtyTxt(ing, f.q)} <span class="mut">для ${[...new Set(f.late.map((u) => (u.day < 0 ? 'Вс' : DAYS[u.day])))].join(', ')}</span></li>`).join('')}</ul><p class="mut small">Подпиши пакеты, на какой день. Накануне готовки здесь же будет напоминание достать.</p>` : '<p>Всё, что ты заказал, спокойно долежит в холодильнике до дня готовки. Морозить ничего не нужно.</p>'}${later.length ? `<p>А это лучше докупить ближе к делу, например в Ленте у дома:</p><ul>${later.map(([ing, f]) => `<li><b>${esc(D.ING[ing].n)}</b> — ${qtyTxt(ing, f.q)} <span class="mut">к ${f.from < 0 ? 'воскресенью' : DAYS_DAT[f.from]}</span></li>`).join('')}</ul>` : ''}</section>`;

    const need = shopping(w), lefts = Object.keys(need).map((ing) => [ing, leftover(ing, need[ing])]).filter(([, l]) => l);
    const tail = lefts.length ? `<section class="after"><h3>Что останется от упаковок</h3><ul>${lefts.map(([ing, l]) => `<li><b>${esc(D.ING[ing].n)}</b> — ~${l.txt}: ${esc(l.tip)}</li>`).join('')}</ul></section>` : '<section class="after"><h3>Что останется от упаковок</h3><p>Почти ничего: упаковки уходят целиком.</p></section>';

    return `<div class="sect"><h2>Когда что готовить</h2><p class="lead">Считаю, что продукты приезжают в воскресенье. Блюда, которые хранятся, готовишь сразу на несколько приёмов: в карточке видно, сколько порций, сколько продуктов взять и до какого дня съесть. Порция девушки — ${Math.round(S.her * 100)}% твоей. Миски, каши, перекусы и десерты собираются перед едой, их здесь нет.</p></div>${after}<ol class="cook">${groups.map((g) => `<li><h3>${dayLabel(g.day)}</h3><div class="evs">${g.list.map((it) => {
      if (!it.e) return `<p class="remind"><b>Не забудь</b>${esc(it.txt)}</p>`;
      const e = it.e, i = it.i, d = DISH[e.id], b = batchInfo(e);
      const occ = e.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(', ');
      const main = Object.keys(b.need).filter((ing) => D.ING[ing].cat !== 'pantry').sort((x, y) => (['meat', 'fish'].includes(D.ING[y].cat) ? 1 : 0) - (['meat', 'fish'].includes(D.ING[x].cat) ? 1 : 0) || b.need[y] - b.need[x]).slice(0, 4);
      const por = `${b.n} ${plural(b.n, 'порция', 'порции', 'порций')}${b.her ? ` (${b.me} тебе + ${b.her} ей)` : ''}`;
      const until = d.keeps && b.last > e.cook ? ` · разложи в ${b.n} ${plural(b.n, 'контейнер', 'контейнера', 'контейнеров')}, съесть до ${DAYS_GEN[b.last]}` : ' · есть сразу';
      return `<button type="button" class="ev" data-cook="${i}">${svgOf(e.id, e.occ[0].side, 'art md')}<span><small>${e.when}</small><b>${esc(d.n)}</b><span>${e.occ.length > 1 ? 'Сразу на ' + e.occ.length + ' приёма: ' : 'На '}${occ}</span><span class="por">${por}${until}</span><span class="mut">Возьми: ${main.map((ing) => esc(D.ING[ing].n.toLowerCase()) + ' ' + qtyTxt(ing, b.need[ing])).join(', ')}</span><span class="mut">${d.time} мин, из них руками ${d.act}</span></span></button>`;
    }).join('')}</div></li>`).join('')}</ol>${tail}`;
  }

  let shopView = 'all';
  function viewShop() {
    const need = shopping(week()), fr = freshness(week());
    const cats = Object.keys(D.CATS);
    const tot = { k: 0, l: 0 }, cnt = { k: 0, l: 0 };
    for (const ing in need) { const w = whereOf(ing); cnt[w]++; if (D.ING[ing].cat !== 'pantry') tot[w] += buy(ing, need[ing]).cost; }
    const sec = cats.map((cat) => {
      const ids = Object.keys(need).filter((i) => D.ING[i].cat === cat && (shopView === 'all' || whereOf(i) === shopView)).sort((a, b) => D.ING[a].n.localeCompare(D.ING[b].n, 'ru'));
      if (!ids.length) return '';
      const pantry = cat === 'pantry';
      return `<section class="cat"><h3>${D.CATS[cat]}</h3>${pantry ? '<p class="mut">Это расходуется медленно. Отметь, что уже есть, остальное докупи.</p>' : ''}<ul>${ids.map((ing) => {
        const I = D.ING[ing], p = prodOf(ing), b = buy(ing, need[ing]), w = whereOf(ing);
        const key = S.cur + ':' + ing, on = !!checked[key];
        const seg = `<div class="seg" role="group" aria-label="Где купить: ${esc(I.n)}">${Object.entries(WHERE).map(([x, n]) => `<button type="button" class="${w === x ? 'on' : ''}" data-where="${ing}:${x}" aria-pressed="${w === x}">${n}</button>`).join('')}</div>`;
        const alts = w === 'k' && I.pr.length > 1 ? `<label class="alt"><span>Товар</span><select data-prod="${ing}">${I.pr.map((x, i) => `<option value="${i}" ${i === (S.prod[ing] || 0) ? 'selected' : ''}>${esc(x.t)}${x.price ? ' — ' + (x.est ? '≈' : '') + dec(x.price) + ' ₽' + (x.kg ? '/кг' : '') : ''}</option>`).join('')}</select></label>` : '';
        const body = w === 'k'
          ? `<p class="rp"><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(p.t)}${ICON.out}</a>${p.price ? ` · ${p.est ? '≈ ' : ''}${dec(p.price)} ₽${p.kg ? ' за кг' : ''}` : ''}${p.note ? `<em>${esc(p.note)}</em>` : ''}</p>${alts}<a class="more" href="${searchUrl(I.q)}" target="_blank" rel="noopener">Другие варианты в Перекрёстке</a>`
          : `<p class="rp">Купить в Ленте у дома: ${esc(I.n.toLowerCase())}${I.pr.length > 1 || p.sn ? `, например «${esc(p.sn || p.t)}»` : ''}.<em>Цена — примерно, по Перекрёстку</em></p><a class="more" href="${lentaUrl(I.q)}" target="_blank" rel="noopener">Посмотреть в Ленте</a>`;
        const f = fr[ing], lo = leftover(ing, need[ing]);
        const notes = (f ? `<p class="fresh">${f.freeze ? `Не долежит до ${f.from < 0 ? 'Вс' : DAYS[f.from]}: ${qtyTxt(ing, f.q)} заморозь сразу после доставки.` : `Свежим не долежит: ${qtyTxt(ing, f.q)} докупи к ${f.from < 0 ? 'Вс' : DAYS[f.from]}, удобно в Ленте у дома.`}</p>` : '') + (lo ? `<p class="fresh lo">Останется ~${lo.txt}: ${esc(lo.tip)}.</p>` : '');
        return `<li class="row ${on ? 'done' : ''} ${w === 'l' ? 'lenta' : ''}"><label class="ck"><input type="checkbox" data-check="${key}" ${on ? 'checked' : ''} aria-label="${pantry ? 'Есть дома' : 'Куплено'}: ${esc(I.n)}"><span></span></label><div class="ri"><p class="rn"><b>${esc(I.n)}</b>${I.hideQty ? '' : `<span>нужно ${qtyTxt(ing, need[ing])}</span>`}</p>${body}${notes}${seg}</div>${pantry ? '' : `<div class="rc"><b>${b.txt}</b><span>${w === 'l' ? '≈ ' : ''}${fmt(b.cost)} ₽</span></div>`}</li>`;
      }).join('')}</ul></section>`;
    }).join('');
    const views = [['all', 'Всё'], ['k', 'Заказ в Купер · ' + cnt.k], ['l', 'В Ленте у дома · ' + cnt.l]];
    return `<div class="shophead"><div><h2>Список покупок</h2><p class="lead">${esc(week().name)} · ${S.two.b || S.two.l || S.two.d ? 'на двоих, её порция ' + Math.round(S.her * 100) + '% от твоей' : 'только на тебя'}. У каждого продукта выбери, где берёшь: заказ в Купере (Перекрёсток по твоему адресу) или докупка в Ленте у дома.</p></div><div class="total"><b>≈ ${fmt(tot.k + tot.l)} ₽</b><span>Купер ${fmt(tot.k)} ₽ · Лента ≈ ${fmt(tot.l)} ₽</span></div></div><div class="filters">${views.map(([id, n]) => `<button type="button" class="chip ${shopView === id ? 'on' : ''}" data-shopv="${id}">${n}</button>`).join('')}</div><div class="acts"><a class="btn" href="${SHOP}" target="_blank" rel="noopener">Открыть Перекрёсток ${ICON.out}</a><button type="button" class="ghost" data-allwhere="k">Всё в Купер</button><button type="button" class="ghost" data-allwhere="l">Всё в Ленту</button><button type="button" class="ghost" id="copy">Скопировать список</button><button type="button" class="ghost" id="uncheck">Снять отметки</button></div>${sec || '<p class="mut">Здесь пусто: все продукты отмечены для другого магазина.</p>'}<p class="mut small">Цены и наличие Перекрёстка на 11 декабря 2026, могут меняться; в Ленте цены другие, суммы по ней примерные. Упаковки округлены вверх; весовое — примерно.</p>`;
  }

  function viewDishes() {
    const list = D.DISHES.filter((d) => filter === 'all' || d.t === filter);
    const f = [['all', 'Все'], ['b', 'Завтраки'], ['m', 'Обеды и ужины'], ['s', 'Перекусы'], ['e', 'Вечер']];
    return `<div class="sect"><h2>Все блюда</h2><p class="lead">${D.DISHES.length} блюд, ничего сложнее котлет. Открой любое и поставь в план на нужный день.</p></div><div class="filters">${f.map(([id, n]) => `<button type="button" class="chip ${filter === id ? 'on' : ''}" data-filter="${id}">${n}</button>`).join('')}</div><div class="lib">${list.map((d) => {
      const side = d.sides ? d.sides[0] : undefined;
      return `<button type="button" class="card" data-dish="${d.id}">${svgOf(d.id, side, 'art lg')}<span class="ct">${TYPE_N[d.t]}</span><b>${esc(d.n)}</b><span>${esc(d.short)}</span><span class="mut">${kc(d.id, side)} ккал${side && side !== 'none' ? ' с гарниром' : ''} · ${d.time} мин</span></button>`;
    }).join('')}</div>`;
  }

  function viewRules() {
    const rules = [
      ['Не голодай дольше 4–5 часов', 'Перекус в 16–17 часов обязателен: он защищает от вечернего жора. Пропущенный обед почти гарантирует срыв вечером.'],
      ['Сладкое на вечер по плану', 'Вечерний десерт уже стоит в меню. Съел, почистил зубы, кухня закрыта.'],
      ['Дома нет пачек того, на чём срывает', 'Нет пачки, нечего и доедать. Сладкое только порционное, из меню.'],
      ['Сорвался — дальше по плану', 'Следующий приём ешь как обычно. Не голодай «в наказание»: голод запускает новый срыв.'],
      ['Тянет от стресса или скуки — подожди 10 минут', 'Вода или чай, выйти на улицу, отвлечься. Часто за 10 минут отпускает.'],
      ['Взвешивайся раз в неделю', 'В одно и то же утро, натощак. Вес скачет на ±1 кг от воды, смотри на тренд за месяц.'],
      ['Если срывы частые и ощущаются как потеря контроля', 'С этим хорошо работают психологи по пищевому поведению. Это не слабость, а нормальный инструмент.']
    ];
    return `<div class="rules"><section><h2>Как не сорваться</h2><ol class="rl">${rules.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join('')}</ol></section><section><h2>Настройки</h2><div class="set"><label for="kcal">Твой потолок, ккал в день</label><input id="kcal" type="number" inputmode="numeric" min="1200" max="4000" step="50" value="${S.kcal}"><p class="mut">Сейчас меню даёт 1 700–1 900 ккал и 110–155 г белка в день. Это дефицит около 400–600 ккал: примерно минус полкило в неделю без голода.</p></div><div class="set"><label for="her">Порция девушки: <b id="herv">${Math.round(S.her * 100)}%</b> от твоей</label><input id="her" type="range" min="50" max="100" step="5" value="${Math.round(S.her * 100)}"></div><fieldset class="set"><legend>Готовим на двоих</legend>${SLOTS.map(([k, n]) => `<label class="tg"><input type="checkbox" data-two="${k}" ${S.two[k] ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>${roomBlock()}<p class="mut small" id="sync">${syncText()}</p><p class="mut small">КБЖУ считаются по сырому весу: по этикеткам товаров, где они есть, иначе по таблицам калорийности. Это оценка, не лабораторный анализ.</p><button type="button" class="ghost" data-reset>Вернуть недели к исходным</button></section></div>`;
  }

  /* ---------- окно блюда ---------- */
  function openModal(m) { modal = m; renderModal(); document.body.classList.add('lock'); const x = $('#modal .x'); if (x) x.focus(); }
  function closeModal() { modal = null; const el = $('#modal'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('lock'); }
  function renderModal() {
    const el = $('#modal');
    const ctx = modal.di != null;
    const cur = ctx ? week().days[modal.di][modal.k] : null;
    const id = ctx ? cur[0] : modal.id;
    const d = DISH[id];
    const side = ctx ? cur[1] : (d.sides ? (modal.side || d.sides[0]) : undefined);
    const m = macros(id, side);
    let count, msum, about;
    if (ctx) {
      const e = d.quick ? null : eventOf(modal.di, modal.k);
      const occ = e ? e.occ : [{ di: modal.di, k: modal.k }];
      count = occ.length; msum = occ.reduce((s, o) => s + mult(o.k), 0);
      const her = occ.filter((o) => S.two[o.k]).length, n = count + her;
      about = (count > 1 ? `Готовь сразу на ${count} приёма: ${occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(', ')}. ` : '') + `Это ${n} ${plural(n, 'порция', 'порции', 'порций')}${her ? ` (${count} тебе + ${her} ей)` : ''}, «Купить всего» — на все сразу`;
    } else {
      count = modal.count || 1; msum = count * (1 + S.her);
    }
    const ings = ingList(id, side);
    const chooseIngs = [...new Set(ingList(id, side).map(([i]) => i))].filter((i) => D.ING[i].choose);
    const pickBlock = chooseIngs.map((ci) => { const cp = prodOf(ci); return `<div class="sides"><span>${D.ING[ci].choose}</span>${D.ING[ci].pr.map((x, i) => `<button type="button" class="chip ${i === (S.prod[ci] || 0) ? 'on' : ''}" data-pickprod="${ci}:${i}">${esc(x.sn || x.t)}</button>`).join('')}</div><p class="mut small pnote">${esc(cp.t)}${cp.note ? '. ' + esc(cp.note) : ''}. Выбор действует на все блюда недели и на список покупок.</p>`; }).join('');
    const sideBlock = pickBlock + (d.sides && d.sides.length > 1 ? `<div class="sides"><span>Гарнир</span>${d.sides.map((s) => `<button type="button" class="chip ${s === side ? 'on' : ''}" data-side="${s}">${D.SIDES[s].n}</button>`).join('')}</div>` : '');
    const cnt = ctx ? `<p class="mut">${about}.</p>` : `<div class="cnt"><span>Продукты на</span><button type="button" class="ghost sq" data-cnt="-1" aria-label="Меньше">−</button><b>${count}</b><button type="button" class="ghost sq" data-cnt="1" aria-label="Больше">+</button><span>${count === 1 ? 'приём' : count < 5 ? 'приёма' : 'приёмов'} на двоих</span></div>`;
    const rows = ings.map(([ing, q]) => { const I = D.ING[ing], p = prodOf(ing); return `<li><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(ing === 'fish' && p.sn ? 'Рыба: ' + p.sn.toLowerCase() : I.n)}</a><span>${qtyTxt(ing, q)}</span><span>${qtyTxt(ing, q * msum)}</span></li>`; }).join('');
    let tail;
    if (ctx) {
      const alts = D.DISHES.filter((x) => x.t === d.t && x.id !== id);
      tail = `<h3>Заменить ${SLOT_GEN[modal.k]} ${DAYS_ACC[modal.di]} на</h3><div class="alts">${alts.map((x) => { const s2 = x.sides ? x.sides[0] : undefined; return `<button type="button" class="alt-d" data-pick="${x.id}">${svgOf(x.id, s2, 'art sm')}<span><b>${esc(x.n)}</b><small>${kc(x.id, s2)} ккал</small></span></button>`; }).join('')}</div>`;
    } else {
      const slots = SLOTS.filter(([k]) => TYPE[k] === d.t);
      tail = `<h3>Поставить в план</h3><div class="place"><select id="pday" aria-label="День">${DAYS_F.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select><select id="pslot" aria-label="Приём пищи">${slots.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button type="button" class="btn" data-place>Поставить в «${esc(week().name)}»</button></div>`;
    }
    el.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mt"><button type="button" class="x" data-close aria-label="Закрыть">×</button><div class="mhead">${svgOf(id, side, 'art xl')}<div><p class="kick">${ctx ? SLOT_N[modal.k] + ' · ' + DAYS_F[modal.di] : TYPE_N[d.t]}</p><h2 id="mt">${esc(d.n)}</h2><p>${esc(d.short)}</p><p class="meta"><span>${d.time} мин, руками ${d.act}</span><span>${d.keeps ? 'хранится ' + d.keeps + ' дн.' : d.quick ? 'собирается перед едой' : 'есть сразу'}</span></p></div></div>${sideBlock}<div class="macro"><div><b>${fmt(m.k)}</b><span>ккал</span></div><div><b>${fmt(m.p)}</b><span>белки, г</span></div><div><b>${fmt(m.f)}</b><span>жиры, г</span></div><div><b>${fmt(m.c)}</b><span>углеводы, г</span></div><p>Твоя порция${side && side !== 'none' ? ' с гарниром' : ''}</p></div><h3>Что это за блюдо</h3><p>${esc(d.desc)}</p><h3>Продукты</h3>${cnt}<ul class="ing"><li class="ih"><span>Продукт</span><span>Твоя порция</span><span>Купить всего</span></li>${rows}</ul><h3>Как готовить</h3><ol class="steps">${d.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${d.tip ? `<p class="tip">${esc(d.tip)}</p>` : ''}${tail}</div>`;
    el.hidden = false;
  }

  /* ---------- действия ---------- */
  function toast(msg, fn) {
    undo = fn || null;
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${fn ? '<button type="button" data-undo>Отменить</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; undo = null; }, 6000);
  }
  function snapshot(msg) { const before = clone(S); return () => { S = before; save(); render(); toast(msg); }; }
  function setSlot(di, k, id) { const d = DISH[id]; week().days[di][k] = d.sides ? [id, d.sides[0]] : [id]; save(); }
  function setTab(t) { tab = t; try { history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; } render(); window.scrollTo(0, 0); }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, [data-close]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.close != null) { closeModal(); return; }
    if (ds.tab) { setTab(ds.tab); return; }
    if (ds.week) { S.cur = +ds.week; save(); render(); return; }
    if (ds.newweek != null) { S.weeks.push({ name: 'Неделя ' + (S.weeks.length + 1), days: genWeek() }); S.cur = S.weeks.length - 1; save(); render(); toast('Собрал новую неделю из библиотеки блюд'); return; }
    if (ds.shuffle != null) { const u = snapshot('Вернул как было'); week().days = genWeek(); save(); render(); toast('Неделя перемешана', u); return; }
    if (ds.delweek != null) { const u = snapshot('Неделя восстановлена'); const n = week().name; S.weeks.splice(S.cur, 1); S.cur = Math.max(0, S.cur - 1); save(); render(); toast('Удалил «' + n + '»', u); return; }
    if (ds.reset != null) { const u = snapshot('Вернул твои недели'); S.weeks = clone(D.WEEKS); S.cur = 0; save(); render(); toast('Недели сброшены к исходным', u); return; }
    if (ds.open) { const [di, k] = ds.open.split(':'); openModal({ di: +di, k }); return; }
    if (ds.swap) {
      const [di, k] = ds.swap.split(':'); const cur = week().days[+di][k][0];
      const pool = D.DISHES.filter((x) => x.t === TYPE[k] && x.id !== cur);
      const pickd = pool[Math.floor(Math.random() * pool.length)];
      const u = snapshot('Вернул как было'); setSlot(+di, k, pickd.id); render();
      toast(DAYS[+di] + ', ' + SLOT_GEN[k] + ': ' + pickd.n, u); return;
    }
    if (ds.dish) { openModal({ id: ds.dish, count: 1 }); return; }
    if (ds.cook) { const e = cookPlan(week())[+ds.cook]; if (e) openModal({ di: e.occ[0].di, k: e.occ[0].k }); return; }
    if (ds.side && modal) { if (modal.di != null) { week().days[modal.di][modal.k][1] = ds.side; save(); render(); } else { modal.side = ds.side; renderModal(); } return; }
    if (ds.pick && modal) { const u = snapshot('Вернул как было'); setSlot(modal.di, modal.k, ds.pick); render(); toast('Заменил на «' + DISH[ds.pick].n + '»', u); return; }
    if (ds.cnt && modal) { modal.count = Math.min(10, Math.max(1, (modal.count || 1) + +ds.cnt)); renderModal(); return; }
    if (ds.place != null && modal) { const di = +$('#pday').value, k = $('#pslot').value; const u = snapshot('Вернул как было'); setSlot(di, k, modal.id); if (modal.side && DISH[modal.id].sides) week().days[di][k][1] = modal.side; save(); closeModal(); render(); toast('Поставил в ' + DAYS[di] + ', ' + SLOT_GEN[k], u); return; }
    if (ds.filter) { filter = ds.filter; render(); return; }
    if (ds.pickprod) { const [ing, i] = ds.pickprod.split(':'); if (D.ING[ing] && D.ING[ing].pr[+i]) { S.prod[ing] = +i; save(); render(); } return; }
    if (ds.where) { const [ing, w] = ds.where.split(':'); if (w === 'l') S.where[ing] = 'l'; else delete S.where[ing]; save(); render(); return; }
    if (ds.allwhere) { const u = snapshot('Вернул как было'); const need = shopping(week()); for (const ing in need) { if (ds.allwhere === 'l') S.where[ing] = 'l'; else delete S.where[ing]; } save(); render(); toast(ds.allwhere === 'l' ? 'Всё перенёс в Ленту' : 'Всё перенёс в Купер', u); return; }
    if (ds.shopv) { shopView = ds.shopv; render(); return; }
    if (ds.roomnew != null) { t.disabled = true; createRoom().then(() => { render(); toast('Общий план создан. Отправь ссылку девушке'); }, () => { t.disabled = false; toast('Сервер не ответил, попробуй ещё раз'); }); return; }
    if (ds.roomjoin != null) {
      const inp = $('#roomcode'), code = (ds.roomjoin || (inp ? inp.value : '')).trim().toLowerCase();
      if (!CODE_RE.test(code)) { toast('Код — 12 латинских букв и цифр'); return; }
      t.disabled = true;
      joinRoom(code).then((r) => { if (r === 'none') { t.disabled = false; toast('Такого кода нет. Проверь, без пробелов'); } else { render(); toast('Подключились к общему плану'); } }, () => { t.disabled = false; toast('Сервер не ответил, попробуй ещё раз'); });
      return;
    }
    if (ds.roomleave != null) { room.code = ''; room.rev = -1; room.err = ''; ls.set(LS_ROOM, ''); render(); toast('Отключился. План остался на этом телефоне'); return; }
    if (ds.roomcopy != null) { const done = () => toast('Ссылка скопирована'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(shareLink()).then(done, () => toast('Не получилось скопировать, выдели ссылку ниже')); return; }
    if (ds.undo != null && undo) { const f = undo; undo = null; $('#toast').hidden = true; f(); return; }
    if (t.id === 'uncheck') { for (const key in checked) if (key.startsWith(S.cur + ':')) delete checked[key]; saveChecked(); render(); return; }
    if (t.id === 'copy') {
      const need = shopping(week());
      const lines = [week().name + ' — список покупок'];
      for (const [w, title] of [['k', 'ЗАКАЗ В КУПЕР'], ['l', 'В ЛЕНТЕ У ДОМА']]) {
        const all = Object.keys(need).filter((i) => whereOf(i) === w); if (!all.length) continue;
        lines.push('', '== ' + title + ' ==');
        for (const cat of Object.keys(D.CATS)) {
          const ids = all.filter((i) => D.ING[i].cat === cat); if (!ids.length) continue;
          lines.push('', D.CATS[cat] + ':');
          ids.forEach((i) => { const p = prodOf(i); lines.push('- ' + D.ING[i].n + (cat === 'pantry' ? '' : w === 'k' ? ' — ' + buy(i, need[i]).txt + ' (' + p.t + ')' : ' — нужно ' + qtyTxt(i, need[i]))); });
        }
      }
      const txt = lines.join('\n');
      const done = () => toast('Список скопирован');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast('Не получилось скопировать'));
      else toast('Копирование недоступно в этом браузере');
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target, ds = t.dataset;
    if (ds.check) { if (t.checked) checked[ds.check] = 1; else delete checked[ds.check]; saveChecked(); t.closest('.row').classList.toggle('done', t.checked); return; }
    if (ds.prod) { S.prod[ds.prod] = +t.value; save(); render(); return; }
    if (ds.two) { S.two[ds.two] = t.checked ? 1 : 0; save(); return; }
    if (t.id === 'kcal') { const v = +t.value; if (v >= 1200 && v <= 4000) { S.kcal = Math.round(v); save(); } return; }
    if (t.id === 'her') { S.her = +t.value / 100; save(); }
  });
  document.addEventListener('input', (ev) => { if (ev.target.id === 'her') { const v = $('#herv'); if (v) v.textContent = ev.target.value + '%'; } });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && modal) closeModal(); });

  const fromHash = () => { const h = (location.hash || '').slice(1); if (TABS.some(([id]) => id === h)) tab = h; };
  window.addEventListener('hashchange', () => { fromHash(); render(); });
  fromHash();
  render();

  /* ---------- общий план через db (если страница опубликована) ---------- */
  (async () => {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return;
      const db = await window.claude.use('db');
      if (!db) return;
      dbDoc = db.doc('plan/main');
      const timer = setTimeout(() => setSync('local'), 10000);
      dbDoc.onSnapshot((snap) => {
        const cached = !!(snap.metadata && snap.metadata.fromCache);
        if (!cached) { clearTimeout(timer); dbReady = true; setSync('shared'); }
        if (!snap.exists) return;
        const data = snap.data();
        const str = data && typeof data.s === 'string' ? data.s : '';
        if (!str || str === lastRemote) return;
        let parsed = null;
        try { parsed = valid(JSON.parse(str)); } catch (e) { parsed = null; }
        if (!parsed) return;
        lastRemote = str; S = parsed; ls.set(LS_KEY, str); render();
      }, () => { clearTimeout(timer); setSync('local'); });
    } catch (e) { setSync('local'); }
  })();
}
