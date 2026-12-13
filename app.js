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
  const HER0 = 0.85;
  const SPLIT_K = ['b', 'e']; // приёмы, где у неё может быть своё блюдо
  const GRP_RE = /^([0-6][ld])([0-6][ld])?$/;
  const slotKey = (di, k) => di + k;
  const parseKey = (s) => ({ di: +s[0], k: s[1] });
  const grpSlots = (g) => (g.length > 2 ? [g.slice(0, 2), g.slice(2)] : [g]).map(parseKey);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el) => (el || document).querySelector(s);
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
  const dec = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* без хранилища тоже работаем */ } }
  };
  const ICON = {
    swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /* ---------- состояние ---------- */
  const ID_RE = /^[a-z0-9]{1,12}$/;
  const newId = () => (Math.random().toString(36).slice(2) + '00000000').slice(0, 8);
  function defaults() {
    return { v: 2, weeks: D.WEEKS.map((w, i) => ({ id: 'w' + i, name: w.name, days: clone(w.days), cheat: [0, 0, 0, 0, 0, 0, 0] })), cur: 0, her: HER0, two: { b: 1, l: 1, s: 1, d: 1, e: 1 }, split: { b: 0, e: 0 }, kcal: 2000, prod: {}, where: {}, busy: [0, 0, 0, 0, 0, 0, 0], ban: {} };
  }
  const ALIAS = { e_apple: 'e_zef' }; // убранные блюда → чем заменить в сохранённых неделях
  function slotVal(v, k, fallback) {
    const arr = Array.isArray(v) ? v.slice() : [];
    if (ALIAS[arr[0]]) arr[0] = ALIAS[arr[0]];
    const id = typeof arr[0] === 'string' && DISH[arr[0]] && DISH[arr[0]].t === TYPE[k] ? arr[0] : fallback[0];
    const d = DISH[id];
    if (!d.sides) return [id];
    return [id, d.sides.includes(arr[1]) ? arr[1] : d.sides[0]];
  }
  // Сколько блюд в разделе обязательно остаётся для перемешивания
  const BAN_GROUPS = [['b', (d) => d.t === 'b', 2, 'завтрака'], ['s', (d) => d.t === 's', 2, 'перекуса'], ['e', (d) => d.t === 'e', 1, 'десерт'], ['m', (d) => d.tag === 'batch', 2, 'блюда, которые готовятся на 2 дня']];
  const banBlock = (ban, id) => { const d = DISH[id]; for (const [, f, min, n] of BAN_GROUPS) if (f(d) && D.DISHES.filter((x) => f(x) && !ban[x.id] && x.id !== id).length < min) return `Нужно оставить хотя бы ${min} ${n}`; return ''; };
  function valid(st) {
    if (!st || typeof st !== 'object' || !Array.isArray(st.weeks) || !st.weeks.length) return null;
    const out = defaults(), seen = new Set();
    out.weeks = st.weeks.slice(0, 30).map((w, i) => {
      let id = w && typeof w.id === 'string' && ID_RE.test(w.id) ? w.id : 'w' + i;
      while (seen.has(id)) id = newId();
      seen.add(id);
      return {
        id, name: w && typeof w.name === 'string' && w.name.trim() ? w.name.trim().slice(0, 40) : 'Неделя ' + (i + 1),
        days: Array.from({ length: 7 }, (_, di) => {
          const d = (w && Array.isArray(w.days) && w.days[di]) || {};
          const o = {};
          for (const [k] of SLOTS) o[k] = slotVal(d[k], k, D.WEEKS[0].days[di][k]);
          // её отдельный завтрак / вечер
          if (d.her && typeof d.her === 'object') for (const k of SPLIT_K) if (Array.isArray(d.her[k]) && DISH[d.her[k][0]] && DISH[d.her[k][0]].t === TYPE[k]) (o.her = o.her || {})[k] = slotVal(d.her[k], k, o[k]);
          return o;
        }),
        cheat: Array.from({ length: 7 }, (_, di) => (w && Array.isArray(w.cheat) && w.cheat[di] ? 1 : 0)),
        g: w && Array.isArray(w.g) ? [...new Set(w.g.filter((g) => typeof g === 'string' && GRP_RE.test(g) && shapeOf(grpSlots(g))))].slice(0, 14) : null
      };
    });
    out.cur = Math.min(Math.max(0, st.cur | 0), out.weeks.length - 1);
    if (typeof st.her === 'number' && isFinite(st.her)) out.her = Math.min(1, Math.max(0.5, Math.round(st.her * 100) / 100));
    if (st.v !== 2 && out.her === 0.8) out.her = HER0; // старое значение по умолчанию → новое
    if (st.two && typeof st.two === 'object') for (const [k] of SLOTS) out.two[k] = st.two[k] ? 1 : 0;
    if (st.split && typeof st.split === 'object') for (const k of SPLIT_K) out.split[k] = st.split[k] ? 1 : 0;
    if (typeof st.kcal === 'number' && st.kcal >= 1200 && st.kcal <= 4000) out.kcal = Math.round(st.kcal);
    if (st.prod && typeof st.prod === 'object') for (const k in st.prod) if (Object.hasOwn(D.ING, k) && Number.isInteger(st.prod[k]) && st.prod[k] >= 0 && st.prod[k] < D.ING[k].pr.length) out.prod[k] = st.prod[k];
    if (st.where && typeof st.where === 'object') for (const k in st.where) if (Object.hasOwn(D.ING, k) && (st.where[k] === 'l' || st.where[k] === 'k')) out.where[k] = st.where[k];
    if (Array.isArray(st.busy)) out.busy = Array.from({ length: 7 }, (_, i) => (st.busy[i] ? 1 : 0));
    if (st.ban && typeof st.ban === 'object') for (const k in st.ban) if (Object.hasOwn(DISH, k) && st.ban[k] && !banBlock(out.ban, k)) out.ban[k] = 1;
    return out;
  }
  // Отметки «куплено»: ключ «неделя:продукт», значение 1
  const CK_RE = /^([a-z0-9]{1,12}):([A-Za-z]{1,24})$/;
  function validChecked(c) {
    const out = {};
    if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
    const keys = Object.keys(c);
    if (keys.length > 2000) return out;
    for (const key of keys) {
      const k2 = /^\d{1,2}:/.test(key) ? 'w' + key : key; // старый формат: номер недели
      const m = CK_RE.exec(k2);
      if (m && Object.hasOwn(D.ING, m[2]) && c[key] === 1) out[k2] = 1;
    }
    return out;
  }
  let S = null;
  try { S = valid(JSON.parse(ls.get(LS_KEY) || 'null')); } catch (e) { S = null; }
  if (!S) S = defaults();
  let checked = {};
  try { checked = validChecked(JSON.parse(ls.get(LS_CHECK) || '{}')); } catch (e) { checked = {}; }
  const week = () => S.weeks[S.cur];
  function pruneChecked() { const ids = new Set(S.weeks.map((w) => w.id)); for (const key in checked) if (!ids.has(key.split(':')[0])) delete checked[key]; }
  pruneChecked();
  const anyTwo = () => SLOTS.some(([k]) => S.two[k]);

  /* ---------- порции и КБЖУ ---------- */
  const prodOf = (ing) => D.ING[ing].pr[S.prod[ing] || 0] || D.ING[ing].pr[0];
  const nut = (ing) => { const p = prodOf(ing); return p.k != null ? p : D.ING[ing]; };
  const fbOf = (ing) => { const p = prodOf(ing); return p.k != null && p.fb != null ? p.fb : (D.ING[ing].fb || 0); };
  // Строки блюда с гарниром: fl 'f' — свежим при подаче, 'e' — яйца штуками; side — строка гарнира
  function rawLines(id, side) {
    const d = DISH[id];
    const out = d.ing.map(([ing, q, fl]) => ({ ing, q, fl: fl || (D.ING[ing].fresh ? 'f' : ''), side: false }));
    const sd = d.sides && side && D.SIDES[side];
    if (sd) for (const [ing, q] of sd.ing) out.push({ ing, q, fl: sd.fresh || D.ING[ing].fresh ? 'f' : '', side: true });
    return out;
  }
  // То же, но одинаковые продукты слиты в одну строку (масло в блюде и в гарнире)
  function lines(id, side) {
    const m = new Map();
    for (const l of rawLines(id, side)) {
      const x = m.get(l.ing);
      if (!x) { m.set(l.ing, { ...l }); continue; }
      x.q += l.q; x.side = x.side && l.side;
      x.fl = x.fl === 'f' && l.fl === 'f' ? 'f' : x.fl === 'e' || l.fl === 'e' ? 'e' : '';
    }
    return [...m.values()];
  }
  // Сколько продукта (г, мл или шт.) съедает один человек. who: 'me' | 'her'; two — ест ли она этот приём.
  function amt(l, who, two) {
    if (who === 'her' && !two) return 0;
    const I = D.ING[l.ing], p = prodOf(l.ing);
    if (I.share) { const sh = p.share || I.share; return l.q * p.w * (two ? sh[who === 'her' ? 1 : 0] : 0.5); }
    if (I.whole) return l.q * (I.u === 'pcs' ? 1 : I.jar ? p.w : (p.pcw || I.pcw || 1));
    if (l.fl === 'e') return who === 'her' ? Math.max(1, Math.floor(l.q * S.her + 1e-9)) : l.q;
    return l.q * (p.pq || 1) * (who === 'her' ? S.her : 1);
  }
  const both = (l, two) => amt(l, 'me', two) + amt(l, 'her', two);
  // Чит-мил: в этот день дома ничего не готовим и не покупаем
  const cheatOf = (w, di) => !!(w && w.cheat && di >= 0 && w.cheat[di]);
  // Её своё блюдо в приёме (если включены раздельные приёмы и блюдо отличается от его)
  // Раздельный приём включён: у неё своя строка, даже если блюдо совпало с его
  const herShown = (k) => SPLIT_K.includes(k) && !!S.split[k] && !!S.two[k];
  const herPick = (day, k) => (day.her && day.her[k]) || day[k];
  const herDish = (day, k) => (S.split[k] && S.two[k] && day.her && day.her[k] && day.her[k][0] !== day[k][0] ? day.her[k] : null);
  // Кто что ест в приёме: [{ id, side, who }], who — 'both' (одно блюдо на двоих), 'me' или 'her'
  function eaters(day, k) {
    const me = { id: day[k][0], side: day[k][1] };
    if (!S.two[k]) return [{ ...me, who: 'me' }];
    const h = herDish(day, k);
    return h ? [{ ...me, who: 'me' }, { id: h[0], side: h[1], who: 'her' }] : [{ ...me, who: 'both' }];
  }
  // Сколько продукта уходит на приём: на двоих, только ему или только ей
  function portion(l, who) {
    if (who === 'both') return both(l, true);
    if (who === 'me' || D.ING[l.ing].share) return amt(l, 'me', false);
    return amt(l, 'her', true);
  }
  const Z = () => ({ k: 0, p: 0, f: 0, c: 0, fb: 0 });
  function addNut(t, ing, a) { const n = nut(ing), m = D.ING[ing].u === 'pcs' ? a : a / 100; t.k += n.k * m; t.p += n.p * m; t.f += n.f * m; t.c += n.c * m; t.fb += fbOf(ing) * m; return t; }
  const twoFor = (k) => (k ? !!S.two[k] : anyTwo());
  // Его (или её) порция блюда в приёме k; без k — как будто приём общий, если есть общие приёмы
  function macros(id, side, k, who) { const two = twoFor(k), t = Z(); for (const l of lines(id, side)) addNut(t, l.ing, amt(l, who || 'me', two)); return t; }
  const macrosHer = (id, side, k) => macros(id, side, k, 'her');
  function dayTot(day) { const t = Z(); for (const [k] of SLOTS) { const m = macros(day[k][0], day[k][1], k); for (const x in t) t[x] += m[x]; } return t; }
  function dayTotHer(day) { const t = Z(); for (const [k] of SLOTS) if (S.two[k]) { const h = herDish(day, k) || day[k], m = macrosHer(h[0], h[1], k); for (const x in t) t[x] += m[x]; } return t; }
  const pickOf = (id) => { const d = DISH[id]; return d.pick ? prodOf(d.pick) : null; };
  const svgOf = (id, side, cls) => { const p = pickOf(id); return A.svg(id, side, cls, p ? { red: !!p.red } : null); };

  const DELIV = -1; // продукты приезжают в воскресенье перед неделей
  /* ---------- когда что готовить ---------- */
  // Партия: обед или ужин — не больше 2 приёмов, завтраки — по сроку хранения
  const capOf = (d) => (d.t === 'm' ? Math.min(2, d.keeps + 1) : Math.max(1, d.keeps));
  // Вечер, когда человек не готовит (воскресенье перед неделей — по воскресенью); в чит-мил тоже не готовим
  const busyDay = (day) => !!S.busy[(day + 7) % 7];
  const offEve = (w, day) => busyDay(day) || cheatOf(w, day);
  // Партии обедов и ужинов, заданные явно: w.g — строки вида '0l1l' (обед пн + обед вт), '2l2d', '4d'
  // Можно ли так сложить приёмы: один приём, обед+ужин в один день, два обеда или два ужина подряд
  function shapeOf(sl) {
    if (sl.length === 1) return 'one';
    const [a, b] = sl;
    if (a.di === b.di && a.k === 'l' && b.k === 'd') return 'ld';
    if (a.k === b.k && b.di === a.di + 1) return a.k === 'l' ? 'll' : 'dd';
    return null;
  }
  function groupsMap(w) {
    const m = new Map();
    if (!Array.isArray(w.g)) return m;
    for (const g of w.g) { const sl = grpSlots(g); if (sl.some((o) => m.has(slotKey(o.di, o.k)))) continue; sl.forEach((o) => m.set(slotKey(o.di, o.k), sl)); }
    return m;
  }
  // Когда готовить партию: обед — накануне вечером, ужин — к ужину (потом может сдвинуться на вечер раньше)
  const cookFor = (d, o) => (d.keeps === 0 && o.k !== 'd' ? { cook: o.di, when: 'утром' } : o.k === 'd' ? { cook: o.di, when: 'к ужину' } : { cook: o.di - 1, when: 'вечером' });
  const fitsShape = (d, sl) => { if (d.quick) return false; if (sl.length === 1) return true; if (d.keeps === 0 || sl.length > capOf(d)) return false; const c = cookFor(d, sl[0]); return sl[sl.length - 1].di - c.cook <= d.keeps; };
  function cookPlan(w) {
    const ev = [], open = {}, G = groupsMap(w), done = new Set();
    w.days.forEach((day, di) => {
      if (cheatOf(w, di)) return;
      for (const [k] of SLOTS) for (const x of eaters(day, k)) {
        const { id, side, who } = x, d = DISH[id];
        if (d.quick) continue;
        const occ = { di, k, side, who };
        const key = slotKey(di, k);
        if (done.has(key)) continue;
        if (G.has(key) && TYPE[k] === 'm') {
          const sl = G.get(key).filter((o) => !cheatOf(w, o.di));
          if (sl.every((o) => w.days[o.di][o.k][0] === id) && fitsShape(d, sl)) {
            sl.forEach((o) => done.add(slotKey(o.di, o.k)));
            ev.push({ id, ...cookFor(d, sl[0]), occ: sl.map((o) => ({ di: o.di, k: o.k, side: w.days[o.di][o.k][1], who })), fixed: true });
            continue;
          }
        }
        const cur = open[id];
        if (d.keeps > 0 && cur && !cur.fixed && di - cur.cook <= d.keeps && cur.occ.length < capOf(d)) { cur.occ.push(occ); continue; }
        const e = { id, cook: k === 'd' ? di : di - 1, when: k === 'd' ? 'к ужину' : 'вечером', occ: [occ] };
        if (d.keeps === 0 && k !== 'd') { e.cook = di; e.when = 'утром'; }
        ev.push(e);
        if (d.keeps > 0) open[id] = e; else delete open[id];
      }
    });
    // Меньше вечеров у плиты: партию, которая хранится, готовим накануне вместе с другой партией
    // (или раньше, если в свой вечер не готовишь), пока она укладывается в срок хранения
    const busyAt = (day, self) => ev.some((x) => x !== self && x.when !== 'утром' && x.cook === day);
    for (const e of ev.slice().sort((a, b) => a.cook - b.cook)) {
      const d = DISH[e.id];
      if (e.when === 'утром' || !(d.keeps > 0)) continue;
      const last = Math.max(...e.occ.map((o) => o.di)), first = Math.min(...e.occ.map((o) => o.di));
      const ok = (day) => day >= DELIV && last - day <= d.keeps && !offEve(w, day) && (day < first || (day === first && e.when === 'к ужину'));
      const blocked = offEve(w, e.cook) && !d.lazy;
      if (!blocked && busyAt(e.cook, e)) continue;
      let to = null;
      for (let day = e.cook - 1; day >= DELIV && last - day <= d.keeps; day--) {
        if (!ok(day)) continue;
        if (busyAt(day, e)) { to = day; break; }
        if (blocked && to == null) to = day;
      }
      if (to != null) { e.cook = to; e.when = 'вечером'; }
    }
    for (const e of ev) e.off = e.when !== 'утром' && cheatOf(w, e.cook);
    const rank = { 'утром': 0, 'к ужину': 1, 'вечером': 2 };
    return ev.sort((a, b) => a.cook - b.cook || rank[a.when] - rank[b.when]);
  }
  // Партии обедов и ужинов недели в виде строк (по текущему плану готовки)
  const mainGroups = (w) => cookPlan(w).filter((e) => DISH[e.id].t === 'm').map((e) => e.occ.map((o) => slotKey(o.di, o.k)).join(''));
  const SHAPES = [['one', '2 порции'], ['ld', 'обед + ужин'], ['ll', 'обед + обед завтра'], ['dd', 'ужин + ужин завтра']];
  // Какие приёмы займёт партия, если сложить её по-другому (от первого приёма партии)
  function shapeSlots(a, shape) {
    if (shape === 'one') return [a];
    if (shape === 'ld') return [{ di: a.di, k: 'l' }, { di: a.di, k: 'd' }];
    const k = shape === 'll' ? 'l' : 'd';
    return [{ di: a.di, k }, { di: a.di + 1, k }];
  }
  function shapeOk(w, a, id, shape) {
    const tg = shapeSlots(a, shape);
    return tg.every((o) => o.di >= 0 && o.di < 7 && !cheatOf(w, o.di)) && fitsShape(DISH[id], tg);
  }
  // Другое блюдо для освободившихся приёмов: партийное, по калориям ближе к прежнему, лучше то, чего нет в неделе
  function pickNew(w, ref, excl) {
    const inWeek = new Set(w.days.flatMap((d) => [d.l[0], d.d[0]]));
    const kc0 = macros(ref, DISH[ref].sides ? DISH[ref].sides[0] : undefined, 'l').k;
    const pool = D.DISHES.filter((d) => d.tag === 'batch' && !S.ban[d.id] && !excl.includes(d.id));
    pool.sort((x, y) => (inWeek.has(x.id) ? 1 : 0) - (inWeek.has(y.id) ? 1 : 0) || Math.abs(macros(x.id, x.sides ? x.sides[0] : undefined, 'l').k - kc0) - Math.abs(macros(y.id, y.sides ? y.sides[0] : undefined, 'l').k - kc0));
    return (pool[0] || DISH[ref]).id;
  }
  // Сложить партию по-другому. Соседние приёмы, которые освободились или были заняты, собираются в новые партии.
  function reshape(w, a, shape) {
    if (!Array.isArray(w.g)) w.g = mainGroups(w);
    const G = groupsMap(w), cur = G.get(slotKey(a.di, a.k)) || [a];
    const id = w.days[a.di][a.k][0];
    if (!shapeOk(w, a, id, shape)) return false;
    const tg = shapeSlots(a, shape), tk = new Set(tg.map((o) => slotKey(o.di, o.k)));
    const aff = [cur];
    for (const o of tg) { const g = G.get(slotKey(o.di, o.k)); if (g && !aff.includes(g)) aff.push(g); else if (!g && !aff.some((x) => x.some((y) => y.di === o.di && y.k === o.k))) aff.push([o]); }
    const affKeys = new Set(aff.flat().map((o) => slotKey(o.di, o.k)));
    const side = (o) => w.days[o.di][o.k][1];
    const moved = aff.slice(1).map((g) => [w.days[g[0].di][g[0].k][0], side(g[0])]).filter(([x]) => x !== id);
    const orph = aff.flat().filter((o) => !tk.has(slotKey(o.di, o.k))).filter((o, i, arr) => arr.findIndex((x) => x.di === o.di && x.k === o.k) === i)
      .sort((x, y) => x.di - y.di || (x.k === 'l' ? 0 : 1) - (y.k === 'l' ? 0 : 1));
    const put = (o, did, sd) => { const dd = DISH[did]; w.days[o.di][o.k] = dd.sides ? [did, sd && dd.sides.includes(sd) ? sd : (dd.sides.includes(side(o)) ? side(o) : dd.sides[0])] : [did]; };
    const keepSide = side(a);
    tg.forEach((o) => put(o, id, keepSide));
    const out = [tg.map((o) => slotKey(o.di, o.k)).join('')], used = new Set(), excl = [id];
    for (const o of orph) {
      if (used.has(o)) continue; used.add(o);
      const p = orph.find((x) => !used.has(x) && ((x.k === o.k && x.di === o.di + 1) || (x.di === o.di && o.k === 'l' && x.k === 'd')));
      const grp = p ? [o, p] : [o]; if (p) used.add(p);
      let [did, sd] = moved.shift() || [pickNew(w, id, excl.concat(moved.map((m) => m[0])))];
      excl.push(did);
      if (!fitsShape(DISH[did], grp)) { grp.forEach((x, i) => { const dj = i ? pickNew(w, did, excl) : did; excl.push(dj); put(x, dj, sd); out.push(slotKey(x.di, x.k)); }); continue; }
      grp.forEach((x) => put(x, did, sd));
      out.push(grp.map((x) => slotKey(x.di, x.k)).join(''));
    }
    w.g = w.g.filter((g) => !grpSlots(g).some((o) => affKeys.has(slotKey(o.di, o.k)))).concat(out);
    return true;
  }
  // Переложить обеды и ужины после смены чит-мила: блоки по 1–2 дня вокруг него, все выбранные блюда остаются в неделе
  function relayout(w) {
    const cheat = Array.from({ length: 7 }, (_, i) => (cheatOf(w, i) ? 1 : 0));
    const old = (Array.isArray(w.g) ? w.g : mainGroups(w)).slice();
    let plans = blockPlans(cheat);
    w.cheatCook = false;
    // чит-милы и вечера зала подряд: без одной готовки в такой вечер никак — она подсветится в «Готовке»
    if (!plans.length) { plans = blockPlans(cheat, 1); if (!plans.length) plans = blockPlans(cheat, 2); w.cheatCook = plans.length > 0; }
    const toGroups = (pl) => pl.flatMap((b) => (b.len === 2 ? [b.s + 'l' + (b.s + 1) + 'l', b.s + 'd' + (b.s + 1) + 'd'] : [b.s + 'l' + b.s + 'd']));
    let best = null;
    const seen = new Set();
    for (const pl of plans) {
      const gs = toGroups(pl), key = gs.join(','); if (seen.has(key)) continue; seen.add(key);
      const eves = new Set(pl.map((b) => b.ses)).size, ones = pl.filter((b) => b.len === 1).length, same = gs.filter((g) => old.includes(g)).length;
      const sc = eves * 3 + ones * 2.5 - same * 2;
      if (!best || sc < best.sc) best = { sc, gs };
    }
    if (!best) { w.g = old.filter((g) => !grpSlots(g).some((o) => cheat[o.di])); return false; }
    const dishOf = (g) => { const o = grpSlots(g)[0]; return w.days[o.di][o.k].slice(); };
    // блюдо успеешь приготовить в свободный вечер (или утром, если оно не хранится) и съесть в срок
    const cookable = (d, sl) => {
      if (!fitsShape(d, sl)) return false;
      const c = cookFor(d, sl[0]); if (c.when === 'утром' || d.lazy) return true;
      const last = sl[sl.length - 1].di;
      for (let e = c.cook; e >= DELIV && last - e <= d.keeps; e--) if (!offEve(w, e) || w.cheatCook) return true;
      return false;
    };
    const kept = new Map(best.gs.filter((g) => old.includes(g) && cookable(DISH[dishOf(g)[0]], grpSlots(g))).map((g) => [g, dishOf(g)]));
    const queue = old.filter((g) => !kept.has(g)).sort((a, b) => +a[0] - +b[0] || (a[1] === 'l' ? 0 : 1) - (b[1] === 'l' ? 0 : 1)).map(dishOf);
    const used = [...kept.values()].map((x) => x[0]);
    const put = (o, dv) => { const dd = DISH[dv[0]], cs = w.days[o.di][o.k][1]; w.days[o.di][o.k] = dd.sides ? [dv[0], w.days[o.di][o.k][0] === dv[0] && dd.sides.includes(cs) ? cs : dd.sides.includes(dv[1]) ? dv[1] : dd.sides.includes(cs) ? cs : dd.sides[0]] : [dv[0]]; };
    const out = [];
    for (const g of best.gs.slice().sort((a, b) => +a[0] - +b[0] || (a[1] === 'l' ? 0 : 1) - (b[1] === 'l' ? 0 : 1))) {
      const sl = grpSlots(g);
      let dv = kept.get(g);
      if (!dv) {
        const i = queue.findIndex((x) => cookable(DISH[x[0]], sl) && !used.includes(x[0]));
        dv = i > -1 ? queue.splice(i, 1)[0] : [pickNew(w, (queue[0] || dishOf(g))[0], used)];
      }
      used.push(dv[0]);
      sl.forEach((o) => put(o, dv));
      out.push(g);
    }
    w.g = out;
    return true;
  }
  // Убрать приём из его партии: остальные приёмы партии становятся отдельными
  function splitGroup(w, di, k) {
    if (!Array.isArray(w.g)) w.g = mainGroups(w);
    const key = slotKey(di, k), g = w.g.find((x) => grpSlots(x).some((o) => slotKey(o.di, o.k) === key));
    if (g) w.g = w.g.filter((x) => x !== g).concat(grpSlots(g).map((o) => slotKey(o.di, o.k)));
  }
  function eventOf(di, k, who) { return cookPlan(week()).find((e) => e.occ.some((o) => o.di === di && o.k === k && (!who || o.who === who || o.who === 'both'))); }
  const busyEv = (e) => e.when !== 'утром' && (busyDay(e.cook) || !!e.off) && !DISH[e.id].lazy;
  // Сколько вечеров за неделю стоишь у плиты
  const evenings = (ev) => new Set(ev.filter((e) => e.when !== 'утром').map((e) => e.cook)).size + new Set(ev.filter((e) => e.when === 'утром').map((e) => e.cook)).size;
  const actFor = (d, n) => (d.tag === 'batch' && n > 2 ? Math.round(d.act * (1 + 0.15 * (n - 2))) : d.act);

  /* ---------- партии, свежесть, покупки ---------- */
  // Сколько порций в одной готовке и сколько продуктов на всю партию
  function batchInfo(e) {
    const me = e.occ.filter((o) => o.who !== 'her').length, her = e.occ.filter((o) => o.who !== 'me').length, need = {}, prep = {}, fresh = [], sides = [];
    e.occ.forEach((o) => {
      for (const l of rawLines(e.id, o.side)) {
        const q = portion(l, o.who);
        if (!q) continue;
        need[l.ing] = (need[l.ing] || 0) + q;
        if (l.side) sides.push({ ing: l.ing, q, di: o.di });
        else if (l.fl === 'f') fresh.push({ ing: l.ing, q, di: o.di });
        else prep[l.ing] = (prep[l.ing] || 0) + q;
      }
    });
    return { me, her, n: me + her, need, prep, fresh, sides, last: Math.max(...e.occ.map((o) => o.di)) };
  }
  const porTxt = (b) => `${b.n} ${plural(b.n, 'порция', 'порции', 'порций')}${b.her && b.me ? ` (${b.me} тебе + ${b.her} ей)` : b.her ? ' (ей)' : ''}`;
  const lifeOf = (ing) => { const p = prodOf(ing); return p.frozen ? 0 : (p.life || D.ING[ing].life || 0); };
  // Когда какой продукт нужен: заготовка — в день готовки, свежее — в день еды. eve — нужен вечером (можно купить по дороге домой).
  function uses(w) {
    const u = {};
    const add = (ing, day, q, id, eve) => { if (q > 0) (u[ing] = u[ing] || []).push({ day, q, id, eve }); };
    for (const e of cookPlan(w)) for (const o of e.occ) {
      for (const l of rawLines(e.id, o.side)) l.fl === 'f' ? add(l.ing, o.di, portion(l, o.who), e.id, o.k === 'd' || o.k === 'e') : add(l.ing, e.cook, portion(l, o.who), e.id, e.when !== 'утром');
    }
    w.days.forEach((day, di) => {
      if (cheatOf(w, di)) return;
      for (const [k] of SLOTS) for (const { id, side, who } of eaters(day, k)) {
        if (!DISH[id].quick) continue;
        for (const l of rawLines(id, side)) add(l.ing, di, portion(l, who), id, k === 'd' || k === 'e');
      }
    });
    return u;
  }
  function shopping(w) { const u = uses(w), need = {}; for (const ing in u) need[ing] = u[ing].reduce((t, x) => t + x.q, 0); return need; }
  // Докупки по дороге: покупка покрывает дни, пока продукт не испортится
  function chain(list, life) {
    const out = [];
    for (const x of list.slice().sort((a, b) => a.day - b.day || (a.eve ? 1 : 0) - (b.eve ? 1 : 0))) {
      const last = out[out.length - 1];
      if (last && x.day - last.buyDay <= life) { last.q += x.q; last.ids.add(x.id); continue; }
      const buyDay = x.eve ? x.day : x.day - 1;
      out.push({ day: x.day, buyDay, today: !!x.eve, q: x.q, ids: new Set([x.id]) });
    }
    return out;
  }
  // План покупок по продуктам: сколько в воскресенье (Купер или Лента), сколько докупить позже, что заморозить
  function purchase(w) {
    const U = uses(w), res = {};
    for (const ing in U) {
      const I = D.ING[ing], list = U[ing], life = lifeOf(ing);
      const need = list.reduce((t, x) => t + x.q, 0);
      const lateL = I.cat !== 'pantry' && life ? list.filter((x) => x.day - DELIV > life) : [];
      const r = { ing, need, first: Math.min(...list.map((x) => x.day)), list, freezeL: [], later: [], now: need, auto: false };
      const ex = S.where[ing];
      r.where = ex || 'k';
      if (lateL.length && I.freeze) { r.freezeL = lateL; }
      else if (lateL.length) {
        const late = lateL.reduce((t, x) => t + x.q, 0);
        r.later = chain(lateL, life);
        r.now = need - late;
        if (r.now < 1e-6) { r.now = 0; if (!ex) { r.where = 'l'; r.auto = true; } }
      }
      // в Ленте у дома скоропортящееся берём ближе к делу, а не в воскресенье
      if (r.where === 'l' && I.cat !== 'pantry' && life && life <= 4 && r.now > 0 && !r.freezeL.length) { r.later = chain(list, life); r.now = 0; }
      res[ing] = r;
    }
    return res;
  }
  function buy(ing, qty) {
    const I = D.ING[ing], p = prodOf(ing);
    if (!(qty > 1e-9)) return { txt: '—', cost: 0, packs: 0, q: 0 };
    if (p.kg) { const g = Math.max(qty, I.min || 0); return { txt: '≈ ' + massTxt(g, 'g'), cost: (g / 1000) * p.price, packs: 0, q: g }; }
    const tol = I.u === 'pcs' ? 0 : 5; // до 5 г недостачи прощаем, лишнюю упаковку из-за них не берём
    const packs = Math.max(1, Math.ceil((qty - tol) / p.w - 1e-9));
    return { txt: packs + ' уп.', cost: packs * p.price, packs, q: packs * p.w };
  }
  // Итог по продукту: что и где покупать
  function costOf(r) {
    const nowB = buy(r.ing, r.now), lat = r.later.map((x) => buy(r.ing, x.q));
    const latCost = lat.reduce((t, b) => t + b.cost, 0), latPacks = lat.reduce((t, b) => t + b.packs, 0), latQ = lat.reduce((t, b) => t + b.q, 0);
    return { nowB, lat, k: r.where === 'k' ? nowB.cost : 0, l: (r.where === 'l' ? nowB.cost : 0) + latCost, packs: nowB.packs + latPacks, bought: nowB.q + latQ, kg: !!prodOf(r.ing).kg };
  }
  function shopTotal(w) { const P = purchase(w); let t = 0; for (const ing in P) if (D.ING[ing].cat !== 'pantry') { const c = costOf(P[ing]); t += c.k + c.l; } return t; }

  // Что останется от упаковок и куда это деть
  const MAIN_CAT = { meat: 3, fish: 3, dairy: 2 };
  const lineW = (ing, q) => { const I = D.ING[ing]; return I.u === 'pcs' ? q * 50 : I.whole ? q * (I.pcw || 100) : q; };
  const mainOf = (d) => d.ing.filter(([i]) => D.ING[i].cat !== 'pantry').sort((x, y) => (MAIN_CAT[D.ING[y[0]].cat] || 0) - (MAIN_CAT[D.ING[x[0]].cat] || 0) || lineW(y[0], y[1]) - lineW(x[0], x[1]))[0][0];
  function leftover(r, need) {
    const ing = r.ing, I = D.ING[ing], p = prodOf(ing);
    if (I.cat === 'pantry' || p.kg || !p.w || !(I.life || I.freeze) || p.frozen) return null;
    const left = costOf(r).bought - r.need;
    if (left < Math.max(p.w * 0.2, I.u === 'pcs' ? 2 : 60)) return null;
    const wk = week(), inWeek = new Set(wk.days.flatMap((d) => SLOTS.map(([k]) => d[k][0])));
    // блюдо подходит, только если всё основное для него (мясо, рыба, молочное) и так куплено
    const fits = (d) => d.ing.every(([i]) => i === ing || !MAIN_CAT[D.ING[i].cat] || need[i]);
    const cands = D.DISHES.filter((d) => !S.ban[d.id] && mainOf(d) === ing && fits(d)).sort((a, b) => (inWeek.has(b.id) ? 1 : 0) - (inWeek.has(a.id) ? 1 : 0));
    let tip = '';
    for (const d of cands) {
      const k = d.t === 'm' ? 'd' : d.t, two = !!S.two[k];
      const per = rawLines(d.id).filter((l) => l.ing === ing).reduce((t, l) => t + both(l, two), 0);
      const meals = per ? Math.floor(left / per) : 0;
      if (meals >= 1 && d.t === 'm') { tip = `хватит ещё на ${meals} ${plural(meals, 'приём', 'приёма', 'приёмов')} «${d.n}»${two ? ' на двоих' : ''}: поставь в план или заморозь`; break; }
      if (meals >= 1) { tip = `хватит ещё на ${meals} ${plural(meals, 'раз', 'раза', 'раз')} «${d.n}»`; break; }
    }
    if (!tip) tip = I.cat === 'meat' || I.cat === 'fish' ? 'заморозь до следующей недели' : I.freeze ? 'заморозь, пригодится на следующей неделе' : 'доешь в перекус или добавь в завтрак';
    return { left, txt: qtyTxt(ing, left), tip };
  }

  function massTxt(q, u) {
    if (u === 'ml') return q >= 1000 ? dec(q / 1000) + ' л' : fmt(q >= 50 ? Math.round(q / 10) * 10 : q) + ' мл';
    if (q >= 1000) return dec(q / 1000) + ' кг';
    return fmt(q >= 50 ? Math.round(q / 5) * 5 : Math.max(1, q)) + ' г';
  }
  const PIECE = { sweetYog: ['баночка', 'баночки', 'баночек'], lavash: ['лист', 'листа', 'листов'], bun: ['булочка', 'булочки', 'булочек'], zefir: ['шт.', 'шт.', 'шт.'] };
  function qtyTxt(ing, q) {
    const I = D.ING[ing];
    if (I.hideQty) return 'по вкусу';
    if (I.cup) { const n = Math.max(1, Math.round(q)); return n + ' ' + plural(n, 'чашка', 'чашки', 'чашек'); }
    if (I.whole && I.u !== 'pcs') {
      const p = prodOf(ing), pw = I.jar ? p.w : (p.pcw || I.pcw), n = q / pw;
      if (n >= 0.99 && Math.abs(n - Math.round(n)) < 0.02) { const r = Math.round(n), w = PIECE[ing] || ['шт.', 'шт.', 'шт.']; return `${r} ${plural(r, w[0], w[1], w[2])} (${massTxt(q, I.u)})`; }
    }
    if (I.u === 'pcs') { const r = Math.max(0.25, Math.round(q * 4) / 4); return (r < 1 ? { 0.25: '¼', 0.5: '½', 0.75: '¾' }[r] : Math.round(q)) + ' шт.'; }
    if (ing === 'garlic') return Math.max(1, Math.round(q / 5)) + ' зубч.';
    if (I.spoon && q < I.spoon[0] * 6) { const n = Math.max(0.5, Math.round((q / I.spoon[0]) * 2) / 2); return dec(n) + ' ' + I.spoon[1]; }
    return massTxt(q, I.u);
  }
  const kc = (id, side, k) => fmt(macros(id, side, k).k);
  const ingName = (ing) => { const I = D.ING[ing], p = prodOf(ing); if (!I.choose || !p.sn) return I.n; return I.choose === 'Вариант' || I.choose === 'Начинка' ? p.sn : I.choose + ': ' + p.sn.toLowerCase(); };

  /* ---------- генератор недели ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const shuffle = (a, R) => a.map((x) => [R(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  const wpick = (opts, R) => { let s = opts.reduce((t, o) => t + o[1], 0) * R(); for (const o of opts) { s -= o[1]; if (s <= 0) return o[0]; } return opts[opts.length - 1][0]; };
  // Границы дня для генератора: не выше потолка, не сильно ниже, белка не меньше 110 г
  const limits = () => ({ cap: S.kcal - 20, low: S.kcal <= 2200 ? S.kcal - 350 : 0, pmin: 110 });

  // Неделя собирается из блоков: блюдо на 2 дня — это 2 приёма подряд, приготовленные в один свободный вечер.
  // Вечером, когда человек не готовит: ужин — остаток вчерашней партии или филе Vici, новых партий и обедов на завтра нет.
  // Раскладка обедов и ужинов блоками по 1–2 дня. Блок готовится одним вечером накануне (сессия):
  // на 2 дня — обеды одной партией (4 порции) и ужины другой (4 порции), на 1 день — одно блюдо на обед и ужин.
  // fresh — ужины блока готовятся в первый день блока (рыба, шаурма, бургер: хранятся сутки).
  function blockPlans(cheat, relax) {
    const free = (x) => (relax > 1 || !busyDay(x)) && (x < 0 || relax || !cheat[x]);
    const res = [];
    const rec = (i, acc) => {
      while (i < 7 && cheat[i]) i++;
      if (i >= 7) { res.push(acc.slice()); return; }
      for (const len of [2, 1]) {
        if (len === 2 && (i + 1 >= 7 || cheat[i + 1])) continue;
        let ses = null;
        if (free(i - 1)) ses = i - 1;
        else if (len === 1 && i >= 1 && cheat[i - 1] && free(i - 2)) ses = i - 2; // после чит-мила: готовим за вечер до него
        if (ses == null) continue;
        acc.push({ s: i, len, ses, fresh: false }); rec(i + len, acc); acc.pop();
        if (len === 2 && free(i)) { acc.push({ s: i, len, ses, fresh: true }); rec(i + len, acc); acc.pop(); }
      }
    };
    rec(0, []);
    return res;
  }
  function genWeek(R, cheat) {
    R = R || Math.random;
    cheat = Array.from({ length: 7 }, (_, i) => (cheat && cheat[i] ? 1 : 0));
    const PLANS = blockPlans(cheat);
    const { cap, low, pmin } = limits();
    const ids = (f) => D.DISHES.filter((d) => f(d) && !S.ban[d.id]).map((d) => d.id);
    const BATCH = ids((d) => d.tag === 'batch'), FISH = ids((d) => d.tag === 'fish'), FUN = ids((d) => d.tag === 'fun');
    const FRESH = ids((d) => d.t === 'm' && d.tag !== 'batch' && d.keeps === 1), FILL = BATCH[0] || D.DISHES.find((d) => d.tag === 'batch').id;
    const LAZY = ids((d) => d.lazy), LAZY_ANY = D.DISHES.filter((d) => d.lazy).map((d) => d.id);
    const BF = ids((d) => d.t === 'b'), QB = ids((d) => d.t === 'b' && d.quick), SN = ids((d) => d.t === 's'), EV = ids((d) => d.t === 'e');
    const memo = new Map();
    const M = (id, side, k) => { const key = id + '|' + side + '|' + k; let m = memo.get(key); if (!m) memo.set(key, (m = macros(id, side, k))); return m; };

    // Раскладка блоками: каждая партия — 4 порции на 2 дня, готовки сдвоены в один вечер
    function layoutBlocks() {
      if (!PLANS.length || BATCH.length < 2) return null;
      let best = null;
      for (const pl of PLANS) {
        const eves = new Set(pl.map((b) => b.ses)); pl.forEach((b) => { if (b.fresh) eves.add(b.s); });
        const ones = pl.filter((b) => b.len === 1).length, fr = pl.filter((b) => b.fresh).length;
        const sc = eves.size * 3 + ones * 2.5 + (fr ? 0.5 + (fr - 1) * 3 : 3.2) + R() * 2.5;
        if (fr && !FRESH.length) continue;
        if (!best || sc < best.sc) best = { sc, pl };
      }
      if (!best) return null;
      const L = new Array(14).fill(null);
      const bq = shuffle(BATCH, R), xq = shuffle(FRESH, R);
      let bn = 0, xn = 0;
      const next = (avoid) => { for (let t = 0; t < bq.length; t++) { const id = bq[(bn + t) % bq.length]; if (!avoid.includes(id)) { bq.splice((bn + t) % bq.length, 1); bq.push(id); return id; } } return bq[bn++ % bq.length]; };
      let prev = [];
      for (const b of best.pl) {
        const used = [];
        if (b.len === 1) { const x = next(prev); used.push(x); L[b.s * 2] = x; L[b.s * 2 + 1] = x; }
        else {
          const lu = next(prev); used.push(lu);
          const dn = b.fresh ? xq[xn++ % xq.length] : next(prev.concat(used)); used.push(dn);
          L[b.s * 2] = lu; L[b.s * 2 + 2] = lu; L[b.s * 2 + 1] = dn; L[b.s * 2 + 3] = dn;
        }
        prev = used;
      }
      for (let i = 0; i < 14; i++) if (!L[i]) L[i] = FILL; // дни чит-мила: блюдо не готовится и не покупается
      return L;
    }

    function attempt(useBlocks) {
      const LB = useBlocks ? layoutBlocks() : null;
      const L = LB || new Array(14).fill(null);
      const bq = shuffle(BATCH, R), fq = shuffle(FISH, R), uq = shuffle(FUN, R);
      let bn = 0, fishN = 0, funN = 0, morning = 0, forced = 0;
      for (let i = 0; i < 14; i++) {
        if (L[i]) continue;
        const day = i >> 1, dn = i & 1, free = !offEve({ cheat }, dn ? day : day - 1);
        if (cheat[day]) { L[i] = FILL; continue; }
        const opts = [];
        if (dn && !offEve({ cheat }, day)) { if (fq.length && fishN < 2) opts.push(['fish', fishN ? 1 : 2.5]); if (uq.length && funN < 2) opts.push(['fun', funN ? 1 : 2.5]); }
        if (dn && offEve({ cheat }, day) && LAZY.length) opts.push(['lazy', 1]);
        if (free && bq.length) {
          if (i + 1 < 14 && !L[i + 1]) opts.push(['b1', 4]);
          // завтра вечером занят — партию сразу на 2 дня вперёд
          if (i + 2 < 14 && !L[i + 2]) opts.push(['b2', offEve({ cheat }, day + (dn ? 1 : 0)) ? 30 : 2]);
          opts.push(['b0', 0.15]);
        }
        const c = opts.length ? wpick(opts, R) : 'stuck';
        if (c === 'fish') { L[i] = fq[fishN++ % fq.length]; continue; }
        if (c === 'fun') { L[i] = uq[funN++ % uq.length]; continue; }
        if (c === 'lazy') { L[i] = LAZY[0]; continue; }
        if (c === 'stuck') { L[i] = (LAZY[0] || LAZY_ANY[0]); if (!dn) morning++; if (!LAZY.length) forced++; continue; }
        const id = bq[bn++ % bq.length];
        L[i] = id;
        if (c === 'b1') L[i + 1] = id; else if (c === 'b2') L[i + 2] = id;
      }
      // гарниры по кругу, чтобы не было одного и того же
      const start = {}, cnt = {};
      const sideFor = (id) => {
        const d = DISH[id]; if (!d.sides) return undefined;
        const o = d.sides.filter((x) => x !== 'none');
        if (!o.length || d.tag === 'fun') return d.sides[0];
        if (start[id] == null) start[id] = Math.floor(R() * o.length);
        const n = cnt[id] || 0; cnt[id] = n + 1; return o[(start[id] + n) % o.length];
      };
      // завтраки: два чередуются, третий — три дня подряд (запеканка всегда третьей)
      let bf = shuffle(BF, R).slice(0, 3);
      while (bf.length < 3) bf.push(bf[bf.length - 2] || bf[0]);
      const ci = bf.indexOf('b_cass'); if (ci > -1 && ci !== 2) { bf[ci] = bf[2]; bf[2] = 'b_cass'; }
      const brk = [bf[0], bf[1], bf[0], bf[1], bf[2], bf[2], bf[2]];
      const EW = EV.map((id) => [id, id === 'e_yog' ? 3 : 1]);
      let prev = '';
      const days = Array.from({ length: 7 }, (_, di) => {
        const sp = SN.filter((x) => x !== prev), s = sp.length ? sp[Math.floor(R() * sp.length)] : SN[0];
        prev = s;
        const l = L[di * 2], d = L[di * 2 + 1];
        return { b: [brk[di]], l: DISH[l].sides ? [l, sideFor(l)] : [l], s: [s], d: DISH[d].sides ? [d, sideFor(d)] : [d], e: [wpick(EW, R)] };
      });
      // завтрак, который надо готовить в занятый вечер, меняем на быстрый
      for (const e of cookPlan({ days, cheat })) if (DISH[e.id].t === 'b' && busyEv(e) && QB.length) for (const o of e.occ) days[o.di].b = [QB[Math.floor(R() * QB.length)]];

      // КБЖУ по дням: сначала дешёвые правки (гарнир, завтрак, вечер), перекус — в последнюю очередь
      let fix = 0, bad = 0, lowFb = 0;
      for (let di = 0; di < 7; di++) {
        if (cheat[di]) continue;
        const day = days[di], prevS = di ? days[di - 1].s[0] : '', nextS = di < 6 ? days[di + 1].s[0] : '';
        const sideOpts = (sl) => { const d = DISH[sl[0]]; return d.sides ? d.sides.map((s) => [s, s === sl[1] ? 0 : 1]) : [[undefined, 0]]; };
        const optB = DISH[day.b[0]].quick ? [[day.b[0], 0]].concat(QB.filter((x) => x !== day.b[0]).map((x) => [x, 2])) : [[day.b[0], 0]];
        const optL = sideOpts(day.l), optD = sideOpts(day.d);
        const optE = [[day.e[0], 0]].concat(EV.filter((x) => x !== day.e[0]).map((x) => [x, 3]));
        let sp = SN.filter((x) => x !== prevS && x !== nextS); if (!sp.length) sp = SN.filter((x) => x !== prevS); if (!sp.length) sp = SN;
        const optS = sp.map((x) => [x, x === day.s[0] ? 0 : 4]);
        let best = null;
        for (const [b, cb] of optB) { const mb = M(b, undefined, 'b');
          for (const [ls, cl] of optL) { const ml = M(day.l[0], ls, 'l');
            for (const [ds, cd] of optD) { const md = M(day.d[0], ds, 'd');
              for (const [e, ce] of optE) { const me = M(e, undefined, 'e');
                for (const [s, cs] of optS) {
                  const ms = M(s, undefined, 's');
                  const k = mb.k + ml.k + md.k + me.k + ms.k, p = mb.p + ml.p + md.p + me.p + ms.p, fb = mb.fb + ml.fb + md.fb + me.fb + ms.fb;
                  const viol = Math.max(0, k - cap) * 10 + Math.max(0, low - k) * 3 + Math.max(0, pmin - p) * 20;
                  const cost = cb + cl + cd + ce + cs + (fb < 25 ? (25 - fb) * 0.6 : 0);
                  const sc = viol * 100 + cost + R() * 0.01;
                  if (!best || sc < best.sc) best = { sc, viol, cost: cb + cl + cd + ce + cs, fb, b, ls, ds, e, s };
                } } } } }
        day.b = [best.b]; if (DISH[day.l[0]].sides) day.l = [day.l[0], best.ls]; if (DISH[day.d[0]].sides) day.d = [day.d[0], best.ds]; day.e = [best.e]; day.s = [best.s];
        fix += best.cost; if (best.viol > 0) bad++; if (best.fb < 22) lowFb++;
      }
      const ev = cookPlan({ days, cheat });
      const busyN = ev.filter(busyEv).length;
      const lazyN = days.filter((d) => DISH[d.d[0]].lazy).length + days.filter((d) => DISH[d.l[0]].lazy).length;
      const fishIn = days.some((d) => DISH[d.d[0]].tag === 'fish' || DISH[d.l[0]].tag === 'fish');
      // главное — реже стоять у плиты: меньше вечеров готовки, каждая партия обеда или ужина на 4 порции (2 приёма)
      let single = 0;
      for (const e of ev) { const d = DISH[e.id]; if (d.t !== 'm' || d.lazy) continue; if (e.occ.length < 2) single++; }
      const score = bad * 1000 + busyN * 1000 + forced * 40 + morning * 30 + Math.max(0, lazyN - 1) * 4 + (fishIn ? 0 : 3) + fix * 0.3 + ev.length * 0.5 + lowFb * 2 + evenings(ev) * 4 + single * 5;
      return { days, score, hard: bad + busyN + morning + forced };
    }
    let best = null;
    for (let t = 0; t < 80; t++) {
      const a = attempt(t % 4 !== 3);
      if (!best || a.score < best.score) best = a;
      if (best.hard === 0 && t >= 11) break;
    }
    return best.days;
  }

  // Её завтраки и вечер, когда они раздельные: быстрые блюда не как у него, калории и белок — как если бы ела то же
  function genHer(days, R, cheat, keep) {
    R = R || Math.random;
    const keys = SPLIT_K.filter((k) => S.split[k]);
    if (!keys.length) return days;
    const pool = { b: D.DISHES.filter((d) => d.t === 'b' && d.quick && !S.ban[d.id]).map((d) => d.id), e: D.DISHES.filter((d) => d.t === 'e' && !S.ban[d.id]).map((d) => d.id) };
    const prev = {};
    days.forEach((day, di) => {
      const todo = keys.filter((k) => !(keep && day.her && day.her[k]));
      if (!todo.length || (cheat && cheat[di])) return;
      const same = dayTotHer({ ...day, her: null });
      let best = null;
      const rec = (i, pick) => {
        if (i === todo.length) {
          const t = { ...same };
          for (const k of todo) { const a = macrosHer(day[k][0], undefined, k), b = macrosHer(pick[k], undefined, k); t.k += b.k - a.k; t.p += b.p - a.p; }
          const sc = Math.abs(t.k - same.k) + Math.max(0, same.p - t.p - 5) * 6 + todo.filter((k) => pick[k] === prev[k]).length * 60 + R() * 60;
          if (!best || sc < best.sc) best = { sc, pick: { ...pick } };
          return;
        }
        const k = todo[i];
        for (const id of pool[k].filter((x) => x !== day[k][0])) { pick[k] = id; rec(i + 1, pick); }
      };
      rec(0, {});
      if (!best) return;
      day.her = { ...(day.her || {}) };
      for (const k of todo) { day.her[k] = [best.pick[k]]; prev[k] = best.pick[k]; }
    });
    return days;
  }
  const newDays = (cheat) => genHer(genWeek(null, cheat), null, cheat);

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
  // code, rev, dirty и last хранятся в браузере: правки без связи переживают перезагрузку
  const room = { code: '', rev: -1, busy: false, dirty: false, err: '', last: '' };
  function loadRoom() {
    const raw = ls.get(LS_ROOM) || '';
    if (CODE_RE.test(raw)) { room.code = raw; return; } // старый формат: только код
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && CODE_RE.test(o.code || '')) {
        room.code = o.code; room.rev = Number.isInteger(o.rev) && o.rev >= -1 ? o.rev : -1;
        room.dirty = o.dirty === true; room.last = typeof o.last === 'string' ? o.last : '';
      }
    } catch (e) { /* нет сохранённого плана */ }
  }
  function saveRoom() { ls.set(LS_ROOM, room.code ? JSON.stringify({ code: room.code, rev: room.rev, dirty: room.dirty, last: room.last }) : ''); }
  if (serverOn()) loadRoom();
  const inviteCode = (() => { try { const c = new URLSearchParams(location.search).get('room') || ''; return CODE_RE.test(c) ? c : ''; } catch (e) { return ''; } })();
  const payload = () => ({ state: S, checked });
  const shareLink = () => location.origin + location.pathname + '?room=' + room.code;
  async function api(method, path, body) {
    const r = await fetch(API + path, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
    return { status: r.status, j: j && typeof j === 'object' ? j : {} };
  }
  let pendingRender = false;
  function applyRemote(data) {
    const st = valid(data && data.state);
    if (!st) return false;
    S = st; checked = validChecked(data.checked); pruneChecked();
    ls.set(LS_KEY, JSON.stringify(S)); ls.set(LS_CHECK, JSON.stringify(checked));
    room.last = JSON.stringify(payload()); saveRoom();
    if (modal) pendingRender = true; else render();
    return true;
  }
  async function pull() {
    if (!room.code || room.busy || room.dirty) return;
    room.busy = true;
    try {
      const { status, j } = await api('GET', '/api/rooms/' + room.code);
      if (status === 404) room.err = 'Общий план с этим кодом не найден на сервере. Отключись и создай новый.';
      else if (status !== 200) throw new Error(status);
      else {
        room.err = '';
        // пока шёл запрос, могли поменять план здесь: тогда своё не затираем, оно уйдёт следующим push
        if (!room.dirty && j.rev !== room.rev) { room.rev = j.rev; if (!applyRemote(j.data)) room.dirty = true; saveRoom(); }
      }
    } catch (e) { room.err = 'Нет связи с сервером: план сохраняется на этом телефоне и уйдёт, когда связь появится.'; }
    room.busy = false; setSync('room');
  }
  async function push() {
    if (!room.code) return;
    if (room.busy) { schedulePush(); return; }
    const body = payload(), now = JSON.stringify(body);
    if (now === room.last) { room.dirty = false; saveRoom(); return; }
    room.busy = true;
    try {
      const { status, j } = await api('PUT', '/api/rooms/' + room.code, { rev: room.rev, data: body });
      if (status === 200) { room.rev = j.rev; room.last = now; room.err = ''; if (JSON.stringify(payload()) === now) room.dirty = false; }
      else if (status === 409) { room.rev = j.rev; room.dirty = false; room.busy = false; applyRemote(j.data); toast('План только что поменяли на другом телефоне. Показываю свежую версию, повтори своё изменение.'); }
      else if (status === 404) room.err = 'Общий план с этим кодом не найден на сервере. Отключись и создай новый.';
      else throw new Error(status);
    } catch (e) { room.err = 'Нет связи с сервером: изменения сохранены на этом телефоне и уйдут, когда связь появится.'; }
    room.busy = false; saveRoom(); setSync('room');
  }
  let pushTimer = 0;
  function schedulePush() { room.dirty = true; saveRoom(); clearTimeout(pushTimer); pushTimer = setTimeout(push, 500); }
  async function createRoom() {
    const { status, j } = await api('POST', '/api/rooms');
    if (status !== 201 || !CODE_RE.test(j.code || '')) throw new Error(status);
    room.code = j.code; room.rev = j.rev; room.last = ''; room.err = ''; room.dirty = true; saveRoom();
    await push();
  }
  async function joinRoom(code) {
    const { status, j } = await api('GET', '/api/rooms/' + code);
    if (status === 404) return 'none';
    if (status !== 200) throw new Error(status);
    room.code = code; room.rev = j.rev; room.err = ''; room.dirty = false; saveRoom();
    if (!applyRemote(j.data)) { room.last = ''; room.dirty = true; saveRoom(); await push(); }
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
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (room.dirty) push(); else pull(); } });
    if (room.code) setTimeout(() => (room.dirty ? push() : pull()), 0);
  }

  /* ---------- общий интерфейс ---------- */
  let tab = 'plan', modal = null, filter = 'all', undo = null, renaming = false;
  const TABS = [['plan', 'План'], ['cook', 'Готовка'], ['shop', 'Покупки'], ['dishes', 'Блюда'], ['rules', 'Правила']];
  const dayDat = (i) => (i < 0 ? 'воскресенью' : DAYS_DAT[i]);
  const dayShort = (i) => (i < 0 ? 'Вс' : DAYS[i]);

  function render() {
    $('#tabs').innerHTML = TABS.map(([id, n]) => `<button type="button" data-tab="${id}" class="${tab === id ? 'on' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${n}</button>`).join('');
    const showWeeks = tab === 'plan' || tab === 'cook' || tab === 'shop';
    const wb = $('#weekbar');
    wb.hidden = !showWeeks;
    if (showWeeks) {
      wb.innerHTML = `<div class="weeks">${S.weeks.map((w, i) => `<button type="button" class="chip ${i === S.cur ? 'on' : ''}" data-week="${i}">${esc(w.name)}</button>`).join('')}<button type="button" class="chip add" data-newweek>+ Новая неделя</button></div>` + (renaming
        ? `<div class="wact wren"><input id="wname" type="text" maxlength="40" value="${esc(week().name)}" aria-label="Название недели"><button type="button" class="btn" data-wsave>Сохранить</button><button type="button" class="ghost" data-wcancel>Отмена</button></div>`
        : `<div class="wact"><button type="button" class="ghost" data-shuffle>Перемешать неделю</button><button type="button" class="ghost" data-wrename>Переименовать</button>${S.weeks.length > 1 ? '<button type="button" class="ghost" data-delweek>Удалить неделю</button>' : ''}</div>`);
    }
    const v = $('#view');
    v.innerHTML = inviteBar() + (tab === 'plan' ? viewPlan() : tab === 'cook' ? viewCook() : tab === 'shop' ? viewShop() : tab === 'dishes' ? viewDishes() : viewRules());
    if (modal) renderModal();
  }

  // Дни без чит-мила (если чит-мил всю неделю — все дни)
  const homeDays = (w) => { const d = w.days.filter((_, i) => !cheatOf(w, i)); return d.length ? d : w.days; };
  function herAvg(w) {
    const t = homeDays(w).map(dayTotHer), n = t.length;
    return { k: t.reduce((s, x) => s + x.k, 0) / n, p: t.reduce((s, x) => s + x.p, 0) / n, all: SLOTS.every(([k]) => S.two[k]) };
  }
  function stats() {
    const w = week(), tots = homeDays(w).map(dayTot), n = tots.length;
    const avg = tots.reduce((s, t) => s + t.k, 0) / n, avgP = tots.reduce((s, t) => s + t.p, 0) / n;
    const ev = cookPlan(w), cooks = evenings(ev), two = anyTwo();
    let her = '';
    if (two) { const h = herAvg(w); her = `<p class="herstat">Ей в среднем ≈ ${fmt(h.k)} ккал и ${fmt(h.p)} г белка в день${h.all ? '' : ' в общих приёмах'}.</p>`; }
    return `<div class="stats"><div><b>≈ ${fmt(avg)}</b><span>ккал в день у тебя</span></div><div><b>≈ ${fmt(avgP)} г</b><span>белка в день</span></div><div><b>≈ ${fmt(shopTotal(w))} ₽</b><span>продукты на неделю${two ? ' на двоих' : ''}</span></div><div><b>${cooks}</b><span>${plural(cooks, 'вечер', 'вечера', 'вечеров')} у плиты, ${ev.length} ${plural(ev.length, 'готовка', 'готовки', 'готовок')}</span></div></div>${her}`;
  }

  const herSplit = () => SPLIT_K.some((k) => S.split[k] && S.two[k]);
  function viewPlan() {
    const w = week(), evAll = cookPlan(w), bev = evAll.filter(busyEv);
    const cookTag = (di, k) => { const e = evAll.find((x) => x.occ.some((o) => o.di === di && o.k === k && o.who !== 'her')); if (!e) return ''; const n = batchInfo(e).n; return `<span class="ctag">${e.cook === di && e.when !== 'вечером' ? 'готовишь сегодня ' + (e.when === 'утром' ? 'утром' : 'к ужину') : 'готовишь ' + (e.cook === di - 1 ? 'вчера' : dayShort(e.cook)) + ' вечером'} · ${n} ${plural(n, 'порция', 'порции', 'порций')}</span>`; };
    const days = w.days.map((day, di) => {
      const cheat = cheatOf(w, di), cbox = `<label class="cheat"><input type="checkbox" data-cheat="${di}" ${cheat ? 'checked' : ''}><span>Чит-мил</span></label>`;
      if (cheat) return `<article class="day cheatday"><header><h3>${DAYS_F[di]}</h3>${cbox}</header><p class="cheatnote">День без готовки: едите что хочется, дома ничего не готовим. Блюда этого дня не попадают в готовку и покупки.</p></article>`;
      const t = dayTot(day), pct = Math.min(100, (t.k / S.kcal) * 100);
      const cls = t.k > S.kcal ? 'over' : t.k > S.kcal - 100 ? 'near' : '';
      const warn = bev.filter((e) => e.cook === di || (di === 0 && e.cook < 0));
      const warnTxt = warn.length ? `<p class="warnline">${warn.some((e) => e.cook < 0) ? 'В воскресенье вечером' : 'Этим вечером'} ты не готовишь, а тут готовка: ${warn.map((e) => '«' + esc(DISH[e.id].n) + '»').join(', ')}. Перемешай неделю или замени блюдо.</p>` : '';
      const th = herSplit() ? dayTotHer(day) : null;
      return `<article class="day"><header><h3>${DAYS_F[di]}${S.busy[di] ? ' <span class="busy">вечер занят</span>' : ''}</h3><p class="kc ${cls}"><b>${fmt(t.k)}</b> ккал · ${fmt(t.p)} г белка${th ? `<span class="herkc">ей ${fmt(th.k)} ккал · ${fmt(th.p)} г</span>` : ''}</p>${cbox}<div class="bar ${cls}"><i style="width:${pct.toFixed(1)}%"></i></div>${warnTxt}</header><ul>${SLOTS.map(([k, n]) => {
        const [id, side] = day[k], d = DISH[id];
        const pk = pickOf(id);
        const sideTxt = d.sides && side && side !== 'none' ? (side === 'pasta' && prodOf('pasta').sn ? prodOf('pasta').sn : D.SIDES[side].n).toLowerCase() + ' · ' : '';
        const sub = (pk && pk.sn ? pk.sn.toLowerCase() + ' · ' : '') + sideTxt + kc(id, side, k) + ' ккал' + (TYPE[k] === 'm' ? cookTag(di, k) : '');
        const h = herShown(k) ? herPick(day, k) : null, hd = h && DISH[h[0]];
        const herLi = h ? `<li class="slot her"><button type="button" class="sl" data-open="${di}:${k}:her"><span class="lab">Ей</span>${svgOf(h[0], h[1], 'art sm')}<span class="nm"><b>${esc(hd.n)}</b><small>${fmt(macrosHer(h[0], h[1], k).k)} ккал</small></span></button><button type="button" class="sw" data-swap="${di}:${k}:her" aria-label="Заменить её ${SLOT_GEN[k]}, ${DAYS_F[di]}" title="Заменить на другое">${ICON.swap}</button></li>` : '';
        return `<li class="slot${h ? ' his' : ''}"><button type="button" class="sl" data-open="${di}:${k}"><span class="lab">${n}${h ? '<i>тебе</i>' : ''}</span>${svgOf(id, side, 'art sm')}<span class="nm"><b>${esc(d.n)}</b><small>${sub}</small></span></button><button type="button" class="sw" data-swap="${di}:${k}" aria-label="Заменить: ${esc(n)}, ${DAYS_F[di]}" title="Заменить на другое">${ICON.swap}</button></li>${herLi}`;
      }).join('')}</ul></article>`;
    }).join('');
    const hintBusy = bev.length ? `<p class="warn">В вечера, когда ты не готовишь, стоит готовка: ${bev.map((e) => `${dayShort(e.cook)} — «${esc(DISH[e.id].n)}»`).join(', ')}. Нажми «Перемешать неделю»: соберу её так, чтобы в эти вечера были только остатки вчерашней партии или филе Vici.</p>` : '';
    return `${stats()}${busyRow()}${hintBusy}<p class="hint">Нажми на блюдо — откроется рецепт, продукты и замены. Стрелки справа меняют блюдо на случайное из того же раздела. «Чит-мил» у дня — день без готовки: он не попадает в готовку и покупки.</p><div class="days">${days}</div>`;
  }

  // Выбор, как съесть партию: 2 порции или 4 (обед+ужин, два обеда, два ужина)
  function shapeRow(e) {
    const w = week(), a = e.occ[0], cur = shapeOf(e.occ.map((o) => ({ di: o.di, k: o.k })));
    return `<div class="shape" role="group" aria-label="Как съесть партию «${esc(DISH[e.id].n)}»">${SHAPES.map(([sh, n]) => {
      const ok = sh === cur || shapeOk(w, a, e.id, sh);
      return `<button type="button" class="chip sm ${sh === cur ? 'on' : ''}" data-shape="${a.di}:${a.k}:${sh}" aria-pressed="${sh === cur}" ${ok ? '' : 'disabled'}>${sh === 'one' ? n : '4 порции: ' + n}</button>`;
    }).join('')}</div>`;
  }
  // «картофель 360 г (Ср), гречка 180 г (Чт, Пт)»
  function byDays(list) {
    const g = new Map();
    for (const x of list) { if (D.ING[x.ing].cat === 'pantry') continue; const o = g.get(x.ing) || { q: 0, days: new Set() }; o.q += x.q; o.days.add(x.di); g.set(x.ing, o); }
    return [...g].map(([ing, o]) => `${esc(ingName(ing).toLowerCase())} ${qtyTxt(ing, o.q)} (${[...o.days].sort((a, b) => a - b).map(dayShort).join(', ')})`).join(', ');
  }
  const mainFirst = (need) => (x, y) => (MAIN_CAT[D.ING[y].cat] || 0) - (MAIN_CAT[D.ING[x].cat] || 0) || need[y] - need[x];
  const buyTxt = (ing, q) => { const b = buy(ing, q); return b.packs ? `${b.packs} уп. (${D.ING[ing].u === 'pcs' ? b.q + ' шт.' : massTxt(b.q, D.ING[ing].u)})` : b.txt; };
  // Вечера зала и дел: отмечаются и в «Плане», и в «Готовке»
  const busyRow = () => `<div class="busyrow" role="group" aria-label="Вечера, когда не готовишь"><span>Вечером не готовлю (зал, дела):</span>${DAYS.map((n, i) => `<button type="button" class="chip sm ${S.busy[i] ? 'on' : ''}" data-busyday="${i}" aria-pressed="${!!S.busy[i]}">${n}</button>`).join('')}</div>`;
  function dayLabel(i) { return i < 0 ? 'Воскресенье, перед неделей' : DAYS_F[i]; }
  function viewCook() {
    const w = week(), ev = cookPlan(w), P = purchase(w), need = shopping(w), two = anyTwo();
    const items = ev.map((e, i) => ({ day: e.cook, rank: { 'утром': 1, 'к ужину': 2, 'вечером': 3 }[e.when], e, i }));
    // разморозить то, что заморозили после доставки
    for (const ing in P) {
      const g = new Map();
      for (const u of P[ing].freezeL) { const key = u.day + '|' + u.id, o = g.get(key) || { day: u.day, id: u.id, q: 0 }; o.q += u.q; g.set(key, o); }
      for (const o of g.values()) items.push({ day: o.day - 1, rank: 4, txt: `Вечером достань из морозилки: ${D.ING[ing].n.toLowerCase()}, ${qtyTxt(ing, o.q)}. Переложи в холодильник, завтра «${DISH[o.id].n}».` });
    }
    // магазинная замороженная рыба: к обеду, который готовишь утром, — с вечера
    ev.forEach((e) => {
      const b = batchInfo(e);
      for (const ing in b.need) {
        const I = D.ING[ing], p = prodOf(ing);
        if (!p.frozen || (I.cat !== 'meat' && I.cat !== 'fish')) continue;
        const nm = p.sn ? p.sn.toLowerCase() : I.n.toLowerCase(), q = qtyTxt(ing, b.need[ing]);
        if (e.when === 'утром') items.push({ day: e.cook - 1, rank: 4, txt: `Вечером переложи из морозилки в холодильник: ${nm}, ${q}. К утру оттает, завтра «${DISH[e.id].n}».` });
        else items.push({ day: e.cook, rank: 0, txt: `Утром переложи из морозилки в холодильник: ${nm}, ${q}. ${e.when === 'к ужину' ? 'К ужину' : 'К вечеру'} оттает.` });
      }
    });
    // докупки в Ленте
    const lenta = new Map();
    for (const ing in P) for (const x of P[ing].later) {
      if (D.ING[ing].cat === 'pantry') continue;
      const key = x.buyDay + (x.today ? 't' : 'n'), g = lenta.get(key) || { day: x.buyDay, today: x.today, list: [] };
      g.list.push(`${D.ING[ing].n.toLowerCase()}, ${buyTxt(ing, x.q)} — для ${[...x.ids].map((id) => '«' + DISH[id].n + '»').join(', ')}`);
      lenta.set(key, g);
    }
    for (const g of lenta.values()) items.push({ day: g.day, rank: g.today ? 0.5 : 4.5, txt: `Докупи в Ленте ${g.today ? 'сегодня, по дороге домой' : 'к завтрашнему дню'}: ${g.list.join('; ')}.` });
    items.sort((x, y) => x.day - y.day || x.rank - y.rank);
    const groups = [];
    items.forEach((it) => { let g = groups[groups.length - 1]; if (!g || g.day !== it.day) groups.push(g = { day: it.day, list: [] }); g.list.push(it); });

    const rs = Object.values(P);
    const freeze = rs.filter((r) => r.freezeL.length), later = rs.filter((r) => r.later.length && D.ING[r.ing].cat !== 'pantry');
    const after = `<section class="after"><h3>Сразу после доставки</h3>${freeze.length ? `<p>До дня готовки это в холодильнике не долежит. Разложи по пакетам и заморозь:</p><ul>${freeze.map((r) => `<li><b>${esc(D.ING[r.ing].n)}</b> — ${qtyTxt(r.ing, r.freezeL.reduce((t, u) => t + u.q, 0))} <span class="mut">для ${[...new Set(r.freezeL.map((u) => dayShort(u.day)))].join(', ')}</span></li>`).join('')}</ul><p class="mut small">Подпиши пакеты, на какой день. Накануне здесь же будет напоминание достать.</p>` : '<p>Всё, что ты заказал, спокойно долежит в холодильнике до дня готовки. Морозить ничего не нужно.</p>'}${later.length ? `<p>А это свежим не долежит, его докупишь в Ленте у дома ближе к делу (напомню накануне):</p><ul>${later.map((r) => `<li><b>${esc(D.ING[r.ing].n)}</b> — ${r.later.map((x) => `${buyTxt(r.ing, x.q)} к ${dayDat(x.day)}`).join(', ')}${r.now > 0 ? ' <span class="mut">остальное — в воскресном заказе</span>' : ''}</li>`).join('')}</ul>` : ''}</section>`;

    const lefts = rs.map((r) => [r.ing, leftover(r, need)]).filter(([, l]) => l);
    const tail = lefts.length ? `<section class="after"><h3>Что останется от упаковок</h3><ul>${lefts.map(([ing, l]) => `<li><b>${esc(D.ING[ing].n)}</b> — ~${l.txt}: ${esc(l.tip)}</li>`).join('')}</ul></section>` : '<section class="after"><h3>Что останется от упаковок</h3><p>Почти ничего: упаковки уходят целиком.</p></section>';

    const bev = ev.filter(busyEv);
    const warn = bev.length ? `<p class="warn">В вечер, когда ты не готовишь, стоит готовка: ${bev.map((e) => `${dayShort(e.cook)} — «${esc(DISH[e.id].n)}»`).join(', ')}. Нажми «Перемешать неделю»: я соберу её так, чтобы в эти вечера были только остатки вчерашней партии или филе Vici.</p>` : '';
    return `<div class="sect"><h2>Когда что готовить</h2><p class="lead">Считаю, что продукты приезжают в воскресенье. Обеды и ужины готовишь партиями ${two ? 'на 4 порции (2 приёма на двоих)' : 'на 2 приёма'} и на 2 дня вперёд, а две такие партии — в один вечер: так у плиты ты примерно через день. В карточке видно, сколько порций, что взять и до какого дня съесть. Дни чит-мила пропускаю. ${two ? `Порция девушки — ${Math.round(S.her * 100)}% твоей, а штучное (кофе, булочка, лист лаваша, баночка йогурта, зефир) — целиком. ` : ''}Миски, каши, перекусы и десерты собираются перед едой, их здесь нет.</p></div>${busyRow()}${warn}${after}<ol class="cook">${groups.map((g) => `<li><h3>${dayLabel(g.day)}${g.day >= 0 && S.busy[g.day] ? ' <span class="busy">вечер занят</span>' : g.day < 0 && S.busy[6] ? ' <span class="busy">вечер занят</span>' : ''}</h3><div class="evs">${g.list.map((it) => {
      if (!it.e) return `<p class="remind"><b>Не забудь</b>${esc(it.txt)}</p>`;
      const e = it.e, i = it.i, d = DISH[e.id], b = batchInfo(e);
      const occ = e.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(', ');
      const take = Object.keys(b.prep).filter((ing) => D.ING[ing].cat !== 'pantry').sort(mainFirst(b.prep)).map((ing) => esc(ingName(ing).toLowerCase()) + ' ' + qtyTxt(ing, b.prep[ing]));
      const sides = byDays(b.sides), fresh = byDays(b.fresh);
      const por = porTxt(b);
      const until = d.keeps && b.last > e.cook ? ` · разложи в ${b.n} ${plural(b.n, 'контейнер', 'контейнера', 'контейнеров')}, съесть до ${DAYS_GEN[b.last]} включительно` : ' · есть сразу';
      return `<button type="button" class="ev ${busyEv(e) ? 'bad' : ''}" data-cook="${i}">${svgOf(e.id, e.occ[0].side, 'art md')}<span><small>${e.when}</small><b>${esc(d.n)}</b><span>${e.occ.length > 1 ? 'Сразу на ' + e.occ.length + ' приёма: ' : 'На '}${occ}</span><span class="por">${por}${until}</span>${take.length ? `<span class="mut">Возьми: ${take.join(', ')}</span>` : ''}${sides ? `<span class="mut">Гарниры: ${sides}</span>` : ''}${fresh ? `<span class="mut">К столу свежим, не в контейнер: ${fresh}</span>` : ''}<span class="mut">${d.time} мин, из них руками ~${actFor(d, b.n)}</span>${busyEv(e) ? '<span class="warnline">Этот вечер у тебя занят</span>' : ''}</span></button>${d.t === 'm' ? shapeRow(e) : ''}`;
    }).join('')}</div></li>`).join('')}</ol>${tail}`;
  }

  let shopView = 'all';
  function viewShop() {
    const w = week(), P = purchase(w), need = shopping(w);
    const cats = Object.keys(D.CATS);
    const tot = { k: 0, l: 0 }, cnt = { k: 0, l: 0 };
    const inK = (r) => r.where === 'k' && r.now > 0, inL = (r) => r.where === 'l' || r.later.length > 0;
    for (const ing in P) { const r = P[ing], c = costOf(r); if (inK(r)) cnt.k++; if (inL(r)) cnt.l++; if (D.ING[ing].cat !== 'pantry') { tot.k += c.k; tot.l += c.l; } }
    const sec = cats.map((cat) => {
      const ids = Object.keys(P).filter((i) => D.ING[i].cat === cat && (shopView === 'all' || (shopView === 'k' ? inK(P[i]) : inL(P[i])))).sort((a, b) => D.ING[a].n.localeCompare(D.ING[b].n, 'ru'));
      if (!ids.length) return '';
      const pantry = cat === 'pantry';
      return `<section class="cat"><h3>${D.CATS[cat]}</h3>${pantry ? '<p class="mut">Это расходуется медленно. Отметь, что уже есть, остальное докупи.</p>' : ''}<ul>${ids.map((ing) => {
        const r = P[ing], I = D.ING[ing], p = prodOf(ing), c = costOf(r), wh = r.where;
        const key = w.id + ':' + ing, on = !!checked[key];
        const seg = `<div class="seg" role="group" aria-label="Где купить: ${esc(I.n)}">${Object.entries(WHERE).map(([x, n]) => `<button type="button" class="${wh === x ? 'on' : ''}" data-where="${ing}:${x}" aria-pressed="${wh === x}">${n}</button>`).join('')}</div>`;
        const alts = wh === 'k' && I.pr.length > 1 ? `<label class="alt"><span>Товар</span><select data-prod="${ing}">${I.pr.map((x, i) => `<option value="${i}" ${i === (S.prod[ing] || 0) ? 'selected' : ''}>${esc(x.t)}${x.price ? ' — ' + (x.est ? '≈' : '') + dec(x.price) + ' ₽' + (x.kg ? '/кг' : '') : ''}</option>`).join('')}</select></label>` : '';
        const lDay = r.later.length ? r.later[0].day : r.first;
        const by = !pantry && inL(r) ? `<span class="by">нужно к ${dayDat(lDay)}</span>` : '';
        const body = wh === 'k'
          ? `<p class="rp"><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(p.t)}${ICON.out}</a>${p.price ? ` · ${p.est ? '≈ ' : ''}${dec(p.price)} ₽${p.kg ? ' за кг' : ''}` : ''}${p.note ? `<em>${esc(p.note)}</em>` : ''}</p>${alts}<a class="more" href="${searchUrl(I.q)}" target="_blank" rel="noopener">Другие варианты в Перекрёстке</a>`
          : `<p class="rp">Купить в Ленте у дома: ${esc(I.n.toLowerCase())}${I.pr.length > 1 || p.sn ? `, например «${esc(p.sn || p.t)}»` : ''}.<em>Цена — примерно, по Перекрёстку</em></p><a class="more" href="${lentaUrl(I.q)}" target="_blank" rel="noopener">Посмотреть в Ленте</a>`;
        const lat = r.later.map((x) => `${buyTxt(ing, x.q)} к ${dayDat(x.day)}`).join(', ');
        let notes = '';
        if (r.later.length && r.now > 0) notes += `<p class="fresh">В воскресенье возьми ${qtyTxt(ing, r.now)}${wh === 'k' ? ` (${c.nowB.txt} в Купере)` : ''}, остальное свежим не долежит — докупи в Ленте: ${lat}.</p>`;
        else if (r.later.length) notes += `<p class="fresh">${r.auto ? 'Свежим до дня готовки не долежит, поэтому сразу в Ленте у дома' : 'Бери ближе к делу'}: ${lat}.</p>`;
        if (r.freezeL.length) notes += `<p class="fresh">Не долежит до ${dayShort(Math.min(...r.freezeL.map((u) => u.day)))}: ${qtyTxt(ing, r.freezeL.reduce((t, u) => t + u.q, 0))} заморозь сразу после доставки.</p>`;
        const lo = leftover(r, need);
        if (lo) notes += `<p class="fresh lo">Останется ~${lo.txt}: ${esc(lo.tip)}.</p>`;
        const packs = c.kg ? (r.later.length ? '≈ ' + massTxt(r.need, 'g') : c.nowB.txt) : c.packs + ' уп.';
        return `<li class="row ${on ? 'done' : ''} ${inL(r) ? 'lenta' : ''}"><label class="ck"><input type="checkbox" data-check="${key}" ${on ? 'checked' : ''} aria-label="${pantry ? 'Есть дома' : 'Куплено'}: ${esc(I.n)}"><span></span></label><div class="ri"><p class="rn"><b>${esc(I.n)}</b>${I.hideQty ? '' : `<span>нужно ${qtyTxt(ing, r.need)}</span>`}${by}</p>${body}${notes}${seg}</div>${pantry ? '' : `<div class="rc"><b>${packs}</b><span>${wh === 'l' || r.later.length ? '≈ ' : ''}${fmt(c.k + c.l)} ₽</span></div>`}</li>`;
      }).join('')}</ul></section>`;
    }).join('');
    const views = [['all', 'Всё'], ['k', 'Заказ в Купер · ' + cnt.k], ['l', 'В Ленте у дома · ' + cnt.l]];
    return `<div class="shophead"><div><h2>Список покупок</h2><p class="lead">${esc(w.name)} · ${anyTwo() ? 'на двоих, её порция ' + Math.round(S.her * 100) + '% от твоей' : 'только на тебя'}. У каждого продукта выбери, где берёшь: заказ в Купере (Перекрёсток по твоему адресу) или Лента у дома. Что свежим до готовки не долежит, я сам переношу в Ленту ближе к делу.</p></div><div class="total"><b>≈ ${fmt(tot.k + tot.l)} ₽</b><span>Купер ${fmt(tot.k)} ₽ · Лента ≈ ${fmt(tot.l)} ₽</span></div></div><div class="filters">${views.map(([id, n]) => `<button type="button" class="chip ${shopView === id ? 'on' : ''}" data-shopv="${id}">${n}</button>`).join('')}</div><div class="acts"><a class="btn" href="${SHOP}" target="_blank" rel="noopener">Открыть Перекрёсток ${ICON.out}</a><button type="button" class="ghost" data-allwhere="k">Всё в Купер</button><button type="button" class="ghost" data-allwhere="l">Всё в Ленту</button><button type="button" class="ghost" id="copy">Скопировать список</button><button type="button" class="ghost" id="uncheck">Снять отметки</button></div>${sec || '<p class="mut">Здесь пусто: все продукты отмечены для другого магазина.</p>'}<p class="mut small">Цены и наличие Перекрёстка на 11 декабря 2026, могут меняться; в Ленте цены другие, суммы по ней примерные. Упаковки округлены вверх (недостачу до 5 г не считаю); весовое — примерно.</p>`;
  }

  function viewDishes() {
    const list = D.DISHES.filter((d) => filter === 'all' || d.t === filter);
    const f = [['all', 'Все'], ['b', 'Завтраки'], ['m', 'Обеды и ужины'], ['s', 'Перекусы'], ['e', 'Вечер']];
    return `<div class="sect"><h2>Все блюда</h2><p class="lead">${D.DISHES.length} блюд, ничего сложнее котлет. Открой любое и поставь в план на нужный день.</p></div><div class="filters">${f.map(([id, n]) => `<button type="button" class="chip ${filter === id ? 'on' : ''}" data-filter="${id}">${n}</button>`).join('')}</div><div class="lib">${list.map((d) => {
      const side = d.sides ? d.sides[0] : undefined;
      return `<button type="button" class="card" data-dish="${d.id}">${svgOf(d.id, side, 'art lg')}<span class="ct">${TYPE_N[d.t]}${S.ban[d.id] ? ' · <i class="banm">не ставлю при перемешивании</i>' : ''}</span><b>${esc(d.n)}</b><span>${esc(d.short)}</span><span class="mut">${kc(d.id, side)} ккал${side && side !== 'none' ? ' с гарниром' : ''} · ${d.time} мин</span></button>`;
    }).join('')}</div>`;
  }

  function herLine() {
    if (!anyTwo()) return 'Общих приёмов нет: считаю только твои порции.';
    const h = herAvg(week());
    return `У неё выходит ≈ ${fmt(h.k)} ккал и ${fmt(h.p)} г белка в день${h.all ? '' : ' в общих приёмах'} (поддержание без дефицита).` + (h.all && h.k < 1200 ? ' <span class="warnline">Это меньше 1 200 ккал: для поддержания мало, подними её порцию.</span>' : '');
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
    const tots = homeDays(week()).map(dayTot), ks = tots.map((t) => t.k), ps = tots.map((t) => t.p), lim = limits();
    const range = `В «${esc(week().name)}» у тебя ${fmt(Math.min(...ks))}–${fmt(Math.max(...ks))} ккал и ${fmt(Math.min(...ps))}–${fmt(Math.max(...ps))} г белка в день. Новые и перемешанные недели я держу в пределах ${lim.low ? fmt(lim.low) + '–' : 'до '}${fmt(lim.cap)} ккал и от ${lim.pmin} г белка.`;
    const banned = D.DISHES.filter((d) => S.ban[d.id]);
    return `<div class="rules"><section><h2>Как не сорваться</h2><ol class="rl">${rules.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join('')}</ol></section><section><h2>Настройки</h2><div class="set"><label for="kcal">Твой потолок, ккал в день</label><input id="kcal" type="number" inputmode="numeric" min="1200" max="4000" step="50" value="${S.kcal}"><p class="mut" id="range">${range}</p></div><div class="set"><label for="her">Порция девушки: <b id="herv">${Math.round(S.her * 100)}%</b> от твоей</label><input id="her" type="range" min="50" max="100" step="5" value="${Math.round(S.her * 100)}"><p class="mut" id="herline">${herLine()}</p><p class="mut small">Штучное ей целиком: кофе, булочка, лист лаваша, баночка йогурта, зефир. Яиц на завтрак ей на одно меньше.</p></div><fieldset class="set"><legend>Готовим на двоих</legend>${SLOTS.map(([k, n]) => `<label class="tg"><input type="checkbox" data-two="${k}" ${S.two[k] ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset><fieldset class="set"><legend>Ей своё блюдо</legend>${SPLIT_K.map((k) => `<label class="tg"><input type="checkbox" data-split="${k}" ${S.split[k] ? 'checked' : ''} ${S.two[k] ? '' : 'disabled'}><span>${SLOT_N[k]}</span></label>`).join('')}<p class="mut small">В «Плане» у этих приёмов появится строка «Ей»: её блюдо можно менять отдельно, калории и покупки считаются отдельно. Подбираю ей быстрые блюда не как у тебя.</p></fieldset><fieldset class="set"><legend>Вечером не готовлю (зал / дела)</legend>${DAYS.map((n, i) => `<label class="tg"><input type="checkbox" data-busy="${i}" ${S.busy[i] ? 'checked' : ''}><span>${n}</span></label>`).join('')}<p class="mut small">В эти вечера при перемешивании ставлю на ужин остаток вчерашней партии или филе Vici и не планирую готовку на завтра.</p></fieldset><fieldset class="set banset"><legend>Не ставить при перемешивании</legend>${banned.length ? banned.map((d) => `<button type="button" class="chip sm on" data-ban="${d.id}" aria-label="Снова ставить: ${esc(d.n)}">${esc(d.n)} ×</button>`).join('') : '<p class="mut small">Пока ничего. Открой блюдо и нажми «Не ставить при перемешивании».</p>'}</fieldset>${roomBlock()}<p class="mut small" id="sync">${syncText()}</p><p class="mut small">КБЖУ считаются по сырому весу: по этикеткам товаров, где они есть, иначе по таблицам калорийности. Это оценка, не лабораторный анализ.</p><button type="button" class="ghost" data-reset>Вернуть недели к исходным</button></section></div>`;
  }

  /* ---------- окно блюда ---------- */
  function openModal(m) { modal = m; renderModal(); document.body.classList.add('lock'); const x = $('#modal .x'); if (x) x.focus(); }
  function closeModal() { modal = null; const el = $('#modal'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('lock'); if (pendingRender) { pendingRender = false; render(); } }
  // Что показать в окне: порция, продукты на этот приём или на всю партию
  function modalData() {
    const ctx = modal.di != null, dayo = ctx ? week().days[modal.di] : null;
    const her = ctx && modal.who === 'her' && herShown(modal.k);
    const cur = ctx ? (her ? herPick(dayo, modal.k) : dayo[modal.k]) : null;
    const id = ctx ? cur[0] : modal.id, d = DISH[id];
    const side = ctx ? cur[1] : (d.sides ? (modal.side || d.sides[0]) : undefined);
    const k = ctx ? modal.k : (d.t === 'm' ? 'd' : d.t), two = !!S.two[k];
    const who = her ? 'her' : two && !(ctx && herDish(dayo, k)) ? 'both' : 'me';
    const mine = lines(id, side), need = {}, sides = new Set([side]);
    let count = 1, about = '', e = null;
    if (ctx && !d.quick) e = eventOf(modal.di, modal.k, who === 'both' ? null : who);
    if (e) {
      const b = batchInfo(e);
      Object.assign(need, b.need); count = e.occ.length; e.occ.forEach((o) => sides.add(o.side));
      about = (count > 1 ? `Готовь сразу на ${count} приёма: ${e.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(', ')}. ` : '') + 'Это ' + porTxt(b);
    } else {
      count = ctx ? 1 : (modal.count || 1);
      for (const l of mine) need[l.ing] = (need[l.ing] || 0) + portion(l, who) * count;
      if (ctx) about = who === 'both' ? 'Продукты на этот приём: твоя порция и её' : who === 'her' ? 'Продукты на этот приём, только её порция' : 'Продукты на этот приём, только твоя порция';
    }
    const order = mine.map((l) => l.ing).concat(Object.keys(need).filter((i) => !mine.some((l) => l.ing === i)));
    const rows = order.filter((ing) => need[ing] > 0 || mine.some((l) => l.ing === ing)).map((ing) => { const l = mine.find((x) => x.ing === ing); return { ing, me: l ? (her ? amt(l, 'her', true) : amt(l, 'me', two)) : 0, total: need[ing] || 0 }; });
    return { ctx, id, d, side, k, two: who === 'both', her, rows, count, about, sides, m: her ? macrosHer(id, side, k) : macros(id, side, k), mh: who === 'both' ? macrosHer(id, side, k) : null };
  }
  function renderModal() {
    const el = $('#modal');
    const md = modalData(), { ctx, id, d, side, two, rows, count, m, mh, her } = md;
    const dayo = ctx ? week().days[modal.di] : null;
    const chooseIngs = [...new Set(lines(id, side).map((l) => l.ing))].filter((i) => D.ING[i].choose);
    const pickBlock = chooseIngs.map((ci) => { const cp = prodOf(ci); return `<div class="sides"><span>${D.ING[ci].choose}</span>${D.ING[ci].pr.map((x, i) => `<button type="button" class="chip ${i === (S.prod[ci] || 0) ? 'on' : ''}" data-pickprod="${ci}:${i}">${esc(x.sn || x.t)}</button>`).join('')}</div><p class="mut small pnote">${esc(cp.t)}${cp.note ? '. ' + esc(cp.note) : ''}. Выбор действует на все блюда недели и на список покупок.</p>`; }).join('');
    const sideBlock = pickBlock + (d.sides && d.sides.length > 1 ? `<div class="sides"><span>Гарнир</span>${d.sides.map((s) => `<button type="button" class="chip ${s === side ? 'on' : ''}" data-side="${s}">${D.SIDES[s].n}</button>`).join('')}</div>` : '');
    const me = ctx && d.t === 'm' ? eventOf(modal.di, modal.k) : null;
    const cnt = ctx ? `<p class="mut">${md.about}.</p>${me ? shapeRow(me) : ''}` : `<div class="cnt"><span>Продукты на</span><button type="button" class="ghost sq" data-cnt="-1" aria-label="Меньше">−</button><b>${count}</b><button type="button" class="ghost sq" data-cnt="1" aria-label="Больше">+</button><span>${plural(count, 'приём', 'приёма', 'приёмов')}${two ? ' на двоих' : ''}</span></div>`;
    const list = rows.map((r) => { const p = prodOf(r.ing); return `<li><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(ingName(r.ing))}</a><span>${r.me ? qtyTxt(r.ing, r.me) : '—'}</span><span>${r.total ? qtyTxt(r.ing, r.total) : '—'}</span></li>`; }).join('');
    const steps = d.steps.filter((s) => !Array.isArray(s) || s[0].split(' ').some((x) => md.sides.has(x))).map((s) => (Array.isArray(s) ? s[1] : s));
    let tail;
    if (ctx) {
      const alts = D.DISHES.filter((x) => x.t === d.t && x.id !== id);
      const same = her && id !== dayo[modal.k][0] ? `<button type="button" class="ghost sm" data-pick="${dayo[modal.k][0]}">Как у тебя: «${esc(DISH[dayo[modal.k][0]].n)}»</button>` : '';
      const be = batchOf(modal.di, modal.k, modal.who);
      tail = `<h3>Заменить ${her ? 'её ' : ''}${SLOT_GEN[modal.k]} ${DAYS_ACC[modal.di]} на</h3>${be ? `<p class="mut small">Это партия на ${be.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(' и ')}: заменю блюдо сразу во всех, чтобы готовить один раз на ${porTxt(batchInfo(be)).replace(/ \(.*/, '')}.</p>` : ''}${same}<div class="alts">${alts.map((x) => { const s2 = x.sides ? x.sides[0] : undefined; return `<button type="button" class="alt-d" data-pick="${x.id}">${svgOf(x.id, s2, 'art sm')}<span><b>${esc(x.n)}</b><small>${her ? fmt(macrosHer(x.id, s2, modal.k).k) : kc(x.id, s2, modal.k)} ккал</small></span></button>`; }).join('')}</div>`;
    } else {
      const slots = SLOTS.filter(([k]) => TYPE[k] === d.t);
      tail = `<h3>Поставить в план</h3><div class="place"><select id="pday" aria-label="День">${DAYS_F.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select><select id="pslot" aria-label="Приём пищи">${slots.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button type="button" class="btn" data-place>Поставить в «${esc(week().name)}»</button></div>`;
    }
    const ban = `<button type="button" class="ghost sm banbtn" data-ban="${id}" aria-pressed="${!!S.ban[id]}">${S.ban[id] ? 'Снова ставить при перемешивании' : 'Не ставить при перемешивании'}</button>`;
    el.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mt"><button type="button" class="x" data-close aria-label="Закрыть">×</button><div class="mhead">${svgOf(id, side, 'art xl')}<div><p class="kick">${ctx ? SLOT_N[modal.k] + ' · ' + DAYS_F[modal.di] + (her ? ' · ей' : herDish(dayo, modal.k) ? ' · тебе' : '') : TYPE_N[d.t]}</p><h2 id="mt">${esc(d.n)}</h2><p>${esc(d.short)}</p><p class="meta"><span>${d.time} мин, руками ${d.act}</span><span>${d.keeps ? 'хранится ' + d.keeps + ' дн.' : d.quick ? 'собирается перед едой' : 'есть сразу'}</span></p></div></div>${sideBlock}<div class="macro"><div><b>${fmt(m.k)}</b><span>ккал</span></div><div><b>${fmt(m.p)}</b><span>белки, г</span></div><div><b>${fmt(m.f)}</b><span>жиры, г</span></div><div><b>${fmt(m.c)}</b><span>углеводы, г</span></div><p>${her ? 'Её порция' : 'Твоя порция'}${side && side !== 'none' ? ' с гарниром' : ''}${mh ? `. Её порция: ${fmt(mh.k)} ккал, ${fmt(mh.p)} г белка` : ''}</p></div><h3>Что это за блюдо</h3><p>${esc(d.desc)}</p><h3>Продукты</h3>${cnt}<ul class="ing"><li class="ih"><span>Продукт</span><span>${her ? 'Её порция' : 'Твоя порция'}</span><span>${count === 1 ? 'На этот приём' : 'На всю партию'}</span></li>${list}</ul><h3>Как готовить</h3><ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${d.tip ? `<p class="tip">${esc(d.tip)}</p>` : ''}${ban}${tail}</div>`;
    el.hidden = false;
  }

  /* ---------- действия ---------- */
  function toast(msg, fn) {
    undo = fn || null;
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${fn ? '<button type="button" data-undo>Отменить</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; undo = null; }, 7000);
  }
  function snapshot(msg) { const before = clone(S), ck = clone(checked); return () => { S = before; checked = ck; save(); saveChecked(); render(); toast(msg); }; }
  function setSlot(di, k, id, who) {
    const d = DISH[id], v = d.sides ? [id, d.sides[0]] : [id], day = week().days[di];
    if (who === 'her') day.her = { ...(day.her || {}), [k]: v };
    else {
      // включены раздельные приёмы, а у неё было то же блюдо — оставляем ей прежнее
      if (S.split[k] && SPLIT_K.includes(k) && !(day.her && day.her[k])) day.her = { ...(day.her || {}), [k]: day[k].slice() };
      day[k] = v;
    }
    save();
  }
  function setTab(t) { tab = t; renaming = false; try { history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; } render(); window.scrollTo(0, 0); }
  // Замена приёма из партии на 2 приёма: второй приём теперь готовится отдельно
  // Партия, в которую входит приём (если она на 2 приёма и больше)
  function batchOf(di, k, who) {
    const day = week().days[di], h = who === 'her' && herShown(k) && herPick(day, k), id = (h || day[k])[0];
    if (DISH[id].quick) return null;
    const e = eventOf(di, k, who === 'her' ? 'her' : herDish(day, k) ? 'me' : null);
    return e && e.occ.length > 1 ? e : null;
  }
  // Замена блюда. Если приём из партии, меняем блюдо во всех приёмах партии, чтобы готовка осталась на 4 порции на 2 дня.
  // Не хранится новое блюдо так долго — меняем только этот приём. side — гарнир для этого приёма.
  function replaceDish(di, k, id, who, side) {
    const w = week(), e = batchOf(di, k, who), nd = DISH[id];
    const setOne = (o) => {
      const d0 = w.days[o.di], old = (((o.who === 'her' || who === 'her') && herShown(o.k) && herPick(d0, o.k)) || d0[o.k]);
      setSlot(o.di, o.k, id, o.who === 'her' ? 'her' : who === 'her' ? 'her' : undefined);
      const cur = o.who === 'her' || who === 'her' ? d0.her[o.k] : d0[o.k];
      const keep = o.di === di && o.k === k && side ? side : old[1];
      if (nd.sides && keep && nd.sides.includes(keep)) cur[1] = keep;
    };
    if (!e || nd.quick) { setOne({ di, k, who }); return ''; }
    const before = clone(w.days);
    e.occ.forEach(setOne);
    const ne = eventOf(di, k, who === 'her' ? 'her' : herDish(w.days[di], k) ? 'me' : null);
    const when = e.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(' и ');
    if (ne && ne.occ.length >= e.occ.length) return ` — сразу на ${when}, партия на ${porTxt(batchInfo(ne)).replace(/ \(.*/, '')}`;
    w.days = before; splitGroup(w, di, k); setOne({ di, k, who }); save();
    return `. «${nd.n}» не хранится до ${DAYS_GEN[Math.max(...e.occ.map((o) => o.di))]}, поэтому заменил только этот приём, остальное от партии «${DISH[e.id].n}» — на 2 порции`;
  }
  function saveName() { const inp = $('#wname'); const v = inp ? inp.value.trim().slice(0, 40) : ''; renaming = false; if (v) { week().name = v; save(); } render(); }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, [data-close]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.close != null) { closeModal(); return; }
    if (ds.tab) { setTab(ds.tab); return; }
    if (ds.week) { S.cur = +ds.week; renaming = false; save(); render(); return; }
    if (ds.newweek != null) { S.weeks.push({ id: newId(), name: 'Неделя ' + (S.weeks.length + 1), days: newDays(), cheat: [0, 0, 0, 0, 0, 0, 0], g: null }); week().g = mainGroups(week()); S.cur = S.weeks.length - 1; save(); render(); toast('Собрал новую неделю из библиотеки блюд'); return; }
    if (ds.shuffle != null) { const u = snapshot('Вернул как было'); week().days = newDays(week().cheat); week().g = null; week().g = mainGroups(week()); save(); render(); toast('Неделя перемешана', u); return; }
    if (ds.wrename != null) { renaming = true; render(); const i = $('#wname'); if (i) { i.focus(); i.select(); } return; }
    if (ds.wsave != null) { saveName(); return; }
    if (ds.wcancel != null) { renaming = false; render(); return; }
    if (ds.delweek != null) { const u = snapshot('Неделя восстановлена'); const n = week().name; S.weeks.splice(S.cur, 1); S.cur = Math.max(0, S.cur - 1); pruneChecked(); save(); saveChecked(); render(); toast('Удалил «' + n + '»', u); return; }
    if (ds.reset != null) { const u = snapshot('Вернул твои недели'); S.weeks = defaults().weeks; S.cur = 0; checked = {}; save(); saveChecked(); render(); toast('Недели сброшены к исходным', u); return; }
    if (ds.open) { const [di, k, who] = ds.open.split(':'); openModal({ di: +di, k, who }); return; }
    if (ds.swap) {
      const [di, k, who] = ds.swap.split(':'), day = week().days[+di], cur = ((who === 'her' && herShown(k) && herPick(day, k)) || day[k])[0];
      let pool = D.DISHES.filter((x) => x.t === TYPE[k] && x.id !== cur && !S.ban[x.id] && !(who === 'her' && x.id === day[k][0]));
      if (!pool.length) { toast('Заменить не на что: остальные блюда этого раздела не ставлю при перемешивании'); return; }
      // приём из партии — берём то, что тоже хранится и готовится партией
      const e = batchOf(+di, k, who);
      if (e) { const span = Math.max(...e.occ.map((o) => o.di)) - (e.occ[0].k === 'd' ? e.occ[0].di : e.occ[0].di - 1); const fit = pool.filter((x) => !x.quick && x.keeps >= span && capOf(x) >= e.occ.length); if (fit.length) pool = fit; }
      const pickd = pool[Math.floor(Math.random() * pool.length)];
      const u = snapshot('Вернул как было'), note = replaceDish(+di, k, pickd.id, who); render();
      toast(DAYS[+di] + ', ' + (who === 'her' ? 'её ' : '') + SLOT_GEN[k] + ': ' + pickd.n + note, u); return;
    }
    if (ds.shape) {
      const [di, k, sh] = ds.shape.split(':'), w = week(), u = snapshot('Вернул как было');
      if (!reshape(w, { di: +di, k }, sh)) { toast('Так эту партию сложить нельзя: блюдо столько не хранится или день занят'); return; }
      save(); render();
      const e = eventOf(+di, k);
      if (modal && modal.di != null && e) { modal.di = e.occ[0].di; modal.k = e.occ[0].k; renderModal(); }
      toast(sh === 'one' ? `«${DISH[w.days[+di][k][0]].n}» — на один приём, 2 порции` : `«${DISH[w.days[+di][k][0]].n}» — 4 порции: ${e ? e.occ.map((o) => DAYS[o.di] + ' ' + SLOT_GEN[o.k]).join(' и ') : ''}. Соседние приёмы перестроил`, u); return;
    }
    if (ds.dish) { const d = DISH[ds.dish]; openModal({ id: ds.dish, count: d && d.t === 'm' && d.keeps > 0 ? 2 : 1 }); return; }
    if (ds.cook) { const e = cookPlan(week())[+ds.cook]; if (e) openModal({ di: e.occ[0].di, k: e.occ[0].k, who: e.occ[0].who }); return; }
    if (ds.side && modal) { if (modal.di != null) { week().days[modal.di][modal.k][1] = ds.side; save(); render(); } else { modal.side = ds.side; renderModal(); } return; }
    if (ds.pick && modal) { const her = modal.who === 'her'; const u = snapshot('Вернул как было'), note = replaceDish(modal.di, modal.k, ds.pick, modal.who); render(); toast((her ? 'Ей — «' : 'Заменил на «') + DISH[ds.pick].n + '»' + note, u); return; }
    if (ds.cnt && modal) { modal.count = Math.min(10, Math.max(1, (modal.count || 1) + +ds.cnt)); renderModal(); return; }
    if (ds.place != null && modal) { const di = +$('#pday').value, k = $('#pslot').value; const u = snapshot('Вернул как было'), note = replaceDish(di, k, modal.id, null, modal.side && DISH[modal.id].sides ? modal.side : undefined); save(); closeModal(); render(); toast('Поставил в ' + DAYS[di] + ', ' + SLOT_GEN[k] + note, u); return; }
    if (ds.ban) { const id = ds.ban; if (S.ban[id]) delete S.ban[id]; else { const why = banBlock(S.ban, id); if (why) { toast(why); return; } S.ban[id] = 1; } save(); render(); toast(S.ban[id] ? `«${DISH[id].n}» больше не ставлю при перемешивании` : `«${DISH[id].n}» снова в перемешивании`); return; }
    if (ds.busyday != null) { const i = +ds.busyday; S.busy[i] = S.busy[i] ? 0 : 1; save(); render(); return; }
    if (ds.filter) { filter = ds.filter; render(); return; }
    if (ds.pickprod) { const [ing, i] = ds.pickprod.split(':'); if (D.ING[ing] && D.ING[ing].pr[+i]) { S.prod[ing] = +i; save(); render(); } return; }
    if (ds.where) { const [ing, w] = ds.where.split(':'); if (D.ING[ing] && WHERE[w]) { S.where[ing] = w; save(); render(); } return; }
    if (ds.allwhere) { const u = snapshot('Вернул как было'); const need = shopping(week()); for (const ing in need) S.where[ing] = ds.allwhere === 'l' ? 'l' : 'k'; save(); render(); toast(ds.allwhere === 'l' ? 'Всё перенёс в Ленту' : 'Всё перенёс в Купер (что не долежит, всё равно докупишь позже)', u); return; }
    if (ds.shopv) { shopView = ds.shopv; render(); return; }
    if (ds.roomnew != null) { t.disabled = true; createRoom().then(() => { render(); toast('Общий план создан. Отправь ссылку девушке'); }, () => { t.disabled = false; toast('Сервер не ответил, попробуй ещё раз'); }); return; }
    if (ds.roomjoin != null) {
      const inp = $('#roomcode'), code = (ds.roomjoin || (inp ? inp.value : '')).trim().toLowerCase();
      if (!CODE_RE.test(code)) { toast('Код — 12 латинских букв и цифр'); return; }
      t.disabled = true;
      joinRoom(code).then((r) => { if (r === 'none') { t.disabled = false; toast('Такого кода нет. Проверь, без пробелов'); } else { render(); toast('Подключились к общему плану'); } }, () => { t.disabled = false; toast('Сервер не ответил, попробуй ещё раз'); });
      return;
    }
    if (ds.roomleave != null) { room.code = ''; room.rev = -1; room.err = ''; room.dirty = false; room.last = ''; saveRoom(); render(); toast('Отключился. План остался на этом телефоне'); return; }
    if (ds.roomcopy != null) { const done = () => toast('Ссылка скопирована'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(shareLink()).then(done, () => toast('Не получилось скопировать, выдели ссылку ниже')); return; }
    if (ds.undo != null && undo) { const f = undo; undo = null; $('#toast').hidden = true; f(); return; }
    if (t.id === 'uncheck') { const pre = week().id + ':'; for (const key in checked) if (key.startsWith(pre)) delete checked[key]; saveChecked(); render(); return; }
    if (t.id === 'copy') {
      const P = purchase(week());
      const out = [week().name + ' — список покупок'];
      const kIds = Object.keys(P).filter((i) => P[i].where === 'k' && P[i].now > 0), lIds = Object.keys(P).filter((i) => P[i].where === 'l' || P[i].later.length);
      for (const [ids, title, k] of [[kIds, 'ЗАКАЗ В КУПЕР (воскресенье)', 1], [lIds, 'В ЛЕНТЕ У ДОМА', 0]]) {
        if (!ids.length) continue;
        out.push('', '== ' + title + ' ==');
        for (const cat of Object.keys(D.CATS)) {
          const cs = ids.filter((i) => D.ING[i].cat === cat); if (!cs.length) continue;
          out.push('', D.CATS[cat] + ':');
          cs.forEach((i) => {
            const r = P[i], p = prodOf(i);
            if (cat === 'pantry') out.push('- ' + D.ING[i].n);
            else if (k) out.push('- ' + D.ING[i].n + ' — ' + buy(i, r.now).txt + ' (' + p.t + ')');
            else {
              const parts = (r.where === 'l' && r.now > 0 ? ['в воскресенье ' + qtyTxt(i, r.now)] : []).concat(r.later.map((x) => qtyTxt(i, x.q) + ' к ' + dayDat(x.day)));
              out.push('- ' + D.ING[i].n + ' — ' + parts.join(', '));
            }
          });
        }
      }
      const txt = out.join('\n');
      const done = () => toast('Список скопирован');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast('Не получилось скопировать'));
      else toast('Копирование недоступно в этом браузере');
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target, ds = t.dataset;
    if (ds.check) { if (t.checked) checked[ds.check] = 1; else delete checked[ds.check]; saveChecked(); t.closest('.row').classList.toggle('done', t.checked); return; }
    if (ds.prod) { S.prod[ds.prod] = +t.value; save(); render(); return; }
    if (ds.two) { S.two[ds.two] = t.checked ? 1 : 0; save(); render(); return; }
    if (ds.split) {
      const k = ds.split; S.split[k] = t.checked ? 1 : 0;
      if (S.split[k]) for (const w of S.weeks) genHer(w.days, null, w.cheat, true); // кому ещё не подобрано — подберу
      save(); render(); toast(S.split[k] ? `${SLOT_N[k]}: у неё теперь своё блюдо, смотри строку «Ей» в «Плане»` : `${SLOT_N[k]}: снова одно блюдо на двоих`); return;
    }
    if (ds.cheat != null) {
      const w = week(), i = +ds.cheat, u = snapshot('Вернул как было');
      if (!Array.isArray(w.g)) w.g = mainGroups(w);
      w.cheat = (w.cheat || [0, 0, 0, 0, 0, 0, 0]).slice(); w.cheat[i] = t.checked ? 1 : 0;
      // обеды и ужины перекладываются вокруг чит-мила, выбранные блюда остаются
      const ok = relayout(w); save(); render();
      const cc = w.cheatCook; delete w.cheatCook;
      toast(t.checked ? `${DAYS_F[i]} — чит-мил: ничего не готовим, из покупок убрал${ok ? '. Обеды и ужины вокруг переложил, готовка по 4 порции' : ''}${cc ? '. Из-за чит-милов и вечеров зала один раз готовить придётся в занятый вечер: он подсвечен в «Готовке»' : ''}` : `${DAYS_F[i]} снова по плану${ok ? ', обеды и ужины переложил' : ''}`, u); return;
    }
    if (ds.busy != null) { S.busy[+ds.busy] = t.checked ? 1 : 0; save(); render(); return; }
    if (t.id === 'kcal') { let v = Math.round(+t.value); if (!isFinite(v)) v = S.kcal; v = Math.min(4000, Math.max(1200, v)); t.value = v; S.kcal = v; save(); const r = $('#range'); if (r) { render(); } return; }
    if (t.id === 'her') { S.her = Math.min(1, Math.max(0.5, +t.value / 100)); save(); render(); }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id !== 'her') return;
    S.her = Math.min(1, Math.max(0.5, +ev.target.value / 100)); // считаем вживую, сохраняем на change
    const v = $('#herv'); if (v) v.textContent = ev.target.value + '%';
    const l = $('#herline'); if (l) l.innerHTML = herLine();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && modal) closeModal();
    if (ev.key === 'Enter' && ev.target.id === 'wname') { ev.preventDefault(); saveName(); }
    if (ev.key === 'Escape' && renaming) { renaming = false; render(); }
  });

  const fromHash = () => { const h = (location.hash || '').slice(1); if (TABS.some(([id]) => id === h)) tab = h; };
  window.addEventListener('hashchange', () => { fromHash(); render(); });
  fromHash();
  render();

  // офлайн-копия сайта (только на GitHub Pages и локально)
  if ('serviceWorker' in navigator && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* без офлайна тоже работаем */ }); });
  }

  if (window.__MENU_TEST_ON__) {
    window.__MENU_TEST__ = {
      get S() { return S; }, set S(v) { S = v; }, get checked() { return checked; }, set checked(v) { checked = v; },
      room, D, DISH, SLOTS, valid, validChecked, defaults, genWeek, rng, limits, dayTot, dayTotHer, macros, macrosHer, lines, rawLines, amt, both,
      cookPlan, batchInfo, busyEv, capOf, replaceDish, reshape, relayout, shapeOk, mainGroups, groupsMap, eaters, portion, genHer, evenings, blockPlans, setSlot, uses, purchase, costOf, buy, shopping, qtyTxt, modalData, openModal, closeModal, render,
      setModal(m) { modal = m; }, push, pull, save, saveRoom, loadRoom, applyRemote
    };
  }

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
        lastRemote = str; S = parsed; pruneChecked(); ls.set(LS_KEY, str);
        if (modal) pendingRender = true; else render();
      }, () => { clearTimeout(timer); setSync('local'); });
    } catch (e) { setSync('local'); }
  })();
}
