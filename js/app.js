/* Интерфейс menu-2000 v9: 4 экрана (Сегодня, Готовка, Покупки, Неделя), Способ 1 по умолчанию, открытый DOM для расширения Claude в Купере. */
(function () {
  const D = window.MENU_DATA, A = window.MENU_ART;
  const CALC_MOD = window.MENU_CALC, PLAN_MOD = window.MENU_PLAN, STATE_MOD = window.MENU_STATE;
  const { SID, SHOP, prodUrl, searchUrl, lentaUrl, WHERE, SLOTS, SLOT_N, SLOT_GEN, TYPE, TYPE_N, SPLIT_K, VAR_ING, MAIN_CAT, plural, fmt, dec } = CALC_MOD;
  const { DAYS, DAYS_F, DAYS_ACC, DAYS_GEN, addDays, mondayOf, okISO, grpSlots, grpStr, SHAPES, cookedSides } = PLAN_MOD;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el) => (el || document).querySelector(s);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const ICON = {
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    pot: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6ZM2 10h20M9 6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2l2-8H6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="19.5" r="1.5" fill="currentColor"/><circle cx="17" cy="19.5" r="1.5" fill="currentColor"/></svg>',
    grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
  };

  let modal = null, pendingRender = false;
  const ST = STATE_MOD.create(
    D,
    () => { if (modal) pendingRender = true; else render(); },
    () => { setTimeout(() => { if (!modal) render(); }, 0); }
  );
  const getS = () => ST.S;
  const C = CALC_MOD.create(D, getS);
  const P_MOD = PLAN_MOD.create(D, C, getS);
  const { DISH } = C;

  const week = () => ST.S.weeks[ST.S.cur];
  const svgOf = (id, side, cls, v) => {
    const p = C.pickOf(id, v);
    return A.svg(id, side, cls, p ? { red: !!p.red } : null);
  };

  // Автовыбор сегодняшнего дня недели, если текущая дата попадает в неделю
  function todayISO() {
    if (typeof window.__MENU_TODAY__ === 'string') return window.__MENU_TODAY__;
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  }
  function todayIdxOf(w) {
    try {
      const iso = todayISO();
      const s = P_MOD.startOf(w);
      const diff = Math.round((new Date(iso + 'T00:00:00Z') - new Date(s + 'T00:00:00Z')) / 86400000);
      return diff >= 0 && diff <= 6 ? diff : 0;
    } catch (e) { return 0; }
  }

  // При открытии сайта показываем неделю, в которую попадает сегодняшний день (если такая есть)
  function weekOfToday() {
    const iso = todayISO();
    return ST.S.weeks.findIndex((w) => { const s = P_MOD.startOf(w); return iso >= s && iso <= addDays(s, 6); });
  }
  {
    // Сегодня вне всех недель: открываем последнюю уже начавшуюся неделю (или первую, если все впереди)
    let i = weekOfToday();
    if (i < 0) { const iso = todayISO(); ST.S.weeks.forEach((w, j) => { if (P_MOD.startOf(w) <= iso) i = j; }); }
    ST.S.cur = Math.max(0, i);
  }

  let tab = 'today';
  let inviteOff = false; // приглашение по ссылке уже принято или от плана отключились — плашку больше не показываем
  const dropInvite = () => { inviteOff = true; try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* без history тоже ок */ } };
  let selDay = todayIdxOf(week());
  let shopView = 'k'; // по умолчанию открыт заказ в Купер (для тебя и расширения Claude!)
  let weekSub = 'plan'; // plan | dishes | settings
  let dishFilter = 'all';
  let renaming = false;
  let undo = null;
  let openCalc = {}; // { 'batchKey': true } — необязательный пересчёт веса кастрюли
  let actualW = {}; // { 'batchKey|compName': netGrams }
  let useTareMap = {}; // { 'batchKey|compName': true }
  let openRows = {}; // { ing: true } — раскрытые второстепенные настройки строки покупки (⋯)

  const whenTxt = (e) => `${P_MOD.dayShort(e.cook)} ${e.when === 'к ужину' ? 'к ужину' : 'вечером'}`;

  const TABS = [
    ['today', 'Сегодня', ICON.cal],
    ['cook', 'Готовка', ICON.pot],
    ['shop', 'Покупки', ICON.cart],
    ['week', 'Неделя', ICON.grid]
  ];

  // Старый hash-алиас (#plan -> today, #dishes/#rules -> week)
  function fromHash() {
    const h = (location.hash || '').slice(1);
    if (h === 'today' || h === 'cook' || h === 'shop' || h === 'week') tab = h;
    else if (h === 'plan') tab = 'today';
    else if (h === 'dishes') { tab = 'week'; weekSub = 'dishes'; }
    else if (h === 'rules') { tab = 'week'; weekSub = 'settings'; }
  }

  function toast(msg, fn) {
    undo = fn || null;
    const t = $('#toast');
    if (!t) return;
    t.innerHTML = `<span>${esc(msg)}</span>${fn ? '<button type="button" data-undo>Отменить</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; undo = null; }, 6000);
  }

  function snapshot(msg) {
    const before = clone(ST.S), ck = clone(ST.checked);
    return () => {
      ST.S = before; ST.checked = ck;
      ST.save(); ST.saveChecked(); render(); toast(msg);
    };
  }

  function batchKeyOf(w, e) {
    return `${w.id}:${e.id}:${e.g || e.occ.map((o) => o.di + o.k).join('')}`;
  }

  function actualMapFor(w, e) {
    const prefix = batchKeyOf(w, e) + '|';
    const map = {};
    for (const k in actualW) if (k.startsWith(prefix)) map[k.slice(prefix.length)] = actualW[k];
    return map;
  }

  function sumFactorOf(e) {
    const S = ST.S;
    return e.occ.reduce((t, o) => t + (o.who === 'both' ? 1 + S.her : o.who === 'me' ? 1 : S.her), 0);
  }

  // Гарниры партии по кастрюлям: одинаковый гарнир варится вместе, гарнир 3-го дня — отдельно и свежим
  const occF = (o) => (o.who === 'both' ? 1 + ST.S.her : o.who === 'me' ? 1 : ST.S.her);
  function sidePots(e) {
    const is3 = e.occ.length === 3 && DISH[e.id].t === 'm', pots = [];
    e.occ.forEach((o, idx) => {
      if (!o.side || o.side === 'none') return;
      const day3 = is3 && idx === 2 && cookedSides.has(o.side);
      let p = pots.find((x) => x.side === o.side && x.day3 === day3);
      if (!p) pots.push((p = { side: o.side, day3, f: 0, o, idx: [] }));
      p.f += occF(o); p.idx.push(idx);
    });
    return pots;
  }
  // Строки «на тарелку»: основное — на всю партию, каждый гарнир — по своей кастрюле. only — индекс приёма (для «Сегодня»)
  function plateRows(e, two, actMap, only) {
    const o0 = e.occ[only != null ? only : 0], sumF = sumFactorOf(e);
    const rows = C.plateDetails(e.id, null, o0.v, two, sumF, actMap);
    for (const pot of sidePots(e)) {
      if (only != null && !pot.idx.includes(only)) continue;
      const sr = C.plateDetails(e.id, pot.side, pot.o.v, two, sumF, pot.day3 ? null : actMap, pot.f).filter((x) => x.isSide);
      for (const x of sr) { if (pot.day3) { x.day3 = true; if (only == null) x.n += ' (3-й день)'; } rows.push(x); }
    }
    return rows;
  }

  function renderNav() {
    const nav = $('#tabs');
    if (!nav) return;
    nav.innerHTML = TABS.map(([id, n, ico]) => `<button type="button" data-tab="${id}" class="${tab === id ? 'on' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${ico}<span>${n}</span></button>`).join('');
  }

  function renderTopBar() {
    const sub = $('#topsub'), wsel = $('#topweek');
    const w = week();
    if (sub) sub.textContent = `${w.name} · ${P_MOD.weekRange(w)}`;
    if (wsel) {
      wsel.innerHTML = ST.S.weeks.map((wk, i) => `<option value="${i}" ${i === ST.S.cur ? 'selected' : ''}>${esc(wk.name)}</option>`).join('');
    }
  }

  function inviteBar() {
    return ST.serverOn() && ST.inviteCode && !inviteOff && ST.inviteCode !== ST.room.code
      ? `<div class="invite"><p><b>Тебя позвали в общий план.</b> Меню и покупки станут общими на два телефона.</p><button type="button" class="btn" data-roomjoin="${ST.inviteCode}">Подключиться</button></div>`
      : '';
  }

  function staleBar() {
    return ST.stale
      ? `<div class="invite stale"><p><b>Вышла новая версия сайта.</b> Обнови страницу, чтобы не затереть общий план.</p><button type="button" class="btn" data-reload>Обновить</button></div>`
      : '';
  }

  /* ---------- ЭКРАН 1: СЕГОДНЯ ---------- */
  function viewToday() {
    const w = week(), evAll = P_MOD.cookPlan(w), S = ST.S;
    const cookDays = new Set(evAll.filter((e) => e.when !== 'утром' && e.cook >= 0 && e.cook <= 6).map((e) => e.cook));
    // Напоминания про свежий гарнир 3-го дня
    const day3Sides = [];
    for (const e of evAll) {
      const b = P_MOD.batchInfo(e);
      for (const sd of b.sidesDay3) day3Sides.push({ e, sd });
    }
    const day3OnSel = day3Sides.filter((x) => x.sd.di === selDay);
    day3Sides.forEach((x) => cookDays.add(x.sd.di));

    const strip = `<div class="days-strip" role="tablist" aria-label="День недели">${DAYS.map((n, i) => {
      const d = P_MOD.dateOf(w, i).getUTCDate();
      const ch = P_MOD.cheatOf(w, i);
      const dot = cookDays.has(i) && !ch;
      return `<button type="button" role="tab" aria-selected="${i === selDay}" data-selday="${i}" class="day-pill ${i === selDay ? 'on' : ''} ${ch ? 'cheat' : ''} ${dot ? 'dot' : ''}"><span>${n}</span><small>${d}</small></button>`;
    }).join('')}</div>`;

    const day = w.days[selDay];
    const isCheat = P_MOD.cheatOf(w, selDay);
    const evesToday = evAll.filter((e) => e.cook === selDay && e.when !== 'утром');
    const morningToday = evAll.filter((e) => e.cook === selDay && e.when === 'утром');
    const busyToday = S.busy[selDay];

    // Воскресенье — стык недель: вечером готовка и заказ уже на следующую неделю
    let nextBanner = '', nxEves = [];
    const ended = !P_MOD.nextOf(w) && todayISO() > addDays(P_MOD.startOf(w), 6);
    if (ended) nextBanner = `<div class="banner"><div><b>Эта неделя уже закончилась</b><span>Собери следующую — будут заказ и готовка.</span></div><button type="button" class="btn-sm" data-newweek>+ Новая неделя</button></div>`;
    else if (selDay === 6) {
      const nx = P_MOD.nextOf(w);
      if (nx) {
        nxEves = P_MOD.cookPlan(nx).filter((e) => e.cook === -1 && e.when !== 'утром');
        const names = [...new Set(nxEves.map((e) => DISH[e.id].n))].join(', ');
        nextBanner = `<div class="banner cook"><div><b>${nxEves.length ? `Вечером — готовка на «${esc(nx.name)}»` : `Завтра начинается «${esc(nx.name)}»`}</b><span>${nxEves.length ? esc(names) + '. ' : ''}Заказ в Купере на неё — в «Покупках».</span></div><div class="acts"><button type="button" class="btn-sm" data-gonext="cook">К готовке</button><button type="button" class="btn-sm" data-gonext="shop">Покупки</button></div></div>`;
      } else {
        nextBanner = `<div class="banner"><div><b>Неделя заканчивается</b><span>Собери следующую, чтобы был заказ и готовка на понедельник.</span></div><button type="button" class="btn-sm" data-newweek>+ Новая неделя</button></div>`;
      }
    }

    let eveBanner = '';
    if (evesToday.length) {
      const names = [...new Set(evesToday.map((e) => DISH[e.id].n))].join(', ');
      eveBanner = `<div class="banner ${busyToday ? 'warn' : 'cook'}"><div><b>${busyToday ? 'Внимание: сегодня зал, но стоит готовка' : 'Сегодня вечером у плиты'}</b><span>${esc(names)}</span></div><button type="button" class="btn-sm" data-tab="cook">К готовке</button></div>`;
    } else if (day3OnSel.length && !isCheat) {
      const list = [...new Set(day3OnSel.map((x) => C.ingName(x.sd.ing).toLowerCase() + ' ' + C.qtyTxt(x.sd.ing, x.sd.q)))].join(', ');
      eveBanner = `<div class="banner cook"><div><b>Свежий гарнир на 3-й день (~10 мин)</b><span>Сварить на 2 порции: ${esc(list)}</span></div><button type="button" class="btn-sm" data-tab="cook">Детали</button></div>`;
    } else if (!isCheat && !nxEves.length) {
      eveBanner = `<div class="banner ok"><div><b>Вечером у плиты не стоишь</b><span>Еда уже готова${morningToday.length ? ' (только утреннее блюдо)' : ''}.</span></div></div>`;
    }

    if (isCheat) {
      return `${strip}${nextBanner}${eveBanner}<section class="card cheat-card"><h2>${DAYS_F[selDay]}, ${P_MOD.dm(selDay, w)} — Чит-мил ★</h2><p class="mut">${nxEves.length ? 'По этой неделе ничего не готовишь и не покупаешь. Вечером — только готовка на следующую неделю (см. выше).' : 'День без готовки и закупок. Отдыхаешь от контейнеров и весов, завтра продолжаешь по плану.'}</p><button type="button" class="ghost sm" data-uncheat="${selDay}">Вернуть обычный день</button></section>`;
    }

    const t = C.dayTot(day), th = S.two.b || S.two.l || S.two.d || S.two.s || S.two.e ? C.dayTotHer(day) : null;
    const pct = Math.min(100, Math.round((t.k / S.kcal) * 100));
    const cls = t.k > S.kcal ? 'over' : t.k > S.kcal - 80 ? 'near' : '';
    const summary = `<section class="card day-sum">
      <div class="sum-head">
        <div><span class="sum-date">${DAYS_F[selDay]}, ${P_MOD.dm(selDay, w)}</span><div class="sum-kcal ${cls}"><b>${fmt(t.k)}</b> <span>/ ${fmt(S.kcal)} ккал</span></div></div>
        <span class="badge ${cls === 'over' ? 'over' : 'ok'}">${cls === 'over' ? 'чуть выше' : t.p >= 110 ? 'в норме' : 'мало белка'}</span>
      </div>
      <div class="bar ${cls}"><i style="width:${pct}%"></i></div>
      <div class="macros-line">
        <span>Белок <b>${fmt(t.p)} г</b></span>
        <span>Жиры <b>${fmt(t.f)} г</b></span>
        <span>Углеводы <b>${fmt(t.c)} г</b></span>
        <span>Клетчатка <b>${fmt(t.fb)} г</b></span>
      </div>
      ${th ? `<div class="her-sum"><span>Ей (${Math.round(S.her * 100)}% от твоей)</span><b>${fmt(th.k)} ккал · ${fmt(th.p)} г белка</b></div>` : ''}
    </section>`;

    const carry = P_MOD.carryIn(w);
    const meals = SLOTS.map(([k, label]) => {
      const [id, side, v] = day[k], d = DISH[id];
      const two = !!S.two[k];
      const isMain = TYPE[k] === 'm';
      const hSplit = C.herShown(k);
      const hVal = hSplit ? C.herPick(day, k) : null;
      const hd = hVal && DISH[hVal[0]];

      if (hSplit && hVal && hd) {
        const mMe = C.macros(id, side, k, 'me', v);
        const mHer = C.macrosHer(hVal[0], hVal[1], k, hVal[2]);
        const qMe = C.quickLines(id, side, v, 'me', false).map((x) => `${esc(x.name)} <b>${esc(x.txt)}</b>`).join(' · ');
        const qHer = C.quickLines(hVal[0], hVal[1], hVal[2], 'her', true).map((x) => `${esc(x.name)} <b>${esc(x.txt)}</b>`).join(' · ');
        return `<article class="card meal-card">
          <div class="meal-top"><span class="meal-k mut">${label} · постоянный 🔒</span><span class="pill">менять вручную</span></div>
          <button type="button" class="person-tap" data-open="${selDay}:${k}">
            <div class="pt-head"><span>Тебе · ${esc(d.n)}</span><b>${fmt(mMe.k)} ккал · ${fmt(mMe.p)} г Б</b></div>
            <div class="pt-body">${qMe}</div>
          </button>
          <button type="button" class="person-tap her" data-open="${selDay}:${k}:her">
            <div class="pt-head"><span>Ей · ${esc(hd.n)}</span><b>${fmt(mHer.k)} ккал · ${fmt(mHer.p)} г Б</b></div>
            <div class="pt-body">${qHer}</div>
          </button>
        </article>`;
      }

      if (isMain) {
        const e = P_MOD.eventOf(w, selDay, k, null);
        const isCarry = carry.has(selDay + k);
        const idxInBatch = e ? e.occ.findIndex((o) => (o.di === selDay || (isCarry && o.di === selDay + 7)) && o.k === k) : 0;
        const batchLen = e ? e.occ.length : 1;
        const actMap = e ? actualMapFor(e.owner || w, e) : null;
        const pd = e && idxInBatch > -1 ? plateRows(e, two, actMap, idxInBatch) : C.plateDetails(id, side, v, two, e ? sumFactorOf(e) : (two ? 1 + S.her : 1), actMap);
        const mMe = C.macros(id, side, k, 'me', v);
        const mHer = two ? C.macrosHer(id, side, k, v) : null;
        const pk = C.pickOf(id, v);
        const freshSide3 = batchLen === 3 && idxInBatch === 2 && side && cookedSides.has(side);
        const tagTxt = isCarry
          ? `с прошлой недели`
          : e && batchLen > 1
            ? `день ${idxInBatch + 1} из ${batchLen} · готово с ${P_MOD.dayShort(e.cook)} ${P_MOD.dm(e.cook, w)}`
            : e && e.cook === selDay && e.when !== 'вечером'
              ? `готовишь ${e.when}`
              : e ? `готово с ${P_MOD.dayShort(e.cook)} ${P_MOD.dm(e.cook, w)}` : '';

        return `<article class="card meal-card main-meal">
          <div class="meal-top">
            <span class="meal-k">${label}${batchLen > 1 ? ` · партия ${batchLen} ${plural(batchLen, 'день', 'дня', 'дней')}` : ''}</span>
            <span class="pill ${freshSide3 ? 'warn' : ''}">${esc(tagTxt)}</span>
          </div>
          <button type="button" class="meal-open" data-open="${selDay}:${k}">
            ${svgOf(id, side, 'art sm', v)}
            <div>
              <b>${esc(d.n)}</b>
              <small>${pk && pk.sn ? esc(pk.sn) + ' · ' : ''}${side && side !== 'none' ? esc(side === 'pasta' ? C.prodOf(C.ingV('pasta', v)).sn : D.SIDES[side].n) : 'без гарнира'}${freshSide3 ? ' · сварить свежий!' : ''}</small>
            </div>
          </button>
          ${pd.length ? `<div class="plate-tbl">
            <div class="pt-row hd"><span>На тарелку (готовое)</span><span>Тебе</span>${two ? '<span>Ей</span>' : ''}</div>
            ${pd.map((x) => `<div class="pt-row"><span>${esc(x.n)} <em>${x.kcal100}/100 г</em></span><b>${C.gExact(x.meG)}</b>${two ? `<span class="her-g">${C.gExact(x.herG)}</span>` : ''}</div>`).join('')}
          </div>` : ''}
          <div class="meal-foot">
            <span>Тебе <b>${fmt(mMe.k)} ккал</b> (${fmt(mMe.p)} г Б)${mHer ? ` · ей <b>${fmt(mHer.k)} ккал</b>` : ''}</span>
            <button type="button" class="btn-sm" data-open="${selDay}:${k}:replace">Заменить</button>
          </div>
        </article>`;
      }

      // Постоянные быстрые приёмы (Перекус, Вечер, общий Завтрак)
      const mMe = C.macros(id, side, k, 'me', v);
      const mHer = two ? C.macrosHer(id, side, k, v) : null;
      const qMe = C.quickLines(id, side, v, 'me', two);
      const qHer = two ? C.quickLines(id, side, v, 'her', true) : [];
      return `<article class="card meal-card">
        <div class="meal-top"><span class="meal-k mut">${label} · постоянный 🔒</span><span class="pill">${k === 's' ? '16–17 ч' : 'десерт'}</span></div>
        <button type="button" class="meal-open" data-open="${selDay}:${k}">
          ${svgOf(id, side, 'art sm', v)}
          <div><b>${esc(d.n)}</b><small>${qMe.map((x) => esc(x.name)).join(' + ')}</small></div>
        </button>
        <div class="plate-tbl">
          <div class="pt-row hd"><span>Порция</span><span>Тебе</span>${two ? '<span>Ей</span>' : ''}</div>
          ${qMe.map((x, idx) => `<div class="pt-row"><span>${esc(x.name)}</span><b>${esc(x.txt)}</b>${two ? `<span class="her-g">${esc(qHer[idx] ? qHer[idx].txt : '—')}</span>` : ''}</div>`).join('')}
        </div>
        <div class="meal-foot">
          <span>Тебе <b>${fmt(mMe.k)} ккал</b> (${fmt(mMe.p)} г Б)${mHer ? ` · ей <b>${fmt(mHer.k)} ккал</b>` : ''}</span>
          <button type="button" class="btn-sm" data-open="${selDay}:${k}:replace">Сменить</button>
        </div>
      </article>`;
    }).join('');

    return `${strip}${nextBanner}${summary}${eveBanner}<div class="meals">${meals}</div>`;
  }

  /* ---------- ЭКРАН 2: ГОТОВКА ---------- */
  function byDays(w, list) {
    const g = new Map();
    for (const x of list) {
      if (C.ingDef(x.ing).cat === 'pantry') continue;
      const o = g.get(x.ing) || { q: 0, days: new Set() };
      o.q += x.q; o.days.add(x.di); g.set(x.ing, o);
    }
    return [...g].map(([ing, o]) => `${esc(C.ingName(ing).toLowerCase())} ${C.qtyTxt(ing, o.q)} (${[...o.days].sort((a, b) => a - b).map((di) => P_MOD.dayName(di, w)).join(', ')})`).join(', ');
  }

  function viewCook() {
    const w = week(), ev = P_MOD.cookPlan(w), P = P_MOD.purchase(w), need = P_MOD.shopping(w);
    const items = ev.map((e, i) => ({ day: e.cook, rank: { 'утром': 1, 'к ужину': 2, 'вечером': 3 }[e.when], e, i }));

    // Свежий гарнир 3-го дня
    for (const e of ev) {
      const b = P_MOD.batchInfo(e);
      if (b.sidesDay3.length) {
        const d3 = b.sidesDay3[0].di;
        const txt = b.sidesDay3.map((x) => `${C.ingName(x.ing).toLowerCase()} ${C.qtyTxt(x.ing, x.q)}`).join(', ');
        items.push({ day: d3, rank: 0.2, txt: `Свежий гарнир к «${DISH[e.id].n}» (на 1 день, ~10 мин): ${txt.replace(/\.$/, '')}. Основное блюдо уже готово с ${P_MOD.dayShort(e.cook)}.` });
      }
    }

    // Разморозка (доставка, остатки, магазинная заморозка)
    for (const ing in P) {
      const g = new Map();
      for (const u of P[ing].freezeL) {
        const key = u.day + '|' + u.id, o = g.get(key) || { day: u.day, id: u.id, q: 0 };
        o.q += u.q; g.set(key, o);
      }
      for (const o of g.values()) {
        items.push({ day: o.day - 1, rank: 4, txt: `Вечером достань из морозилки: ${C.ingDef(ing).n.toLowerCase()}, ${C.qtyTxt(ing, o.q)} (к «${DISH[o.id].n}»).` });
      }
      const I = C.ingDef(ing);
      if (P[ing].homeL.length && I.freeze && (I.cat === 'meat' || I.cat === 'fish')) {
        const g2 = new Map();
        for (const u of P[ing].homeL) {
          const key = u.day + '|' + (u.eve ? 1 : 0), o = g2.get(key) || { day: u.day, eve: u.eve, q: 0, ids: new Set() };
          o.q += u.q; o.ids.add(u.id); g2.set(key, o);
        }
        for (const o of g2.values()) {
          const txt = `${I.n.toLowerCase()} из остатков, ${C.qtyTxt(ing, o.q)} — для ${[...o.ids].map((id) => '«' + DISH[id].n + '»').join(', ')}`;
          items.push(o.eve
            ? { day: o.day, rank: 0, txt: `Утром переложи из морозилки в холодильник (если там): ${txt}.` }
            : { day: o.day - 1, rank: 4, txt: `Вечером переложи из морозилки в холодильник (если там): ${txt}.` });
        }
      }
    }

    ev.forEach((e) => {
      const b = P_MOD.batchInfo(e);
      for (const ing in b.need) {
        const I = C.ingDef(ing), p = C.prodOf(ing);
        if (!p.frozen || (I.cat !== 'meat' && I.cat !== 'fish')) continue;
        const nm = p.sn ? p.sn.toLowerCase() : I.n.toLowerCase(), q = C.qtyTxt(ing, b.need[ing]);
        items.push(e.when === 'утром'
          ? { day: e.cook - 1, rank: 4, txt: `Вечером переложи из морозилки в холодильник: ${nm}, ${q} (завтра «${DISH[e.id].n}»).` }
          : { day: e.cook, rank: 0, txt: `Утром переложи из морозилки в холодильник: ${nm}, ${q} («${DISH[e.id].n}»).` });
      }
    });

    // Докупки в Ленте
    const lenta = new Map();
    for (const ing in P) for (const x of P[ing].later) {
      if (C.ingDef(ing).cat === 'pantry') continue;
      const key = x.buyDay + (x.today ? 't' : 'n'), g = lenta.get(key) || { day: x.buyDay, today: x.today, list: [] };
      g.list.push(`${C.ingDef(ing).n.toLowerCase()}, ${C.buyTxt(ing, x.q)} — для ${[...x.ids].map((id) => '«' + DISH[id].n + '»').join(', ')}`);
      lenta.set(key, g);
    }
    for (const g of lenta.values()) {
      items.push({ day: g.day, rank: g.today ? 0.5 : 4.5, txt: `Докупи в Ленте ${g.today ? 'сегодня по дороге домой' : 'к завтрашнему дню'}: ${g.list.join('; ')}.` });
    }

    items.sort((x, y) => x.day - y.day || x.rank - y.rank);
    const groups = [];
    items.forEach((it) => { let g = groups[groups.length - 1]; if (!g || g.day !== it.day) groups.push(g = { day: it.day, list: [] }); g.list.push(it); });

    const rs = Object.values(P);
    const freeze = rs.filter((r) => r.freezeL.length);
    const later = rs.filter((r) => r.later.length && C.ingDef(r.ing).cat !== 'pantry');
    const lefts = rs.map((r) => [r.ing, C.leftover(r, need, w)]).filter(([, l]) => l);
    // Остаток долгого хранения (крупы, консервы, заморозка, яйца): не пропадёт, но его стоит видеть
    const stash = rs.filter((r) => !lefts.some(([i]) => i === r.ing) && C.ingDef(r.ing).cat !== 'pantry').map((r) => {
      const p = C.prodOf(r.ing), I = C.ingDef(r.ing);
      if (p.kg || !p.w) return null;
      const left = C.costOf(r).bought - (r.need - (r.home || 0));
      return left >= Math.max(p.w * 0.2, I.u === 'pcs' ? 2 : 30) ? [r.ing, left] : null;
    }).filter(Boolean);
    const mainFirst = (mp) => (x, y) => (MAIN_CAT[C.ingDef(y).cat] || 0) - (MAIN_CAT[C.ingDef(x).cat] || 0) || mp[y] - mp[x];

    const evesCount = P_MOD.evenings(ev);
    const head = `<div class="page-head"><div><h2>Готовка</h2><p class="mut small">${P_MOD.weekRange(w)} · ${evesCount} ${plural(evesCount, 'день', 'дня', 'дней')} у плиты · Способ 1 (готовые граммы сразу)</p></div></div>`;

    const afterDetails = `<details class="card fold"><summary><span>Сразу после доставки и остатки упаковок</span><span class="pill">${freeze.length + later.length}</span></summary>
      <div class="fold-body">
        ${freeze.length ? `<p class="small"><b>Заморозить сразу:</b></p><ul>${freeze.map((r) => `<li>${esc(C.ingDef(r.ing).n)} — ${C.qtyTxt(r.ing, r.freezeL.reduce((t, u) => t + u.q, 0))}</li>`).join('')}</ul>` : '<p class="small mut">Замораживать ничего не нужно — всё долежит.</p>'}
        ${later.length ? `<p class="small"><b>Докупить в Ленте позже:</b></p><ul>${later.map((r) => `<li>${esc(C.ingDef(r.ing).n)} — ${r.later.map((x) => `${C.buyTxt(r.ing, x.q)} к ${P_MOD.dayDat(x.day, w)}`).join(', ')}</li>`).join('')}</ul>` : ''}
        ${lefts.length ? `<p class="small"><b>Останется от упаковок (скоропорт):</b></p><ul>${lefts.map(([ing, l]) => `<li>${esc(C.ingDef(ing).n)} (~${l.txt}): ${esc(l.tip)}</li>`).join('')}</ul>` : '<p class="small mut">Скоропортящееся уходит почти целиком.</p>'}
        ${stash.length ? `<p class="small"><b>Останется в запас (хранится):</b> ${stash.map(([ing, q]) => `${esc(C.shortIngName(ing))} ~${C.qtyTxt(ing, q)}`).join(', ')}. Внеси в «Есть дома» следующей недели.</p>` : ''}
      </div>
    </details>`;

    const cards = groups.map((g) => {
      const label = g.day < 0 ? `Воскресенье ${P_MOD.dm(-1, w)} (перед неделей)` : `${DAYS_F[g.day]} ${P_MOD.dm(g.day, w)}`;
      const isBusy = g.day >= 0 && ST.S.busy[g.day];
      return `<section class="cook-day">
        <h3>${label}${isBusy ? ' <span class="badge warn">зал</span>' : ''}</h3>
        ${g.list.map((it) => {
          if (!it.e) return `<div class="remind"><b>Напоминание</b><span>${esc(it.txt)}</span></div>`;
          const e = it.e, d = DISH[e.id], b = P_MOD.batchInfo(e);
          const bk = batchKeyOf(w, e);
          const take = Object.keys(b.prep).filter((ing) => C.ingDef(ing).cat !== 'pantry').sort(mainFirst(b.prep)).map((ing) => `${esc(C.ingName(ing).toLowerCase())} ${C.qtyTxt(ing, b.prep[ing])}`);
          const sidesNow = byDays(w, b.sidesNow);
          const sides3 = byDays(w, b.sidesDay3);
          const fresh = byDays(w, b.fresh);
          const o0 = e.occ[0], two = !!ST.S.two[o0.k];
          const actMap = actualMapFor(w, e);
          const pd = d.t === 'm' ? plateRows(e, two, actMap) : [];
          const calcOn = !!openCalc[bk];

          const offWhy = P_MOD.busyEv(e)
            ? `<p class="cook-line warn-txt">${e.cook < 0 && e.off ? 'Это вечер чит-мила прошлой недели, но готовка уже на Пн–Ср этой: после праздника.' : e.off ? 'В этот день чит-мил, а раньше поставить готовку некуда: свободного вечера в пределах срока хранения нет.' : 'Этот вечер отмечен как зал, а раньше поставить готовку некуда.'} Не получится — поменяй размер партии или блюдо.</p>`
            : '';
          return `<article class="card cook-card ${P_MOD.busyEv(e) ? 'bad' : ''}">
            <div class="cook-top">
              ${svgOf(e.id, o0.side, 'art sm', o0.v)}
              <div>
                <span class="meal-k">${esc(e.when)} · ${P_MOD.porTxt(b)}</span>
                <b>${esc(d.n)}</b>
                <small>${P_MOD.occTxt(e, ', ', w)} · ${d.time} мин (руками ~${P_MOD.actFor(d, b.n)})</small>
              </div>
            </div>
            ${offWhy}
            ${take.length ? `<p class="cook-line"><b>Сырое:</b> ${take.join(', ')}</p>` : ''}
            ${sidesNow ? `<p class="cook-line"><b>${b.sidesNow.every((x) => !cookedSides.has(x.side)) ? 'Гарнир к столу' : 'Гарнир сейчас' + (b.sidesDay3.length ? ' (на 2 дня)' : '')}:</b> ${sidesNow}</p>` : ''}
            ${sides3 ? `<p class="cook-line warn-txt"><b>На 3-й день сварить свежим:</b> ${sides3}</p>` : ''}
            ${fresh ? `<p class="cook-line mut"><b>Свежим к столу:</b> ${fresh}</p>` : ''}
            ${pd.length ? `<div class="plate-tbl">
              <div class="pt-row hd"><span>На 1 тарелку (готовое)</span><span>Тебе</span>${two ? '<span>Ей</span>' : ''}</div>
              ${pd.map((x) => `<div class="pt-row"><span>${esc(x.n)} <em>${x.kcal100}/100 г</em></span><b>${C.gExact(x.meG)}</b>${two ? `<span class="her-g">${C.gExact(x.herG)}</span>` : ''}</div>`).join('')}
            </div>
            <button type="button" class="ghost sm full-w" data-togglecalc="${esc(bk)}">${calcOn ? 'Скрыть уточнение веса кастрюли' : 'Уточнить вес кастрюли (по желанию)'}</button>
            ${calcOn ? `<div class="pot-calc">
              <p class="small mut">Если блюдо ужарилось иначе — введи вес готового. Калории тарелки останутся прежними, пересчитаются граммы и ккал/100 г.</p>
              ${pd.filter((x) => !x.day3 && !x.fresh && (!x.isSide || x.expectedTotalG > 50)).map((x) => {
                const ck = bk + '|' + x.n;
                const useT = !!useTareMap[ck];
                const rawVal = actualW[ck] ? actualW[ck] + (useT ? ST.S.tare : 0) : Math.round(x.expectedTotalG) + (useT ? ST.S.tare : 0);
                return `<div class="pot-row">
                  <label><b>${esc(x.n)}</b> <span class="mut">(план ~${Math.round(x.expectedTotalG)} г)</span></label>
                  <div class="pot-in"><input type="number" inputmode="numeric" min="50" max="5000" step="10" value="${rawVal}" data-potw="${esc(ck)}" data-expected="${Math.round(x.expectedTotalG)}"><span>г</span></div>
                  <label class="tare-ck"><input type="checkbox" data-pottare="${esc(ck)}" ${useT ? 'checked' : ''}> с формой (минус ${ST.S.tare} г)</label>
                  ${actualW[ck] ? `<button type="button" class="ghost sm" data-potreset="${esc(ck)}">Вернуть план</button>` : ''}
                </div>`;
              }).join('')}
            </div>` : ''}` : ''}
            <div class="cook-actions">
              <button type="button" class="btn-sm" data-cook="${it.i}">Пошаговый рецепт</button>
              ${d.t === 'm' ? shapeSelect(e) : ''}
            </div>
          </article>`;
        }).join('')}
      </section>`;
    }).join('');

    return `${head}${afterDetails}${cards}`;
  }

  function shapeSelect(e) {
    const w = e.owner || week(), wi = ST.S.weeks.indexOf(w), a = e.occ[0], cur = P_MOD.shapeOf(e.occ.map((o) => ({ di: o.di, k: o.k })));
    const opts = SHAPES.filter(([sh]) => sh === cur || P_MOD.shapeOk(w, a, e.id, sh));
    if (opts.length <= 1) return '';
    return `<select class="shape-sel" aria-label="Размер партии" data-shapesel="${wi}:${a.di}:${a.k}">${opts.map(([sh, n]) => `<option value="${sh}" ${sh === cur ? 'selected' : ''}>Партия: ${n}</option>`).join('')}</select>`;
  }

  /* ---------- ЭКРАН 3: ПОКУПКИ (открытый DOM с прямыми ссылками для расширения Claude!) ---------- */
  function stockUnit(ing) {
    const I = C.ingDef(ing), p = C.prodOf(ing);
    if (I.u === 'pcs') return ['шт.', 1];
    if (I.whole) return ['шт.', I.jar ? p.w : (p.pcw || I.pcw || 1)];
    return [I.u === 'ml' ? 'мл' : 'г', 1];
  }

  function stockSection(w, P) {
    const st = w.stock || {};
    const activeIds = Object.keys(st).sort((a, b) => C.ingDef(a).n.localeCompare(C.ingDef(b).n, 'ru'));
    const weekIngs = Object.keys(P).filter((ing) => {
      const I = C.ingDef(ing);
      return !I.hideQty && !I.cup && I.cat !== 'pantry' && !st[ing];
    }).sort((a, b) => C.ingName(a).localeCompare(C.ingName(b), 'ru'));
    const allOpts = Object.keys(D.ING).filter((i) => !st[i] && !D.ING[i].hideQty && !D.ING[i].cup && !VAR_ING.includes(i)).sort((a, b) => C.ingName(a).localeCompare(C.ingName(b), 'ru'));

    const rows = activeIds.map((ing) => {
      const [u, mul] = stockUnit(ing), r = P[ing], v = Math.round((st[ing] / mul) * 100) / 100;
      const use = !r ? 'на этой неделе не нужен'
        : (() => {
          const used = Math.min(st[ing], r.home), left = st[ing] - used;
          return `${left > Math.max(1, C.stockTol(ing, r.need)) ? `уйдёт ${C.qtyTxt(ing, used)}, останется ${C.qtyTxt(ing, left)}` : 'уйдёт целиком'}${C.atHome(r) ? '' : `, докупить ${C.qtyTxt(ing, r.need - r.home)}`}`;
        })();
      const canSuggest = C.ingDef(ing).cat === 'meat' || C.ingDef(ing).cat === 'fish' || ing === 'beans';
      return `<li class="stock-row">
        <div class="sr-top"><b>${esc(C.ingName(ing))}</b><div class="stq"><input type="number" inputmode="decimal" min="0" step="${mul > 1 || u === 'шт.' ? 1 : 10}" value="${v}" data-stock="${ing}" aria-label="Сколько дома: ${esc(C.ingDef(ing).n)}"><i>${u}</i><button type="button" class="sdel" data-stockdel="${ing}" aria-label="Убрать">×</button></div></div>
        <div class="sr-sub"><span class="mut small">${esc(use)}</span>${canSuggest ? `<button type="button" class="link-btn" data-forstock="${ing}">Подобрать блюдо</button>` : ''}</div>
      </li>`;
    }).join('');

    return `<section class="card">
      <h3>Есть дома</h3>
      <p class="mut small">Сначала тратим остатки, в Купере остаётся только недостающее.</p>
      ${rows ? `<ul class="stock-list">${rows}</ul>` : '<p class="mut small" style="margin-top:6px;">Пока пусто.</p>'}
      ${weekIngs.length ? `<div class="stock-chips"><span class="small mut">Быстро добавить из этой недели:</span><div class="chips">${weekIngs.slice(0, 14).map((i) => `<button type="button" class="chip sm" data-quickstock="${i}">+ ${esc(C.shortIngName(i))}</button>`).join('')}</div></div>` : ''}
      <label class="alt" style="margin-top:8px;"><span>Другой продукт из каталога</span><select id="stockadd"><option value="">выбрать…</option>${allOpts.map((i) => `<option value="${i}">${esc(C.ingName(i))}</option>`).join('')}</select></label>
    </section>`;
  }

  function viewShop() {
    const w = week(), P = P_MOD.purchase(w), need = P_MOD.shopping(w);
    const inK = (r) => r.where === 'k' && r.now > 0;
    const inL = (r) => !C.atHome(r) && (r.where === 'l' || r.later.length > 0);
    const tot = { k: 0, l: 0 }, cnt = { k: 0, l: 0, h: Object.keys(w.stock || {}).length, pan: 0 };
    for (const ing in P) {
      const r = P[ing], c = C.costOf(r);
      if (inK(r)) cnt.k++;
      if (inL(r)) cnt.l++;
      if (C.ingDef(ing).cat !== 'pantry') { tot.k += c.k; tot.l += c.l; } else if (inK(r)) cnt.pan++;
    }

    const tabs = [
      ['k', `Купер · ${cnt.k}`],
      ['l', `Лента · ${cnt.l}`],
      ['h', `Дома · ${cnt.h}`],
      ['all', 'Всё']
    ];
    const head = `<div class="shop-top">
      <div><h2>Покупки</h2><p class="mut small">${esc(w.name)} · ${P_MOD.weekRange(w)}</p></div>
      <div class="shop-sum"><b>${fmt(tot.k)} ₽</b><span>Купер${cnt.pan ? ` (без ${cnt.pan} «проверь дома»)` : ''} · Лента ≈ ${fmt(tot.l)} ₽</span></div>
    </div>
    <div class="seg four">${tabs.map(([id, n]) => `<button type="button" class="${shopView === id ? 'on' : ''}" data-shopv="${id}">${n}</button>`).join('')}</div>
    <div class="acts">
      <a class="btn" href="${SHOP}" target="_blank" rel="noopener">Открыть Перекрёсток ${ICON.out}</a>
      <button type="button" class="ghost sm" id="copy">Скопировать для Купера</button>
      <button type="button" class="ghost sm" id="uncheck">Снять отметки</button>
    </div>`;

    if (shopView === 'h') return `${head}${stockSection(w, P)}`;

    const cats = Object.keys(D.CATS);
    const listHtml = cats.map((cat) => {
      const ids = Object.keys(P).filter((i) => {
        if (C.ingDef(i).cat !== cat) return false;
        if (shopView === 'k') return inK(P[i]);
        if (shopView === 'l') return inL(P[i]);
        return true;
      }).sort((a, b) => C.ingDef(a).n.localeCompare(C.ingDef(b).n, 'ru'));
      if (!ids.length) return '';
      const pantry = cat === 'pantry';
      return `<section class="card cat-card">
        <h3>${D.CATS[cat]}</h3>
        ${pantry ? '<p class="mut small">База: проверь дома и отметь, что есть.</p>' : ''}
        <ul class="shop-list">${ids.map((ing) => {
          const r = P[ing], I = C.ingDef(ing), p = C.prodOf(ing), c = C.costOf(r);
          const key = w.id + ':' + ing, on = !!ST.checked[key];
          const isLentaMode = shopView === 'l';
          const dispQty = isLentaMode ? c.lTxt : (shopView === 'k' ? c.kTxt : (C.atHome(r) ? 'дома' : c.k > 0 && c.l > 0 && c.kTxt && c.lTxt ? `${c.kTxt} + ${c.lTxt} в Ленте` : r.where === 'l' ? c.lTxt : c.kTxt));
          const dispCost = isLentaMode ? c.l : (shopView === 'k' ? c.k : (c.k + c.l));
          const lDay = r.later.length ? r.later[0].day : r.first;
          const kuperLink = prodUrl(p);
          const isOpen = !!openRows[ing];

          // В режиме Купера и «Всё» — прямая ссылка на товар ВСЕГДА открыта в DOM (для расширения Claude),
          // а выбор бренда, перенос в Ленту и «Нет в наличии» убраны под компактную кнопку «⋯».
          const prodLine = isLentaMode
            ? `<p class="rp">К ${P_MOD.dayDat(lDay, w)} · <a href="${lentaUrl(p.sq || ((I.base || (D.ING[ing] && D.ING[ing].pr.length > 1)) && (p.sn || p.t)) || I.q)}" target="_blank" rel="noopener">В Ленте ${ICON.out}</a></p>`
            : `<p class="rp"><a class="sku-link" href="${kuperLink}" target="_blank" rel="noopener">${esc(p.t)} ${ICON.out}</a></p>`;

          const alts = !isLentaMode && I.pr.length > 1
            ? `<select class="sku-sel" data-prod="${ing}" aria-label="Выбрать товар: ${esc(I.n)}">${I.pr.map((x, i) => `<option value="${i}" ${i === C.prodIdx(ing) ? 'selected' : ''}>${esc(x.t)}${x.price ? ' — ' + (x.est ? '≈' : '') + dec(x.price) + ' ₽' + (x.kg ? '/кг' : '') : ''}</option>`).join('')}</select>`
            : '';

          let notes = '';
          if (!isLentaMode && r.later.length && r.now > 0) notes += `<p class="note-line warn-txt">В Вс: ${C.qtyTxt(ing, r.now)}${c.kTxt && c.kTxt !== C.qtyTxt(ing, r.now) ? ` (${c.kTxt})` : ''}, остальное в Ленту.</p>`;
          if (!isLentaMode && r.lateWarn) notes += `<p class="note-line warn-txt">Включая конец недели — проверь срок годности.</p>`;
          if (r.freezeL.length) notes += `<p class="note-line">Заморозить ${isLentaMode || r.where === 'l' ? 'после покупки' : 'после доставки'}: ${C.qtyTxt(ing, r.freezeL.reduce((t, u) => t + u.q, 0))}.</p>`;
          if (r.home > 0) notes += `<p class="note-line ok-txt">Дома ${C.qtyTxt(ing, r.stock)}: ${C.atHome(r) ? 'хватает' : `докупить ${C.qtyTxt(ing, r.need - r.home)}`}.</p>`;

          const hasManualWhere = Object.hasOwn(ST.S.where, ing);
          const curWhere = r.where === 'l' || (isLentaMode && r.auto) ? 'l' : 'k';
          const whereToggle = `<div class="mini-seg">${Object.entries(WHERE).map(([x, n]) => `<button type="button" class="${curWhere === x ? 'on' : ''}" data-where="${ing}:${x}">${n}</button>`).join('')}${hasManualWhere && (C.lifeOf(ing) > 0 || I.freeze) ? `<button type="button" data-where="${ing}:auto">Авто</button>` : ''}</div>`;
          const lo = !isLentaMode ? C.leftover(r, need, w) : null;
          const drawer = isOpen ? `<div class="row-drawer">
            ${p.note ? `<p class="note-line mut">${esc(p.note)}</p>` : ''}
            ${alts}
            ${lo ? `<p class="note-line mut">Останется ~${lo.txt}: ${esc(lo.tip)}</p>` : ''}
            <div class="row-tools">
              ${whereToggle}
              ${!isLentaMode ? `<a class="tool-link" href="${searchUrl(I.q)}" target="_blank" rel="noopener">Поиск</a>` : ''}
              ${!pantry ? `<button type="button" class="tool-btn" data-oos="${esc(ing)}">Нет в наличии</button>` : ''}
            </div>
          </div>` : '';

          return `<li class="shop-row ${on || (!isLentaMode && C.atHome(r)) ? 'done' : ''}" data-ing="${esc(ing)}" data-qty="${esc(dispQty)}">
            <label class="ck"><input type="checkbox" data-check="${key}" ${on ? 'checked' : ''} aria-label="Куплено: ${esc(I.n)}"><span></span></label>
            <div class="ri">
              <div class="rn">
                <b>${esc(I.n)}</b>
                <div class="rn-r">
                  ${pantry ? '' : `<span class="rc-inline"><b>${esc(dispQty)}</b> · ${isLentaMode ? '≈ ' : ''}${fmt(dispCost)} ₽</span>`}
                  <button type="button" class="row-more-btn ${isOpen ? 'on' : ''}" data-rowmore="${esc(ing)}" aria-expanded="${isOpen}" aria-label="Варианты и замена: ${esc(I.n)}">⋯</button>
                </div>
              </div>
              ${prodLine}
              ${notes}
              ${drawer}
            </div>
          </li>`;
        }).join('')}</ul>
      </section>`;
    }).join('');

    return `${head}${shopView === 'all' ? stockSection(w, P) : ''}${listHtml || '<div class="card"><p class="mut">В этом разделе пусто.</p></div>'}<p class="mut small foot-note">Прямые ссылки Перекрёстка (sid=${SID}) всегда открыты для сборки корзины в браузере и расширением Claude. Цены на 11.12.2026.</p>`;
  }

  /* ---------- ЭКРАН 4: НЕДЕЛЯ (обзор 7 дней + библиотека + настройки) ---------- */
  function viewWeek() {
    const w = week(), S = ST.S;
    const subNav = `<div class="seg three subseg">
      <button type="button" class="${weekSub === 'plan' ? 'on' : ''}" data-weeksub="plan">План недели</button>
      <button type="button" class="${weekSub === 'dishes' ? 'on' : ''}" data-weeksub="dishes">Блюда (${D.DISHES.length})</button>
      <button type="button" class="${weekSub === 'settings' ? 'on' : ''}" data-weeksub="settings">Настройки</button>
    </div>`;

    if (weekSub === 'dishes') {
      const f = [['all', 'Все'], ['b', 'Завтраки'], ['m', 'Обед/ужин'], ['s', 'Перекусы'], ['e', 'Вечер']];
      const list = D.DISHES.filter((d) => dishFilter === 'all' || d.t === dishFilter);
      return `${subNav}
        <div class="chips scroll-x">${f.map(([id, n]) => `<button type="button" class="chip sm ${dishFilter === id ? 'on' : ''}" data-filter="${id}">${n}</button>`).join('')}</div>
        <div class="lib">${list.map((d) => {
          const sd = d.sides ? d.sides[0] : undefined;
          return `<button type="button" class="card dish-card" data-dish="${d.id}">${svgOf(d.id, sd, 'art md')}<div><span class="meal-k">${TYPE_N[d.t]}${d.keeps >= 3 ? ' · 3 дня' : d.keeps > 0 ? ` · ${d.keeps} дн.` : ''}</span><b>${esc(d.n)}</b><small>${C.kc(d.id, sd)} ккал · ${d.time} мин</small></div></button>`;
        }).join('')}</div>`;
    }

    if (weekSub === 'settings') {
      const banned = D.DISHES.filter((d) => S.ban[d.id]);
      const rules = [
        ['Не голодай дольше 4–5 часов', 'Перекус в 16–17 часов защищает от вечернего срыва.'],
        ['Сладкое на вечер по плану', 'Вечерний десерт уже заложен в меню.'],
        ['Дома нет лишних пачек', 'Нет пачки — нечего доедать.'],
        ['Сорвался — дальше по плану', 'Без голодания «в наказание».'],
        ['Взвешивайся раз в неделю', 'Смотри на тренд за месяц, а не на скачки воды.']
      ];
      const roomHtml = ST.serverOn()
        ? ST.room.code
          ? `<div class="set-box"><b>Общий план на двоих</b><p class="small">Код: <code class="room-code">${esc(ST.room.code)}</code></p><p class="mut small">${esc(ST.syncText())}</p><div class="acts"><button type="button" class="btn-sm accent" data-roomcopy>Скопировать ссылку</button><button type="button" class="btn-sm" data-roomleave>Отключиться</button></div></div>`
          : `<div class="set-box"><b>Общий план на двоих</b><p class="mut small">Одно меню и список покупок на два телефона.</p><div class="acts"><button type="button" class="btn-sm accent" data-roomnew>Создать общий план</button></div><div class="room-join"><input id="roomcode" type="text" maxlength="12" placeholder="код (12 символов)" autocomplete="off" autocapitalize="off"><button type="button" class="btn-sm" data-roomjoin>Войти</button></div></div>`
        : '';

      return `${subNav}
        <section class="card set-card">
          <h3>Параметры</h3>
          <div class="set-row"><div><b>Потолок ккал в день</b><small>Цель 1 700–1 900, белок от 110 г; ниже 1 700 меню с этим белком не собрать</small></div><input id="kcal" type="number" inputmode="numeric" min="1700" max="4000" step="50" value="${S.kcal}"></div>
          <div class="set-row"><div><b>Порция девушки: <span id="herv">${Math.round(S.her * 100)}%</span></b><small>Штучное целиком, яйца на 1 меньше</small></div><input id="her" type="range" min="50" max="100" step="5" value="${Math.round(S.her * 100)}"></div>
          <div class="set-row"><div><b>Вес пустой формы/кастрюли, г</b><small>Для необязательного вычета тары в «Готовке»</small></div><input id="tare" type="number" inputmode="numeric" min="0" max="5000" step="10" value="${S.tare || 0}"></div>
          <div class="set-block">
            <b class="small">Готовим на двоих:</b>
            <div class="chips">${SLOTS.map(([k, n]) => `<label class="tg"><input type="checkbox" data-two="${k}" ${S.two[k] ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
          </div>
          <div class="set-block">
            <b class="small">Ей своё блюдо (по умолчанию — завтрак):</b>
            <div class="chips">${SPLIT_K.map((k) => `<label class="tg"><input type="checkbox" data-split="${k}" ${S.split[k] ? 'checked' : ''} ${S.two[k] ? '' : 'disabled'}><span>${SLOT_N[k]}</span></label>`).join('')}</div>
          </div>
          <div class="set-block">
            <b class="small">Не ставить при сборке недели:</b>
            <div class="chips">${banned.length ? banned.map((d) => `<button type="button" class="chip sm on" data-ban="${d.id}">${esc(d.n)} ×</button>`).join('') : '<span class="mut small">Пока ничего.</span>'}</div>
          </div>
          ${roomHtml}
          <div class="acts" style="margin-top:12px;"><button type="button" class="ghost sm" data-reset>Сбросить недели к исходным</button></div>
        </section>
        <details class="card fold"><summary><span>Как не сорваться (памятка)</span><span>▾</span></summary>
          <div class="fold-body"><ol class="rules-list">${rules.map(([h, t]) => `<li><b>${h}</b> — ${t}</li>`).join('')}</ol></div>
        </details>`;
    }

    // weekSub === 'plan'
    const evs = P_MOD.mainEvents(w);
    const evesCount = P_MOD.evenings(P_MOD.cookPlan(w));
    const weekCtrl = `<section class="card">
      <div class="chips scroll-x">${ST.S.weeks.map((wk, i) => `<button type="button" class="chip sm ${i === ST.S.cur ? 'on' : ''}" data-week="${i}">${esc(wk.name)}</button>`).join('')}<button type="button" class="chip sm add" data-newweek>+ Новая неделя</button></div>
      ${renaming
        ? `<div class="ren-row"><input id="wname" type="text" maxlength="40" value="${esc(w.name)}"><button type="button" class="btn-sm accent" data-wsave>OK</button><button type="button" class="btn-sm" data-wcancel>Отмена</button></div>`
        : `<div class="wmeta"><label class="small mut">Понедельник: <input id="wstart" type="date" value="${P_MOD.startOf(w)}"></label><span class="pill ok">${evesCount} ${plural(evesCount, 'вечер', 'вечера', 'вечеров')} у плиты</span></div>
        <div class="acts"><button type="button" class="ghost sm" data-shuffle>Собрать заново</button><button type="button" class="ghost sm" data-wrename>Переименовать</button>${ST.S.weeks.length > 1 ? '<button type="button" class="ghost sm" data-delweek>Удалить</button>' : ''}</div>`}
    </section>`;

    const busyCard = `<section class="card">
      <b class="small">Вечером не готовлю (зал / дела) — единственное место настройки:</b>
      <div class="day-tog-grid">${DAYS.map((n, i) => `<button type="button" class="tog ${S.busy[i] ? 'on' : ''}" data-busyday="${i}">${n}</button>`).join('')}</div>
    </section>`;

    const batchesCard = `<section class="card">
      <h3>Партии недели</h3>
      ${evs.length ? `<div class="batches">${evs.map((e) => {
        const b = P_MOD.batchInfo(e);
        return `<div class="batch-row ${b.n === 6 ? 'b3' : ''}"><div><b>${esc(DISH[e.id].n)}</b><small>${P_MOD.occTxt(e, ', ', w)} · ${P_MOD.porTxt(b).replace(/ \(.*/, '')}</small></div><span class="pill">${whenTxt(e)}</span></div>`;
      }).join('')}</div>` : '<p class="mut small">Все дни отмечены как чит-мил.</p>'}
    </section>`;

    const daysGrid = w.days.map((day, di) => {
      const ch = P_MOD.cheatOf(w, di);
      const t = C.dayTot(day);
      return `<article class="card wk-day ${ch ? 'cheat' : ''}">
        <div class="wk-d-top">
          <button type="button" class="wk-jump" data-jumpday="${di}"><b>${DAYS_F[di]}</b> <span class="mut">${P_MOD.dm(di, w)}</span></button>
          <div class="wk-d-r">
            ${ch ? '<span class="badge warn">чит-мил</span>' : `<span class="small"><b>${fmt(t.k)}</b> ккал · ${fmt(t.p)} г Б</span>`}
            <label class="cheat-ck"><input type="checkbox" data-cheat="${di}" ${ch ? 'checked' : ''}><span>Чит-мил</span></label>
          </div>
        </div>
        ${ch ? '' : `<p class="wk-meals">${esc(DISH[day.l[0]].n)} · ${esc(DISH[day.d[0]].n)}</p>`}
      </article>`;
    }).join('');

    return `${subNav}${weekCtrl}${busyCard}${batchesCard}<div class="wk-days">${daysGrid}</div>`;
  }

  /* ---------- МОДАЛЬНЫЕ ОКНА (Блюдо / Замена / Остатки / Нет в наличии) ---------- */
  function openModal(m) { modal = m; renderModal(); document.body.classList.add('lock'); const x = $('#modal .x'); if (x) x.focus(); }
  function closeModal() { modal = null; const el = $('#modal'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('lock'); if (pendingRender) { pendingRender = false; render(); } }

  function renderModal() {
    const el = $('#modal');
    if (modal.kind === 'stock') {
      const w = week(), cands = P_MOD.suggestForStock(w, modal.ing), evs = P_MOD.mainEvents(w);
      el.innerHTML = `<div class="scrim" data-close></div><div class="sheet"><button type="button" class="x" data-close aria-label="Закрыть">×</button>
        <p class="kick">Под остаток: ${esc(C.ingName(modal.ing))}</p><h2>Куда пустить остаток</h2>
        <p class="mut small">Меняется только одна выбранная партия обеда или ужина (завтраки и перекусы не трогаем).</p>
        ${cands.length && evs.length ? cands.map((d) => `<div class="alt-card"><div><b>${esc(d.n)}</b><small>${esc(d.short)}</small></div><select class="alt-pick" data-applystock="${d.id}"><option value="">Заменить партию…</option>${evs.map((e) => `<option value="${e.occ[0].di}:${e.occ[0].k}">${esc(P_MOD.occTxt(e, ', ', w))} (${esc(DISH[e.id].n)})</option>`).join('')}</select></div>`).join('') : '<p class="mut" style="margin-top:12px;">Подходящих блюд нет в этой неделе.</p>'}
      </div>`;
      el.hidden = false; return;
    }

    if (modal.kind === 'oos') {
      const w = week(), info = P_MOD.suggestOutOfStock(w, modal.ing), base = C.ingDef(modal.ing).base || modal.ing;
      el.innerHTML = `<div class="scrim" data-close></div><div class="sheet"><button type="button" class="x" data-close aria-label="Закрыть">×</button>
        <p class="kick">Нет в наличии</p><h2>${esc(C.ingName(modal.ing))}</h2>
        ${info.prAlts.length ? `<h3>1. Заменить на похожий товар</h3><div class="alts">${info.prAlts.map((x) => `<button type="button" class="alt-d" data-oosprod="${base}:${x.idx}"><span><b>${esc(x.p.t)}</b><small>${x.p.price ? dec(x.p.price) + ' ₽' : ''}</small></span></button>`).join('')}</div>` : ''}
        ${info.events.length ? `<h3>${info.prAlts.length ? '2. Или заменить' : 'Заменить'} партию обеда/ужина</h3><p class="mut small">Завтраки и перекусы не трогаем.</p>${info.events.map((e) => `<div class="alt-card"><div><b>${esc(DISH[e.id].n)}</b><small>${esc(P_MOD.occTxt(e, ', ', w))}</small></div><select class="alt-pick" data-oosdish="${e.occ[0].di}:${e.occ[0].k}"><option value="">Выбрать замену…</option>${info.dishAlts.map((d) => `<option value="${d.id}">${esc(d.n)}</option>`).join('')}</select></div>`).join('')}` : '<p class="mut small" style="margin-top:10px;">Этот продукт не входит в партии обедов/ужинов — замени товар в списке или перенеси в Ленту.</p>'}
      </div>`;
      el.hidden = false; return;
    }

    const ctx = modal.di != null, dayo = ctx ? week().days[modal.di] : null;
    const her = ctx && modal.who === 'her' && C.herShown(modal.k);
    const cur = ctx ? (her ? C.herPick(dayo, modal.k) : dayo[modal.k]) : null;
    const id = ctx ? cur[0] : modal.id, d = DISH[id];
    const side = ctx ? cur[1] : (d.sides ? (modal.side || d.sides[0]) : undefined);
    const v = ctx ? cur[2] : modal.v;
    const k = ctx ? modal.k : (d.t === 'm' ? 'd' : d.t), two = !!ST.S.two[k];
    const who = her ? 'her' : two && !(ctx && C.herDish(dayo, k)) ? 'both' : 'me';
    const e = ctx && !d.quick ? P_MOD.eventOf(week(), modal.di, modal.k, who === 'both' ? null : who) : null;

    const m = her ? C.macrosHer(id, side, k, v) : C.macros(id, side, k, 'me', v);
    const mh = who === 'both' ? C.macrosHer(id, side, k, v) : null;
    const mine = C.lines(id, side, v);
    const vi = C.varIngOf(id, side), vcur = vi ? C.varIdx(vi, v) : 0;

    // Исправлен баг двух гарниров: шаги фильтруем ТОЛЬКО по текущему гарниру выбранного дня (а не всем гарнирам партии)!
    const activeSides = new Set([side]);
    const steps = d.steps.filter((s) => !Array.isArray(s) || s[0].split(' ').some((x) => activeSides.has(x))).map((s) => (Array.isArray(s) ? s[1] : s));

    const varBlock = vi ? `<div class="sides"><span>${D.ING[vi].choose}</span>${D.ING[vi].pr.map((x, i) => `<button type="button" class="chip sm ${i === vcur ? 'on' : ''}" ${ctx ? `data-pickvar="${i}"` : `data-pickprod="${vi}:${i}"`}>${esc(x.sn || x.t)}</button>`).join('')}</div>` : '';
    const chooseIngs = [...new Set(mine.map((l) => l.ing))].filter((i) => C.ingDef(i).choose);
    const pickBlock = chooseIngs.map((ci) => `<div class="sides"><span>${C.ingDef(ci).choose}</span>${C.ingDef(ci).pr.map((x, i) => `<button type="button" class="chip sm ${i === C.prodIdx(ci) ? 'on' : ''}" data-pickprod="${ci}:${i}">${esc(x.sn || x.t)}</button>`).join('')}</div>`).join('');
    const sideBlock = varBlock + pickBlock + (d.sides && d.sides.length > 1 ? `<div class="sides"><span>Гарнир</span>${d.sides.map((s) => `<button type="button" class="chip sm ${s === side ? 'on' : ''}" data-side="${s}">${D.SIDES[s].n}</button>`).join('')}</div>` : '');

    const eIdx = e ? e.occ.findIndex((o) => (o.di === modal.di || o.di === modal.di + 7) && o.k === modal.k) : -1;
    const pd = d.t !== 'm' ? [] : e && eIdx > -1 ? plateRows(e, who === 'both', actualMapFor(e.owner || week(), e), eIdx) : C.plateDetails(id, side, v, who === 'both', e ? sumFactorOf(e) : (two ? 1 + ST.S.her : 1), e ? actualMapFor(e.owner || week(), e) : null);
    const plateHtml = pd.length ? `<div class="plate-tbl"><div class="pt-row hd"><span>На тарелку (готовое)</span><span>${her ? 'Ей' : 'Тебе'}</span>${who === 'both' ? '<span>Ей</span>' : ''}</div>${pd.map((x) => `<div class="pt-row"><span>${esc(x.n)} <em>${x.kcal100}/100 г</em></span><b>${C.gExact(her ? x.herG : x.meG)}</b>${who === 'both' ? `<span class="her-g">${C.gExact(x.herG)}</span>` : ''}</div>`).join('')}</div>` : '';

    const bInfo = e ? P_MOD.batchInfo(e) : null;
    const ingRows = mine.map((l) => {
      const p = C.prodOf(l.ing);
      const perMe = her ? C.amt(l, 'her', true) : C.amt(l, 'me', two);
      const tot = bInfo ? (bInfo.need[l.ing] || C.portion(l, who)) : C.portion(l, who) * (modal.count || 1);
      return `<li><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(C.ingName(l.ing))}</a><span>${C.qtyTxt(l.ing, perMe)}</span><span>${C.qtyTxt(l.ing, tot)}</span></li>`;
    }).join('');

    const replaceOnly = modal.tab === 'replace';
    // В обед не предлагаем блюда, которые не хранятся (их готовят прямо к ужину)
    const alts = ctx ? D.DISHES.filter((x) => x.t === d.t && x.id !== id && !(modal.k === 'l' && x.t === 'm' && !x.quick && !(x.keeps > 0))) : [];
    const replaceHtml = ctx ? `<div class="alts">${alts.map((x) => {
      const s2 = x.sides ? x.sides[0] : undefined;
      return `<button type="button" class="alt-d" data-pick="${x.id}">${svgOf(x.id, s2, 'art sm')}<span><b>${esc(x.n)}</b><small>${her ? fmt(C.macrosHer(x.id, s2, modal.k).k) : C.kc(x.id, s2, modal.k)} ккал${x.keeps >= 3 ? ' · 3 дня' : x.keeps > 0 ? ` · ${x.keeps} дн.` : ''}</small></span></button>`;
    }).join('')}</div>` : `<div class="place"><select id="pday">${DAYS_F.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select><select id="pslot">${SLOTS.filter(([sk]) => TYPE[sk] === d.t).map(([sk, n]) => `<option value="${sk}">${n}</option>`).join('')}</select><button type="button" class="btn" data-place>Поставить в «${esc(week().name)}»</button></div>`;

    const isConst = d.t !== 'm';
    const modalTabs = ctx ? `<div class="seg" style="margin:10px 0;"><button type="button" class="${!replaceOnly ? 'on' : ''}" data-mtab="info">Рецепт и тарелка</button><button type="button" class="${replaceOnly ? 'on' : ''}" data-mtab="replace">Заменить блюдо</button></div>` : '';

    el.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true">
      <button type="button" class="x" data-close aria-label="Закрыть">×</button>
      <div class="mhead">${svgOf(id, side, 'art md', v)}<div><p class="kick">${ctx ? `${SLOT_N[modal.k]} · ${DAYS_F[modal.di]}${her ? ' · ей' : ''}` : TYPE_N[d.t]}</p><h2 id="mt">${esc(d.n)}</h2><p class="small mut">${d.time} мин (руками ${d.act}) · ${d.keeps ? `хранится ${d.keeps} дн.` : 'сразу к столу'}</p></div></div>
      ${modalTabs}
      ${replaceOnly
        ? `${isConst ? '<p class="note-line">Это постоянный приём: при автоподстройке он не меняется, но вручную его можно заменить.</p>' : (e && e.occ.length > 1 ? `<p class="note-line">Партия: ${esc(P_MOD.occTxt(e, ', ', week()))} — заменю всю партию (если новое блюдо хранится столько же).</p>` : '')}${replaceHtml}${isConst && ctx ? `<button type="button" class="ghost sm full-w" style="margin-top:10px;" data-applyall="${modal.k}:${her ? 'her' : 'me'}">Поставить «${esc(d.n)}» на всю неделю</button>` : ''}`
        : `${sideBlock}
          <div class="macro"><div><b>${fmt(m.k)}</b><span>ккал</span></div><div><b>${fmt(m.p)}</b><span>белок, г</span></div><div><b>${fmt(m.f)}</b><span>жиры, г</span></div><div><b>${fmt(m.c)}</b><span>углев., г</span></div></div>
          ${mh ? `<p class="small mut" style="margin-top:4px;">Её порция: ${fmt(mh.k)} ккал, ${fmt(mh.p)} г белка.</p>` : ''}
          ${e && d.t === 'm' ? `<div style="margin-top:10px;">${shapeSelect(e)}</div>` : ''}
          ${plateHtml ? `<h3>На тарелке</h3>${plateHtml}` : ''}
          <h3>Продукты (сырые)</h3>
          <ul class="ing"><li class="ih"><span>Продукт</span><span>Порция</span><span>${bInfo && e.occ.length > 1 ? 'Вся партия' : who === 'both' ? 'На двоих' : 'Итого'}</span></li>${ingRows}</ul>
          <h3>Как готовить</h3>
          <ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
          ${d.tip ? `<p class="tip">${esc(d.tip)}</p>` : ''}
          <button type="button" class="ghost sm" style="margin-top:12px;" data-ban="${id}">${ST.S.ban[id] ? 'Снова ставить при сборке' : 'Не ставить при сборке'}</button>
          ${!ctx ? `<h3>Поставить в план</h3>${replaceHtml}` : ''}`}
    </div>`;
    el.hidden = false;
  }

  function render() {
    renderNav();
    renderTopBar();
    const v = $('#view');
    v.innerHTML = staleBar() + inviteBar() + (tab === 'today' ? viewToday() : tab === 'cook' ? viewCook() : tab === 'shop' ? viewShop() : viewWeek());
    if (modal) renderModal();
  }

  function setTab(t) {
    tab = t; renaming = false;
    try { history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; }
    render(); window.scrollTo(0, 0);
  }

  function setSlot(di, k, id, who) {
    const d = DISH[id], v = d.sides ? [id, d.sides[0]] : [id], day = week().days[di];
    if (who === 'her') day.her = { ...(day.her || {}), [k]: v };
    else {
      if (ST.S.split[k] && SPLIT_K.includes(k) && !(day.her && day.her[k])) day.her = { ...(day.her || {}), [k]: day[k].slice() };
      day[k] = v;
    }
    ST.save();
  }

  const noLunchTxt = (id) => `«${DISH[id].n}» не хранится и готовится прямо к ужину, поэтому в обед его не поставить. Выбери ужин.`;

  function replaceDish(di, k, id, who, side) {
    if (TYPE[k] === 'm' && who !== 'her') return P_MOD.replaceMain(week(), di, k, id, side);
    setSlot(di, k, id, who);
    return '';
  }

  function setBusy(i, on) {
    const u = snapshot('Вернул как было');
    ST.S.busy = ST.S.busy.slice(); ST.S.busy[i] = on ? 1 : 0;
    // Прошедшие недели не перекладываем: они уже съедены
    const today = todayISO();
    const before = JSON.stringify(ST.S.weeks.map((w) => w.days));
    ST.S.weeks.forEach((w) => { if (addDays(P_MOD.startOf(w), 6) >= today) P_MOD.relayout(w); });
    const moved = before !== JSON.stringify(ST.S.weeks.map((w) => w.days));
    ST.save(); render();
    toast(`${DAYS_F[i]}: ${on ? 'вечером не готовишь' : 'вечер свободен'}. ${moved ? 'Партии переложены, блюда в некоторых днях поменялись' : 'Готовка переставлена, блюда те же'} (завтраки/перекусы не затронуты).`, u);
  }

  function copyForKuper() {
    const w = week(), P = P_MOD.purchase(w);
    const out = [`${w.name} (${P_MOD.weekRange(w)}) — список покупок`];
    const kIds = Object.keys(P).filter((i) => P[i].where === 'k' && P[i].now > 0);
    const lIds = Object.keys(P).filter((i) => !C.atHome(P[i]) && (P[i].where === 'l' || P[i].later.length));
    if (kIds.length) {
      out.push('', '== ЗАКАЗ В КУПЕР (Перекрёсток, sid=' + SID + ') ==');
      for (const cat of Object.keys(D.CATS)) {
        const cs = kIds.filter((i) => C.ingDef(i).cat === cat); if (!cs.length) continue;
        out.push('', D.CATS[cat] + ':');
        cs.forEach((i) => {
          const r = P[i], p = C.prodOf(i), c = C.costOf(r);
          if (cat === 'pantry') out.push(`- ${C.ingDef(i).n} — проверь дома, если нет: ${c.kTxt || '1 уп.'} | ${p.t} | ${prodUrl(p)}`);
          else out.push(`- ${C.ingDef(i).n} — ${c.kTxt} | ${p.t} | ${prodUrl(p)}`);
        });
      }
    }
    if (lIds.length) {
      out.push('', '== В ЛЕНТЕ У ДОМА (докупка) ==');
      lIds.forEach((i) => {
        const r = P[i], c = C.costOf(r);
        out.push(`- ${C.ingDef(i).n} — ${c.lTxt}${r.later.length ? ' (к ' + r.later.map((x) => P_MOD.dayDat(x.day, w)).join(', ') + ')' : ''}`);
      });
    }
    const txt = out.join('\n');
    const done = () => toast('Список со ссылками для Купера скопирован');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast('Не удалось скопировать'));
    else toast('Копирование недоступно');
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, [data-close]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.close != null) { closeModal(); return; }
    if (ds.tab) { setTab(ds.tab); return; }
    if (ds.gonext) {
      const nx = P_MOD.nextOf(week()), i = ST.S.weeks.indexOf(nx);
      if (i > -1) { ST.S.cur = i; selDay = 0; setTab(ds.gonext); window.scrollTo(0, 0); }
      return;
    }
    if (ds.selday != null) { selDay = +ds.selday; render(); return; }
    if (ds.jumpday != null) { selDay = +ds.jumpday; tab = 'today'; render(); window.scrollTo(0, 0); return; }
    if (ds.week != null) { ST.S.cur = +ds.week; selDay = todayIdxOf(week()); renaming = false; ST.save(); render(); return; }
    if (ds.weeksub) { weekSub = ds.weeksub; render(); return; }
    if (ds.reload != null) { location.reload(); return; }
    if (ds.shopv) { shopView = ds.shopv; render(); return; }
    if (ds.filter) { dishFilter = ds.filter; render(); return; }
    if (ds.potreset) { delete actualW[ds.potreset]; render(); return; }
    if (ds.togglecalc != null) { openCalc[ds.togglecalc] = !openCalc[ds.togglecalc]; render(); return; }
    if (ds.rowmore) { openRows[ds.rowmore] = !openRows[ds.rowmore]; render(); return; }
    if (ds.stockdel) { if (week().stock) delete week().stock[ds.stockdel]; ST.save(); render(); return; }
    if (ds.quickstock) {
      const ing = ds.quickstock, w = week(), [, mul] = stockUnit(ing), p = C.prodOf(ing);
      w.stock = w.stock || {};
      w.stock[ing] = mul > 1 ? mul : (p.w || 100);
      ST.save(); render(); toast(`Добавил в «Есть дома»: ${C.shortIngName(ing)}`); return;
    }
    if (ds.forstock) { openModal({ kind: 'stock', ing: ds.forstock }); return; }
    if (ds.oos) { openModal({ kind: 'oos', ing: ds.oos }); return; }
    if (ds.oosprod) {
      const [base, idx] = ds.oosprod.split(':'), from = C.ingDef(modal.ing).vi;
      if (!D.ING[base] || !D.ING[base].pr[+idx]) return;
      const u = snapshot('Вернул как было');
      if (from != null) {
        // Вариант рыбы/макарон задан прямо в блюдах недели — меняем его там, где стоял закончившийся товар
        const w = week(), fix = (x) => {
          // Вариант бывает задан явно (x[2]) или по умолчанию (общий выбор товара)
          if (!Array.isArray(x) || C.varIngOf(x[0], x[1]) !== base) return;
          const cur = Number.isInteger(x[2]) ? x[2] : C.varIdx(base, x[2]);
          if (cur === from) x[2] = +idx;
        };
        for (const day of w.days) { fix(day.l); fix(day.d); }
        const nx = P_MOD.nextOf(w), cin = nx ? P_MOD.carryIn(nx) : new Set();
        if (nx) for (const k of ['l', 'd']) if (cin.has('0' + k)) fix(nx.days[0][k]);
      } else ST.S.prod[base] = +idx;
      ST.save(); closeModal(); render(); toast('Товар заменён', u); return;
    }
    if (ds.open) {
      const parts = ds.open.split(':');
      const di = +parts[0], k = parts[1], p3 = parts[2];
      openModal({ di, k, who: p3 === 'her' ? 'her' : undefined, tab: p3 === 'replace' ? 'replace' : 'info' });
      return;
    }
    if (ds.mtab && modal) { modal.tab = ds.mtab; renderModal(); return; }
    if (ds.cook != null) {
      const e = P_MOD.cookPlan(week())[+ds.cook];
      if (e) openModal({ di: e.occ[0].di, k: e.occ[0].k, who: e.occ[0].who, tab: 'info' });
      return;
    }
    if (ds.dish) { openModal({ id: ds.dish, count: 1, tab: 'info' }); return; }
    if (ds.pickvar != null && modal && modal.di != null) {
      const w = week(), i = +ds.pickvar, e = TYPE[modal.k] === 'm' ? P_MOD.eventOf(w, modal.di, modal.k) : null;
      const targets = e ? e.occ.map((o) => P_MOD.local(e.owner || w, o)) : [{ w, o: { di: modal.di, k: modal.k } }];
      for (const x of targets) { const day = x.w.days[x.o.di], cur = day[x.o.k]; if (C.varIngOf(cur[0], cur[1])) day[x.o.k] = [cur[0], cur[1], i]; }
      ST.save(); render(); return;
    }
    if (ds.pickprod) { const [ing, i] = ds.pickprod.split(':'); if (D.ING[ing] && D.ING[ing].pr[+i]) { ST.S.prod[ing] = +i; ST.save(); render(); } return; }
    if (ds.side && modal) {
      if (modal.di != null) { week().days[modal.di][modal.k][1] = ds.side; ST.save(); render(); }
      else { modal.side = ds.side; renderModal(); }
      return;
    }
    if (ds.pick && modal) {
      const u = snapshot('Вернул как было');
      const note = replaceDish(modal.di, modal.k, ds.pick, modal.who);
      if (note === null) { toast(noLunchTxt(ds.pick)); return; }
      ST.save(); modal.tab = 'info'; render();
      toast('Заменил на «' + DISH[ds.pick].n + '»' + note, u);
      return;
    }
    if (ds.applyall && modal) {
      const [k, who] = ds.applyall.split(':');
      const dayo = week().days[modal.di], cur = who === 'her' ? C.herPick(dayo, k) : dayo[k];
      const u = snapshot('Вернул как было');
      for (let di = 0; di < 7; di++) setSlot(di, k, cur[0], who === 'her' ? 'her' : undefined);
      ST.save(); closeModal(); render();
      toast(`«${DISH[cur[0]].n}» поставлено на всю неделю`, u); return;
    }
    if (ds.place != null && modal) {
      const di = +$('#pday').value, k = $('#pslot').value;
      if (P_MOD.cheatOf(week(), di)) { toast(`${DAYS_F[di]} — чит-мил.`); return; }
      const u = snapshot('Вернул как было');
      if (replaceDish(di, k, modal.id, null, modal.side && DISH[modal.id].sides ? modal.side : undefined) === null) { toast(noLunchTxt(modal.id)); return; }
      ST.save(); closeModal(); render(); toast('Поставил в ' + DAYS[di] + ', ' + SLOT_GEN[k], u); return;
    }
    if (ds.ban) {
      const id = ds.ban;
      if (ST.S.ban[id]) delete ST.S.ban[id];
      else { const why = ST.banBlock(ST.S.ban, id); if (why) { toast(why); return; } ST.S.ban[id] = 1; }
      ST.save(); render(); return;
    }
    if (ds.busyday != null) { setBusy(+ds.busyday, !ST.S.busy[+ds.busyday]); return; }
    if (ds.uncheat != null) {
      const w = week(), di = +ds.uncheat, u = snapshot('Вернул как было');
      w.cheat[di] = 0; P_MOD.relayout(w); ST.save(); render(); toast(`${DAYS_F[di]} снова по плану`, u); return;
    }
    if (ds.where) {
      const [ing, wh] = ds.where.split(':');
      if (C.ingDef(ing) && (WHERE[wh] || wh === 'auto')) {
        const u = snapshot('Вернул как было');
        if (wh === 'auto') delete ST.S.where[ing];
        else ST.S.where[ing] = wh;
        delete openRows[ing];
        ST.save(); render();
        const nm = C.ingDef(ing).n;
        toast(wh === 'auto' ? `«${nm}» — снова авторазделение` : `«${nm}» → перенесено в ${WHERE[wh]}`, u);
      }
      return;
    }
    if (ds.newweek != null) {
      const days = P_MOD.genWeek(null, null, { prev: ST.S.weeks[ST.S.weeks.length - 1] });
      ST.S.weeks.push({ id: ST.newId(), name: 'Неделя ' + (ST.S.weeks.length + 1), start: addDays(P_MOD.startOf(ST.S.weeks[ST.S.weeks.length - 1]), 7), days, cheat: [0, 0, 0, 0, 0, 0, 0], g: days.g, stock: {} });
      ST.S.cur = ST.S.weeks.length - 1; selDay = 0; ST.save(); render(); toast('Собрал новую неделю (3 дня · 2 готовки)'); return;
    }
    if (ds.shuffle != null) {
      if (typeof window.confirm === 'function' && !window.confirm('Собрать обеды и ужины этой недели заново? Завтраки, перекусы и десерты не изменятся.')) return;
      const u = snapshot('Вернул как было'), w = week();
      const days = P_MOD.genWeek(null, w.cheat, { prev: P_MOD.prevOf(w), days: w.days });
      w.days = days; w.g = days.g; ST.save(); render(); toast('Обеды и ужины пересобраны', u); return;
    }
    if (ds.wrename != null) { renaming = true; render(); const i = $('#wname'); if (i) { i.focus(); i.select(); } return; }
    if (ds.wsave != null) { const inp = $('#wname'); const val = inp ? inp.value.trim().slice(0, 40) : ''; renaming = false; if (val) { week().name = val; ST.save(); } render(); return; }
    if (ds.wcancel != null) { renaming = false; render(); return; }
    if (ds.delweek != null) {
      if (typeof window.confirm === 'function' && !window.confirm(`Удалить «${week().name}»?`)) return;
      const u = snapshot('Неделя восстановлена');
      ST.S.weeks.splice(ST.S.cur, 1); ST.S.cur = Math.max(0, ST.S.cur - 1); ST.pruneChecked(); ST.save(); ST.saveChecked(); render(); toast('Неделя удалена', u); return;
    }
    if (ds.reset != null) {
      if (typeof window.confirm === 'function' && !window.confirm('Вернуть все недели к исходным?')) return;
      const u = snapshot('Вернул твои недели');
      ST.S.weeks = ST.defaults().weeks; ST.S.cur = 1; ST.checked = {}; ST.save(); ST.saveChecked(); render(); toast('Недели сброшены', u); return;
    }
    if (ds.roomnew != null) { t.disabled = true; ST.createRoom().then(() => { render(); toast('Общий план создан'); }, () => { t.disabled = false; toast('Сервер не ответил'); }); return; }
    if (ds.roomjoin != null) {
      const inp = $('#roomcode'), code = (ds.roomjoin || (inp ? inp.value : '')).trim().toLowerCase();
      if (!ST.CODE_RE.test(code)) { toast('Код — 12 символов'); return; }
      t.disabled = true;
      ST.joinRoom(code).then((r) => { if (r === 'none') { t.disabled = false; toast('Код не найден'); } else { dropInvite(); render(); toast('Подключено к общему плану'); } }, () => { t.disabled = false; toast('Сервер не ответил'); });
      return;
    }
    if (ds.roomleave != null) { dropInvite(); ST.room.code = ''; ST.room.rev = -1; ST.room.err = ''; ST.room.dirty = false; ST.room.last = ''; ST.saveRoom(); render(); toast('Отключено'); return; }
    if (ds.roomcopy != null) { if (navigator.clipboard) navigator.clipboard.writeText(ST.shareLink()).then(() => toast('Ссылка скопирована'), () => toast('Не вышло скопировать')); return; }
    if (ds.undo != null && undo) { const f = undo; undo = null; $('#toast').hidden = true; f(); return; }
    if (t.id === 'uncheck') { const pre = week().id + ':'; for (const key in ST.checked) if (key.startsWith(pre)) delete ST.checked[key]; ST.saveChecked(); render(); return; }
    if (t.id === 'copy') { copyForKuper(); return; }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target, ds = t.dataset;
    if (t.id === 'topweek') { ST.S.cur = +t.value; selDay = todayIdxOf(week()); ST.save(); render(); return; }
    if (ds.check) { if (t.checked) ST.checked[ds.check] = 1; else delete ST.checked[ds.check]; ST.saveChecked(); const row = t.closest('.shop-row'); if (row) row.classList.toggle('done', t.checked); return; }
    if (ds.prod) { ST.S.prod[ds.prod] = +t.value; ST.save(); render(); return; }
    if (ds.shapesel) {
      const [wi, di, k] = ds.shapesel.split(':'), w = ST.S.weeks[+wi], u = snapshot('Вернул как было');
      if (w && P_MOD.reshape(w, { di: +di, k }, t.value)) { ST.save(); render(); toast('Размер партии изменён', u); }
      else { toast('Нельзя сложить партию так (срок хранения или чит-мил)'); render(); }
      return;
    }
    if (ds.applystock && t.value && modal) {
      const [di, k] = t.value.split(':');
      const u = snapshot('Вернул как было');
      const note = P_MOD.replaceMain(week(), +di, k, ds.applystock);
      if (note === null) { toast(noLunchTxt(ds.applystock)); return; }
      ST.save(); closeModal(); render(); toast('Поставлено: ' + DISH[ds.applystock].n + note, u); return;
    }
    if (ds.oosdish && t.value && modal) {
      const [di, k] = ds.oosdish.split(':');
      const u = snapshot('Вернул как было');
      const note = P_MOD.replaceMain(week(), +di, k, t.value);
      if (note === null) { toast(noLunchTxt(t.value)); return; }
      ST.save(); closeModal(); render(); toast('Заменено на: ' + DISH[t.value].n + note, u); return;
    }
    if (ds.two) { ST.S.two[ds.two] = t.checked ? 1 : 0; ST.save(); render(); return; }
    if (ds.split) { ST.S.split[ds.split] = t.checked ? 1 : 0; ST.save(); render(); return; }
    if (ds.cheat != null) {
      const w = week(), i = +ds.cheat, u = snapshot('Вернул как было');
      w.cheat = (w.cheat || [0, 0, 0, 0, 0, 0, 0]).slice(); w.cheat[i] = t.checked ? 1 : 0;
      P_MOD.relayout(w); ST.save(); render();
      toast(t.checked ? `${DAYS_F[i]} — чит-мил. Обеды/ужины переложены.` : `${DAYS_F[i]} снова по плану`, u); return;
    }
    if (ds.stock) {
      const [, mul] = stockUnit(ds.stock), v = +t.value, w = week();
      w.stock = w.stock || {};
      if (isFinite(v) && v > 0) w.stock[ds.stock] = Math.min(100000, Math.round(v * mul * 100) / 100);
      else delete w.stock[ds.stock];
      ST.save(); render(); return;
    }
    if (t.id === 'stockadd' && t.value) {
      const ing = t.value;
      if (Object.hasOwn(D.ING, ing)) {
        const w = week(), [, mul] = stockUnit(ing), p = C.prodOf(ing);
        w.stock = w.stock || {}; w.stock[ing] = mul > 1 ? mul : (p.w || 100);
        ST.save(); render();
      }
      return;
    }
    if (ds.potw != null) {
      // Пустое поле — вернуться к плану; неправдоподобный вес (меньше 30% или больше 3× плана) не принимаем
      const ck = ds.potw, exp = +t.dataset.expected || 0, tare = useTareMap[ck] ? ST.S.tare : 0;
      if (t.value === '') { delete actualW[ck]; render(); return; }
      const net = (+t.value || 0) - tare;
      if (!(net >= Math.max(50, exp * 0.3)) || (exp && net > exp * 3)) {
        delete actualW[ck]; render();
        toast(tare && net < exp * 0.3 ? `Похоже, вес без формы: сними галочку «с формой» или введи вес вместе с ней (+${tare} г).` : `Вес ${Math.max(0, Math.round(net))} г не похож на правду (план ~${exp} г) — оставил план.`);
        return;
      }
      actualW[ck] = Math.round(net); render(); return;
    }
    if (ds.pottare != null) {
      const ck = ds.pottare;
      useTareMap[ck] = t.checked;
      render(); return;
    }
    if (t.id === 'wstart' && okISO(t.value)) { week().start = mondayOf(t.value); ST.save(); render(); return; }
    if (t.id === 'kcal') { ST.S.kcal = Math.min(4000, Math.max(1700, Math.round(+t.value || 2000))); ST.save(); render(); return; }
    if (t.id === 'tare') { ST.S.tare = Math.min(5000, Math.max(0, Math.round(+t.value || 0))); ST.save(); render(); return; }
    if (t.id === 'her') { ST.S.her = Math.min(1, Math.max(0.5, +t.value / 100)); ST.save(); render(); return; }
  });

  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'her') {
      ST.S.her = Math.min(1, Math.max(0.5, +ev.target.value / 100));
      const v = $('#herv'); if (v) v.textContent = ev.target.value + '%';
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && modal) closeModal();
    if (ev.key === 'Escape' && renaming) { renaming = false; render(); }
  });

  window.addEventListener('hashchange', () => { fromHash(); render(); });
  fromHash();
  render();

  if (ST.serverOn()) {
    setInterval(() => { if (!ST.room.code || document.visibilityState !== 'visible') return; if (ST.room.dirty) ST.push(); else ST.pull(); }, 4000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (ST.room.dirty) ST.push(); else ST.pull(); } });
    if (ST.room.code) setTimeout(() => (ST.room.dirty ? ST.push() : ST.pull()), 0);
  }

  if ('serviceWorker' in navigator && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  // API для автотестов
  if (window.__MENU_TEST_ON__) {
    window.__MENU_TEST__ = {
      get S() { return ST.S; }, set S(v) { ST.S = v; },
      get checked() { return ST.checked; }, set checked(v) { ST.checked = v; },
      get stale() { return ST.stale; },
      room: ST.room, D, DISH, SLOTS, MY_VERSION: ST.MY_VERSION,
      C, P_MOD, ST,
      valid: ST.valid, validChecked: ST.validChecked, defaults: ST.defaults,
      genWeek: P_MOD.genWeek, rng: P_MOD.rng, limits: P_MOD.limits,
      dayTot: C.dayTot, dayTotHer: C.dayTotHer, macros: C.macros, macrosHer: C.macrosHer,
      lines: C.lines, rawLines: C.rawLines, amt: C.amt, both: C.both,
      plateOf: C.plateOf, platePer: C.platePer, plateDetails: C.plateDetails, plateTxt: C.plateTxt,
      cookPlan: P_MOD.cookPlan, mainEvents: P_MOD.mainEvents, carryIn: P_MOD.carryIn,
      batchInfo: P_MOD.batchInfo, busyEv: P_MOD.busyEv, capOf: P_MOD.capOf, cookAt: P_MOD.cookAt,
      replaceMain: P_MOD.replaceMain, reshape: P_MOD.reshape, relayout: P_MOD.relayout, shapeOk: P_MOD.shapeOk,
      uses: P_MOD.uses, purchase: P_MOD.purchase, costOf: C.costOf, buy: C.buy, shopping: P_MOD.shopping,
      qtyTxt: C.qtyTxt, varIngOf: C.varIngOf, render, openModal, closeModal, setTab,
      push: ST.push, pull: ST.pull, save: ST.save, saveRoom: ST.saveRoom, loadRoom: ST.loadRoom, applyRemote: ST.applyRemote,
      setSelDay(i) { selDay = i; }, setShopView(v) { shopView = v; }, setWeekSub(v) { weekSub = v; },
      setActualW(k, v) { actualW[k] = v; }, batchKeyOf, plateRows
    };
  }
})();
