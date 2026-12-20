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
  for (const base of ['fish', 'pasta']) {
    const I = D.ING[base];
    I.pr.forEach((p, i) => { if (!D.ING[base + '_' + i]) D.ING[base + '_' + i] = { ...I, n: I.choose + ': ' + (p.sn || p.t).toLowerCase(), pr: [p], base, vi: i, choose: undefined, vchoose: I.choose }; });
  }
  // Какой продукт с вариантом (рыба или макароны) есть в приёме
  function varIngOf(id, side) {
    const d = DISH[id]; if (!d) return null;
    const ings = d.ing.map((x) => x[0]).concat(d.sides && side && D.SIDES[side] ? D.SIDES[side].ing.map((x) => x[0]) : []);
    return ['fish', 'pasta'].find((b) => ings.includes(b)) || null;
  }
  const LS_KEY = 'menu.state.v1', LS_CHECK = 'menu.checked.v1';
  const HER0 = 0.85, MY_VERSION = 8; // версия состояния: сайт старее версии плана на сервере его не затирает
  const SPLIT_K = ['b', 'e']; // приёмы, где у неё может быть своё блюдо
  // Партия обедов и ужинов: '0l1l' — обед пн + обед вт, '2l2d' — обед и ужин в ср; день 7 — понедельник следующей недели (стык).
  // Суффикс — когда готовить, если не по правилу: '!' — в день еды, '^N' — вечером дня N−1 (^0 — воскресенье перед неделей).
  const GRP_RE = /^([0-7][ld])([0-7][ld])?(!|\^[0-6])?$/;
  const slotKey = (di, k) => di + k;
  const parseKey = (s) => ({ di: +s[0], k: s[1] });
  function parseGrp(g) { const m = typeof g === 'string' && GRP_RE.exec(g); if (!m) return null; return { sl: [m[1], m[2]].filter(Boolean).map(parseKey), c: m[3] === '!' ? 'same' : m[3] ? +m[3].slice(1) - 1 : null }; }
  const grpSlots = (g) => parseGrp(g).sl;
  const grpStr = (sl, c) => sl.map((o) => slotKey(o.di, o.k)).join('') + (c === 'same' ? '!' : c == null ? '' : '^' + (c + 1));
  // Рыба и макароны выбираются у каждой партии: в покупках это отдельные строки («Рыба: минтай», «Макароны: перья»)
  const VAR_ING = ['fish', 'pasta'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el) => (el || document).querySelector(s);
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
  const dec = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
  // Даты недели: start — понедельник (ГГГГ-ММ-ДД). Считаю в UTC, чтобы часовой пояс не сдвигал день
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const isoD = (iso) => new Date(iso + 'T00:00:00Z');
  const toISO = (d) => d.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = isoD(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
  const mondayOf = (iso) => { const d = isoD(iso); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };
  const okISO = (v) => typeof v === 'string' && ISO_RE.test(v) && !isNaN(isoD(v)) && toISO(isoD(v)) === v;
  const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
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
    return { v: MY_VERSION, weeks: D.WEEKS.map((w, i) => ({ id: 'w' + i, name: w.name, start: addDays(D.START, 7 * i), days: clone(w.days), cheat: w.cheat ? w.cheat.slice() : [0, 0, 0, 0, 0, 0, 0], g: w.g ? w.g.slice() : null, stock: w.stock ? { ...w.stock } : {} })), cur: 0, her: HER0, two: { b: 1, l: 1, s: 1, d: 1, e: 1 }, split: { b: 0, e: 0 }, kcal: 2000, prod: {}, where: {}, busy: [0, 0, 0, 0, 0, 0, 0], ban: {} };
  }
  const ALIAS = { e_apple: 'e_zef' }; // убранные блюда → чем заменить в сохранённых неделях
  function slotVal(v, k, fallback) {
    const arr = Array.isArray(v) ? v.slice() : [];
    if (ALIAS[arr[0]]) arr[0] = ALIAS[arr[0]];
    const id = typeof arr[0] === 'string' && DISH[arr[0]] && DISH[arr[0]].t === TYPE[k] ? arr[0] : fallback[0];
    const d = DISH[id];
    if (!d.sides) return [id];
    const side = d.sides.includes(arr[1]) ? arr[1] : d.sides[0], vi = varIngOf(id, side);
    return vi && Number.isInteger(arr[2]) && arr[2] >= 0 && arr[2] < D.ING[vi].pr.length ? [id, side, arr[2]] : [id, side];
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
        g: w && Array.isArray(w.g) ? [...new Set(w.g.filter((g) => parseGrp(g) && shapeOf(grpSlots(g))))].slice(0, 16) : null,
        start: w && okISO(w.start) ? mondayOf(w.start) : addDays(D.START, 7 * i),
        stock: validStock(w && w.stock)
      };
    });
    let mig = false;
    // v4–v8: неделя 2 под остатки недели 1 (20.12.2026) — подставляю один раз; v8 — исходная неделя 2 с его тремя заменами и перекусом «кефир с фруктом»
    if ((st.v | 0) < 8 && out.weeks[1] && D.WEEKS[1]) {
      const n = D.WEEKS[1], x = out.weeks[1];
      x.days = clone(n.days); x.g = n.g.slice(); x.cheat = (n.cheat || [0, 0, 0, 0, 0, 0, 0]).slice(); x.stock = { ...n.stock }; x.start = addDays(D.START, 7);
      mig = true;
    }
    out.cur = mig ? 1 : Math.min(Math.max(0, st.cur | 0), out.weeks.length - 1);
    if (typeof st.her === 'number' && isFinite(st.her)) out.her = Math.min(1, Math.max(0.5, Math.round(st.her * 100) / 100));
    if ((st.v | 0) < 2 && out.her === 0.8) out.her = HER0; // старое значение по умолчанию → новое
    if (st.two && typeof st.two === 'object') for (const [k] of SLOTS) out.two[k] = st.two[k] ? 1 : 0;
    if (st.split && typeof st.split === 'object') for (const k of SPLIT_K) out.split[k] = st.split[k] ? 1 : 0;
    if (typeof st.kcal === 'number' && st.kcal >= 1200 && st.kcal <= 4000) out.kcal = Math.round(st.kcal);
    if (st.prod && typeof st.prod === 'object') for (const k in st.prod) if (Object.hasOwn(D.ING, k) && Number.isInteger(st.prod[k]) && st.prod[k] >= 0 && st.prod[k] < D.ING[k].pr.length) out.prod[k] = st.prod[k];
    // дома мексиканская смесь и Epica: если товар ещё не выбирал, ставлю их
    if (mig) { if (!('vegmix' in out.prod)) out.prod.vegmix = 3; if (!('sweetYog' in out.prod)) out.prod.sweetYog = 1; }
    if (st.where && typeof st.where === 'object') for (const k in st.where) if (Object.hasOwn(D.ING, k) && (st.where[k] === 'l' || st.where[k] === 'k')) out.where[k] = st.where[k];
    if (Array.isArray(st.busy)) out.busy = Array.from({ length: 7 }, (_, i) => (st.busy[i] ? 1 : 0));
    if (st.ban && typeof st.ban === 'object') for (const k in st.ban) if (Object.hasOwn(DISH, k) && st.ban[k] && !banBlock(out.ban, k)) out.ban[k] = 1;
    return out;
  }
  // Что уже есть дома на эту неделю: { продукт: г / мл / шт. }
  function validStock(o) {
    const out = {};
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    for (const k of Object.keys(o).slice(0, 200)) { const v = o[k]; if (Object.hasOwn(D.ING, k) && typeof v === 'number' && isFinite(v) && v > 0) out[k] = Math.min(100000, Math.round(v * 100) / 100); }
    return out;
  }
  // Отметки «куплено»: ключ «неделя:продукт», значение 1
  const CK_RE = /^([a-z0-9]{1,12}):([A-Za-z][A-Za-z0-9_]{0,23})$/;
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
  // v — вариант рыбы или макарон у этого приёма; без него — выбранный по умолчанию
  const varIdx = (base, v) => (Number.isInteger(v) && v >= 0 && v < D.ING[base].pr.length ? v : (S.prod[base] || 0));
  const ingV = (ing, v) => (VAR_ING.includes(ing) ? ing + '_' + varIdx(ing, v) : ing);
  function rawLines(id, side, v) {
    const d = DISH[id];
    const out = d.ing.map(([ing, q, fl]) => ({ ing: ingV(ing, v), q, fl: fl || (D.ING[ing].fresh ? 'f' : ''), side: false }));
    const sd = d.sides && side && D.SIDES[side];
    if (sd) for (const [ing, q] of sd.ing) out.push({ ing: ingV(ing, v), q, fl: sd.fresh || D.ING[ing].fresh ? 'f' : '', side: true });
    return out;
  }
  // То же, но одинаковые продукты слиты в одну строку (масло в блюде и в гарнире)
  function lines(id, side, v) {
    const m = new Map();
    for (const l of rawLines(id, side, v)) {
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
  // Готовый вес на тарелке: [{ n, g }] по D.PLATE. qf(l) — сколько сырого продукта строки (г, мл или шт.) идёт в счёт.
  // Калории не трогает: это подсказка, сколько класть готового.
  function plateOf(id, side, v, qf) {
    const P = D.PLATE || {}, out = [];
    const add = (comps, ls, scale) => {
      for (const [n, y, extra] of comps || []) {
        let g = 0, any = false;
        for (const l of ls) {
          const I = D.ING[l.ing], f = y[I.base || l.ing];
          if (f == null) continue;
          const a = qf(l);
          if (!a) continue;
          any = true; g += a * (I.u === 'pcs' ? (I.gw || 0) : 1) * f;
        }
        if (!any) continue;
        if (extra) g += extra * scale(ls);
        const x = out.find((o) => o.n === n);
        if (x) x.g += g; else out.push({ n, g });
      }
    };
    const raw = rawLines(id, side, v);
    // добавка (вода в супе) — в той же доле, что и порция: по первому продукту компонента
    const scale = (ls) => { const l = ls[0], r = l && l.q ? qf(l) / l.q : 1; return D.ING[l.ing].u === 'pcs' ? 1 : r; };
    add(P[id], raw.filter((l) => !l.side), scale);
    if (side && side !== 'none') add(P.sides && P.sides[side], raw.filter((l) => l.side), scale);
    return out;
  }
  const platePer = (id, side, v, who, two) => plateOf(id, side, v, (l) => amt(l, who, two));
  const gTxt = (g) => '~' + fmt(Math.max(5, Math.round(g / 5) * 5)) + ' г';
  // «котлеты ~125 г (ей ~105) · гречка ~135 г (ей ~115)»
  function plateTxt(me, her) {
    return me.map((x) => { const h = her && her.find((y) => y.n === x.n); return `${x.n} ${gTxt(x.g)}${h ? ` (ей ${gTxt(h.g).replace(' г', '')})` : ''}`; }).join(' · ');
  }
  // Чит-мил: в этот день дома ничего не готовим и не покупаем
  const cheatOf = (w, di) => !!(w && w.cheat && di >= 0 && w.cheat[di]);
  // Её своё блюдо в приёме (если включены раздельные приёмы и блюдо отличается от его)
  // Раздельный приём включён: у неё своя строка, даже если блюдо совпало с его
  const herShown = (k) => SPLIT_K.includes(k) && !!S.split[k] && !!S.two[k];
  const herPick = (day, k) => (day.her && day.her[k]) || day[k];
  const herDish = (day, k) => (S.split[k] && S.two[k] && day.her && day.her[k] && day.her[k][0] !== day[k][0] ? day.her[k] : null);
  // Кто что ест в приёме: [{ id, side, who }], who — 'both' (одно блюдо на двоих), 'me' или 'her'
  function eaters(day, k) {
    const me = { id: day[k][0], side: day[k][1], v: day[k][2] };
    if (!S.two[k]) return [{ ...me, who: 'me' }];
    const h = herDish(day, k);
    return h ? [{ ...me, who: 'me' }, { id: h[0], side: h[1], v: h[2], who: 'her' }] : [{ ...me, who: 'both' }];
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
  function macros(id, side, k, who, v) { const two = twoFor(k), t = Z(); for (const l of lines(id, side, v)) addNut(t, l.ing, amt(l, who || 'me', two)); return t; }
  const macrosHer = (id, side, k, v) => macros(id, side, k, 'her', v);
  function dayTot(day) { const t = Z(); for (const [k] of SLOTS) { const m = macros(day[k][0], day[k][1], k, 'me', day[k][2]); for (const x in t) t[x] += m[x]; } return t; }
  function dayTotHer(day) { const t = Z(); for (const [k] of SLOTS) if (S.two[k]) { const h = herDish(day, k) || day[k], m = macrosHer(h[0], h[1], k, h[2]); for (const x in t) t[x] += m[x]; } return t; }
  const pickOf = (id, v) => { const d = DISH[id]; return d.pick ? prodOf(ingV(d.pick, v)) : null; };
  const svgOf = (id, side, cls, v) => { const p = pickOf(id, v); return A.svg(id, side, cls, p ? { red: !!p.red } : null); };

  const DELIV = -1; // продукты приезжают в воскресенье перед неделей
  /* ---------- когда что готовить ---------- */
  // Партия: обед или ужин — не больше 2 приёмов, завтраки — по сроку хранения
  const capOf = (d) => (d.t === 'm' ? Math.min(2, d.keeps + 1) : Math.max(1, d.keeps));
  const busyDay = (day) => !!S.busy[(day + 7) % 7];
  // Соседние недели в списке: на стыке воскресенье готовит и на понедельник следующей недели
  const nextOf = (w) => { if (!w) return null; if ('next' in w) return w.next; const i = S.weeks.indexOf(w); return i > -1 ? S.weeks[i + 1] || null : null; };
  const prevOf = (w) => { if (!w) return null; if ('prev' in w) return w.prev; const i = S.weeks.indexOf(w); return i > 0 ? S.weeks[i - 1] : null; };
  // Вечер, когда не готовишь: зал/дела или чит-мил. Воскресенье перед неделей — по воскресенью прошлой недели
  const offEve = (w, day) => busyDay(day) || (day < 0 ? cheatOf(prevOf(w), 6) : cheatOf(w, day));
  // Приём недели; день 7 — понедельник следующей недели
  const slotAt = (w, o) => (o.di > 6 ? (nextOf(w) ? nextOf(w).days[o.di - 7][o.k] : null) : w.days[o.di][o.k]);
  const sameSl = (a, b) => a.di === b.di && a.k === b.k;
  const slSort = (a, b) => a.di - b.di || (a.k === 'l' ? 0 : 1) - (b.k === 'l' ? 0 : 1);
  // Можно ли так сложить приёмы: один приём, обед+ужин в один день, два обеда или два ужина подряд
  function shapeOf(sl) {
    if (sl.length === 1) return sl[0].di <= 6 ? 'one' : null;
    const [a, b] = sl;
    if (a.di > 6) return null;
    if (a.di === b.di && a.k === 'l' && b.k === 'd') return 'ld';
    if (a.k === b.k && b.di === a.di + 1) return a.k === 'l' ? 'll' : 'dd';
    return null;
  }
  // Когда готовить партию. c: null — по правилу (накануне вечером, если блюдо столько хранится, иначе в день еды);
  // 'same' — в день еды (к обеду — утром, к ужину — вечером); число — вечером этого дня (−1 — воскресенье перед неделей).
  // Блюдо, которое не хранится (пицца, Vici), — только 2 порции и только в день еды.
  function cookAt(d, sl, c) {
    if (!d || d.t !== 'm' || d.quick || sl.length > capOf(d) || !shapeOf(sl)) return null;
    const a = sl[0], last = sl[sl.length - 1].di;
    const same = last - a.di <= d.keeps ? { cook: a.di, when: a.k === 'l' ? 'утром' : 'к ужину' } : null;
    if (c === 'same') return shapeOf(sl) === 'll' ? null : same;
    if (typeof c === 'number') return c >= DELIV && c < a.di && last - c <= d.keeps ? { cook: c, when: 'вечером' } : null;
    if (d.keeps > 0 && last - (a.di - 1) <= d.keeps) return { cook: a.di - 1, when: 'вечером' };
    return shapeOf(sl) === 'll' ? null : same;
  }
  const sameCook = (x, y) => !!x && !!y && x.cook === y.cook && x.when === y.when;
  // Запись партии: без суффикса, если время готовки совпадает с правилом
  const normC = (d, sl, c) => (c == null || sameCook(cookAt(d, sl, null), cookAt(d, sl, c)) ? null : c);
  // Старые недели без явных партий: склеиваем одинаковые блюда подряд, как раньше
  function legacyGroups(w) {
    const out = [], used = new Set();
    for (let di = 0; di < w.days.length; di++) for (const k of ['l', 'd']) {
      const key = slotKey(di, k);
      if (used.has(key) || cheatOf(w, di)) continue;
      const id = w.days[di][k][0], d = DISH[id], a = { di, k };
      const cand = (k === 'l' ? [{ di, k: 'd' }] : []).concat(di < Math.min(6, w.days.length - 1) ? [{ di: di + 1, k }] : []);
      const p = cand.find((o) => !used.has(slotKey(o.di, o.k)) && !cheatOf(w, o.di) && w.days[o.di][o.k][0] === id && cookAt(d, [a, o], null));
      const sl = p ? [a, p] : [a];
      sl.forEach((o) => used.add(slotKey(o.di, o.k)));
      out.push(grpStr(sl, null));
    }
    return out;
  }
  const groupsOf = (w) => (Array.isArray(w.g) ? w.g : legacyGroups(w));
  // Приёмы понедельника, приготовленные на стыке недель: их готовят и покупают на прошлой неделе
  function carryIn(w) {
    const s = new Set(), p = prevOf(w);
    if (!p || cheatOf(w, 0)) return s;
    for (const e of mainEvents(p, true)) for (const o of e.occ) if (o.di > 6) s.add(slotKey(o.di - 7, o.k));
    return s;
  }
  // Партии обедов и ужинов недели. Явная партия, которая не сходится (другое блюдо, чит-мил, не хранится), распадается на приёмы.
  function mainEvents(w, noCarry) {
    const out = [], seen = new Set(), carry = noCarry ? new Set() : carryIn(w), nx = nextOf(w);
    const skip = (o) => (o.di > 6 ? !nx || cheatOf(nx, o.di - 7) : cheatOf(w, o.di) || carry.has(slotKey(o.di, o.k)));
    const mk = (sl, c) => {
      if (sl.some((o) => seen.has(slotKey(o.di, o.k)))) return false;
      const id = slotAt(w, sl[0])[0], d = DISH[id];
      if (sl.some((o) => slotAt(w, o)[0] !== id)) return false;
      const ck = cookAt(d, sl, c);
      if (!ck) return false;
      sl.forEach((o) => seen.add(slotKey(o.di, o.k)));
      out.push({ id, ...ck, occ: sl.map((o) => { const x = slotAt(w, o); return { di: o.di, k: o.k, side: x[1], v: x[2], who: S.two[o.k] ? 'both' : 'me' }; }), g: grpStr(sl, normC(d, sl, c)) });
      return true;
    };
    const one = (o) => mk([o], null) || mk([o], 'same');
    for (const g of groupsOf(w)) {
      const P = parseGrp(g);
      if (!P) continue;
      const sl = P.sl.filter((o) => !skip(o));
      if (!sl.length || mk(sl, P.c)) continue;
      sl.forEach(one);
    }
    for (let di = 0; di < w.days.length; di++) for (const k of ['l', 'd']) if (!seen.has(slotKey(di, k)) && !skip({ di, k })) one({ di, k });
    return out;
  }
  function cookPlan(w) {
    const ev = mainEvents(w), open = {};
    // завтраки, которые готовятся заранее (яйца, запеканка): партия по сроку хранения
    w.days.forEach((day, di) => {
      if (cheatOf(w, di)) return;
      for (const k of ['b', 's', 'e']) for (const x of eaters(day, k)) {
        const d = DISH[x.id];
        if (d.quick) continue;
        const occ = { di, k, side: x.side, v: x.v, who: x.who }, cur = open[x.id];
        if (cur && di - cur.cook <= d.keeps && cur.occ.length < capOf(d)) { cur.occ.push(occ); continue; }
        ev.push(open[x.id] = { id: x.id, cook: di - 1, when: 'вечером', occ: [occ] });
      }
    });
    for (const e of ev) e.off = e.when !== 'утром' && (e.cook < 0 ? cheatOf(prevOf(w), 6) : cheatOf(w, e.cook));
    const rank = { 'утром': 0, 'к ужину': 1, 'вечером': 2 };
    return ev.sort((a, b) => a.cook - b.cook || rank[a.when] - rank[b.when]);
  }
  // Партии обедов и ужинов недели строками
  const mainGroups = (w) => mainEvents(w).map((e) => e.g);
  const SHAPES = [['one', '2 порции'], ['ld', 'обед + ужин'], ['ll', 'обед + обед завтра'], ['dd', 'ужин + ужин завтра']];
  function shapeSlots(a, shape) {
    if (shape === 'one') return [a];
    if (shape === 'ld') return [{ di: a.di, k: 'l' }, { di: a.di, k: 'd' }];
    const k = shape === 'll' ? 'l' : 'd';
    return [{ di: a.di, k }, { di: a.di + 1, k }];
  }
  // Вечера, в которые уже готовишь (кроме перечисленных приёмов)
  function usedEves(w, except) {
    const s = new Set();
    for (const e of cookPlan(w)) if (e.when !== 'утром' && !e.occ.some((o) => except.some((x) => sameSl(x, o)))) s.add(e.cook);
    return s;
  }
  // Лучшее время готовки для партии: вечер, когда уже готовишь, накануне, за 2 вечера или в день еды.
  // Воскресенье не готовится раньше субботы. undefined — так партию не приготовить.
  function chooseCook(w, sl, d, used) {
    const a = sl[0], opts = [], sun = sl.some((o) => o.di === 6);
    const add = (c, cost) => { if (cookAt(d, sl, c)) opts.push([c, cost]); };
    for (const x of [a.di - 1, a.di - 2]) {
      if (x < DELIV || (sun && x < 5)) continue;
      if (offEve(w, x) && !d.lazy) { if (x === a.di - 1) add(x, 9); continue; }
      add(x, (used && used.has(x) ? 0 : 1) + (x === a.di - 2 ? 0.6 : 0));
    }
    add('same', 2 + (a.di < 5 ? 1.5 : 0) + (a.k === 'd' && offEve(w, a.di) && !d.lazy ? 6 : 0));
    opts.sort((x, y) => x[1] - y[1]);
    return opts.length ? opts[0][0] : undefined;
  }
  function shapeOk(w, a, id, shape) {
    const tg = shapeSlots(a, shape), nx = nextOf(w);
    if (!tg.every((o) => (o.di > 6 ? a.di === 6 && nx && !cheatOf(nx, 0) : o.di >= 0 && !cheatOf(w, o.di)))) return false;
    return chooseCook(w, tg, DISH[id], usedEves(w, tg)) !== undefined;
  }
  // Положить блюдо в приём: гарнир и вариант (рыба, макароны) берутся из нового значения, иначе остаются прежними, если подходят
  function fitSlot(val, old) {
    const id = val[0], d = DISH[id];
    if (!d.sides) return [id];
    const sd = d.sides.includes(val[1]) ? val[1] : old && d.sides.includes(old[1]) ? old[1] : d.sides[0];
    const out = [id, sd], vi = varIngOf(id, sd);
    const v = Number.isInteger(val[2]) ? val[2] : old && Number.isInteger(old[2]) && varIngOf(old[0], old[1]) === vi ? old[2] : undefined;
    if (vi && Number.isInteger(v) && v >= 0 && v < D.ING[vi].pr.length) out.push(v);
    return out;
  }
  function putSlot(w, o, val) {
    const day = o.di > 6 ? (nextOf(w) && nextOf(w).days[o.di - 7]) : w.days[o.di];
    if (day) day[o.k] = fitSlot(val, day[o.k]);
  }
  function setGroups(w, drop, add) {
    if (!Array.isArray(w.g)) w.g = mainGroups(w);
    w.g = w.g.filter((g) => { const P = parseGrp(g); return P && !P.sl.some((o) => drop.some((x) => sameSl(x, o))); }).concat(add);
  }
  // КБЖУ дня, если поставить блюдо в эти приёмы (гарнир — лучший из возможных): штраф за выход за коридор
  const violOf = (t, lim) => Math.max(0, t.k - lim.cap) * 10 + Math.max(0, lim.low - t.k) * 3 + Math.max(0, lim.pmin - t.p) * 20;
  function dayViol(w, sl, id) {
    const lim = limits(), d = DISH[id];
    let tot = 0;
    for (const di of [...new Set(sl.map((o) => o.di))]) {
      const day = di > 6 ? (nextOf(w) && nextOf(w).days[di - 7]) : w.days[di];
      if (!day) continue;
      const ks = sl.filter((o) => o.di === di).map((o) => o.k), base = dayTot(day);
      for (const k of ks) { const m = macros(day[k][0], day[k][1], k, 'me', day[k][2]); base.k -= m.k; base.p -= m.p; }
      const sides = d.sides || [undefined];
      let best = Infinity;
      const rec = (i, t) => {
        if (i === ks.length) { best = Math.min(best, violOf(t, lim)); return; }
        for (const sd of sides) { const m = macros(id, sd, ks[i]); rec(i + 1, { k: t.k + m.k, p: t.p + m.p }); }
      };
      rec(0, { k: base.k, p: base.p });
      tot += best;
    }
    return tot;
  }
  // Гарниры под коридор КБЖУ: для каждого приёма гарнир, при котором день не краснеет
  function fitSides(w, sl) {
    const lim = limits();
    for (const di of [...new Set(sl.map((o) => o.di))]) {
      const day = di > 6 ? (nextOf(w) && nextOf(w).days[di - 7]) : w.days[di];
      if (!day || violOf(dayTot(day), lim) === 0) continue;
      const ks = sl.filter((o) => o.di === di).map((o) => o.k);
      let best = null;
      const rec = (i, pick) => {
        if (i === ks.length) { const t = dayTot({ ...day, ...pick }), sc = violOf(t, lim) * 100 + ks.filter((k) => pick[k][1] !== day[k][1]).length; if (!best || sc < best.sc) best = { sc, pick: { ...pick } }; return; }
        const k = ks[i], d = DISH[day[k][0]];
        for (const sd of d.sides || [undefined]) { pick[k] = fitSlot([day[k][0], sd], day[k]); rec(i + 1, pick); }
      };
      rec(0, {});
      if (best) Object.assign(day, best.pick);
    }
  }
  const inWeekN = (w, id) => w.days.reduce((t, d) => t + (d.l[0] === id ? 1 : 0) + (d.d[0] === id ? 1 : 0), 0);
  // Новое блюдо для партии: подходит по хранению и вечерам, день не краснеет, лучше то, чего нет в неделе
  function pickFor(w, sl, opt) {
    opt = opt || {};
    const used = usedEves(w, sl), R = opt.R || (() => 0.5);
    let best = null;
    for (const d of D.DISHES) {
      if (d.t !== 'm' || d.quick || S.ban[d.id] || (opt.excl && opt.excl.includes(d.id)) || (opt.only && !opt.only(d))) continue;
      const c = chooseCook(w, sl, d, used);
      if (c === undefined) continue;
      const ck = cookAt(d, sl, c), busy = ck.when !== 'утром' && offEve(w, ck.cook) && !d.lazy;
      const sc = dayViol(w, sl, d.id) * 100 + (busy ? 500 : 0) + inWeekN(w, d.id) * 3 + (opt.pref ? opt.pref(d) : 0) + R() * 2;
      if (!best || sc < best.sc) best = { sc, id: d.id, c };
    }
    return best;
  }

  // Раскладка обедов и ужинов блоками по дням:
  // P2 — два дня, обеды одной партией и ужины другой (4 + 4 порции), обе готовятся накануне вечером;
  // D1 — один день, одно блюдо на обед и ужин (4 порции): накануне, за 2 вечера (если накануне не готовишь) или в тот же день.
  // Воскресенье не готовится раньше субботы. gen — ещё P2F: ужины готовятся к ужину первого дня (рыба, шаурма).
  function blockPlans(w, opt) {
    opt = opt || {};
    const carry = opt.carry || carryIn(w), fixed = opt.fixed || new Set();
    const skipD = (i) => cheatOf(w, i) || fixed.has(i);
    const free = (x) => x >= DELIV && !offEve(w, x);
    const res = [];
    const rec = (i, acc) => {
      while (i < 7 && skipD(i)) i++;
      if (i >= 7) { res.push(acc.slice()); return; }
      const cl = carry.has(i + 'l'), cd = carry.has(i + 'd');
      if (cl || cd) {
        if (cl && cd) { rec(i + 1, acc); return; }
        const k = cl ? 'd' : 'l';
        for (const c of free(i - 1) ? [i - 1] : ['same']) { acc.push({ t: 'C', s: i, gs: [{ sl: [{ di: i, k }], c }] }); rec(i + 1, acc); acc.pop(); }
        return;
      }
      const L = (x) => ({ di: x, k: 'l' }), Dn = (x) => ({ di: x, k: 'd' });
      if (i + 1 < 6 && !skipD(i + 1) && free(i - 1)) {
        acc.push({ t: 'P2', s: i, gs: [{ sl: [L(i), L(i + 1)], c: i - 1 }, { sl: [Dn(i), Dn(i + 1)], c: i - 1 }] }); rec(i + 2, acc); acc.pop();
        if (opt.gen && free(i)) { acc.push({ t: 'P2F', s: i, gs: [{ sl: [L(i), L(i + 1)], c: i - 1 }, { sl: [Dn(i), Dn(i + 1)], c: 'same', fresh: true }] }); rec(i + 2, acc); acc.pop(); }
      }
      const cs = free(i - 1) ? [i - 1] : i !== 6 && free(i - 2) ? [i - 2, 'same'] : ['same'];
      for (const c of cs) { acc.push({ t: 'D1', s: i, gs: [{ sl: [L(i), Dn(i)], c }] }); rec(i + 1, acc); acc.pop(); }
    };
    rec(0, []);
    return res;
  }
  // Цена раскладки: вечера у плиты (Вс, Вт, Чт, Сб — привычные), готовка днём в будни дороже, одиночные дни чуть дороже
  const STD_EVE = new Set([-1, 1, 3, 5]);
  function planCost(pl, old) {
    const eves = new Set();
    let c = 0;
    for (const b of pl) {
      if (b.t === 'D1') c += 0.5;
      for (const g of b.gs) {
        const a = g.sl[0];
        if (g.c === 'same') { if (a.k === 'd') eves.add(a.di); else c += 2.8 + (a.di < 5 ? 1.5 : 0); }
        else { eves.add(g.c); if (g.c === a.di - 2) c += 0.4; }
        if (old && old.has(g.sl.map((o) => slotKey(o.di, o.k)).join(''))) c -= 1.5;
      }
    }
    for (const e of eves) c += STD_EVE.has(e) ? 2.6 : 3.0;
    return c;
  }
  const slKeys = (sl) => sl.map((o) => slotKey(o.di, o.k)).join('');
  // Переложить обеды и ужины недели (после чит-мила или вечеров зала): блюда остаются, на днях чит-мила ничего не трогаем
  function relayout(w) {
    if (!Array.isArray(w.g)) w.g = legacyGroups(w);
    const old = w.g.filter((g) => parseGrp(g)), nx = nextOf(w);
    const cross = old.filter((g) => grpSlots(g).some((o) => o.di > 6));
    let keep = [];
    const fixed = new Set();
    if (cross.length && !cheatOf(w, 6) && nx && !cheatOf(nx, 0) && mainEvents(w).some((e) => e.occ.some((o) => o.di > 6))) {
      // стык недель остаётся: воскресенье не трогаем
      fixed.add(6);
      keep = old.filter((g) => grpSlots(g).every((o) => o.di >= 6));
      for (const k of ['l', 'd']) if (!keep.some((g) => grpSlots(g).some((o) => o.di === 6 && o.k === k))) keep.push(grpStr([{ di: 6, k }], null));
    }
    const plans = blockPlans(w, { fixed });
    if (!plans.length) { w.g = keep; return false; }
    const oldKeys = new Set(old.map((g) => slKeys(grpSlots(g))));
    let best = null;
    for (const pl of plans) { const sc = planCost(pl, oldKeys); if (!best || sc < best.sc) best = { sc, pl }; }
    const gs = best.pl.flatMap((b) => b.gs).sort((x, y) => slSort(x.sl[0], y.sl[0]));
    // блюда старых партий на днях без чит-мила — в порядке недели
    const live = old.filter((g) => !cross.includes(g) || !fixed.size).map((g) => grpSlots(g).filter((o) => o.di <= 6 && !cheatOf(w, o.di))).filter((sl) => sl.length && !fixed.has(sl[0].di));
    const carry = carryIn(w);
    for (let di = 0; di < 7; di++) if (!cheatOf(w, di) && !fixed.has(di)) for (const k of ['l', 'd']) if (!carry.has(di + k) && !live.some((sl) => sl.some((o) => o.di === di && o.k === k))) live.push([{ di, k }]);
    const exact = new Map(live.filter((sl) => gs.some((g) => slKeys(g.sl) === slKeys(sl))).map((sl) => [slKeys(sl), w.days[sl[0].di][sl[0].k].slice()]));
    const queue = live.filter((sl) => !exact.has(slKeys(sl))).sort((x, y) => slSort(x[0], y[0])).map((sl) => w.days[sl[0].di][sl[0].k].slice());
    const ok = (id, g) => { const d = DISH[id], ck = cookAt(d, g.sl, g.c); return !!ck && !(ck.when !== 'утром' && offEve(w, ck.cook) && !d.lazy); };
    const used = [], out = [];
    const assign = [];
    for (const g of gs) {
      let dv = exact.get(slKeys(g.sl));
      if (dv && !ok(dv[0], g)) { queue.unshift(dv); dv = null; }
      assign.push([g, dv]);
      if (dv) used.push(dv[0]);
    }
    for (const a of assign) {
      const g = a[0];
      if (!a[1]) {
        // из блюд, что были в неделе: первое подходящее, при котором день не краснеет
        const fitQ = (f) => queue.findIndex((x) => ok(x[0], g) && f(x) && dayViol(w, g.sl, x[0]) === 0);
        let i = fitQ((x) => !used.includes(x[0]));
        if (i < 0) { const p = pickFor(w, g.sl, { excl: used, only: (d) => ok(d.id, g) }); if (p && dayViol(w, g.sl, p.id) === 0) { a[1] = [p.id]; i = -2; } }
        if (i === -1) i = fitQ(() => true);
        if (i === -1) i = queue.findIndex((x) => ok(x[0], g) && !used.includes(x[0]));
        if (i === -1) i = queue.findIndex((x) => ok(x[0], g));
        if (i === -2) { /* новое блюдо уже выбрано */ }
        else if (i > -1) a[1] = queue.splice(i, 1)[0];
        else {
          const cur = w.days[g.sl[0].di][g.sl[0].k];
          if (ok(cur[0], g) && !used.includes(cur[0])) a[1] = cur.slice();
          else { g.sl.forEach((o) => putSlot(w, o, cur)); const p = pickFor(w, g.sl, { excl: used, only: (d) => ok(d.id, g) }); a[1] = p ? [p.id] : cur.slice(); }
        }
        used.push(a[1][0]);
      }
      g.sl.forEach((o) => putSlot(w, o, a[1]));
      out.push(grpStr(g.sl, normC(DISH[a[1][0]], g.sl, g.c)));
    }
    w.g = keep.concat(out);
    tuneWeek(w, gs.flatMap((g) => g.sl));
    return true;
  }
  // Приём из партии прошлой недели (стык): кто его готовит
  function ownerOf(w, di, k) {
    if (di === 0 && carryIn(w).has('0' + k)) return { w: prevOf(w), o: { di: 7, k } };
    return { w, o: { di, k } };
  }
  function mainEventAt(w, o) { return mainEvents(w).find((e) => e.occ.some((x) => sameSl(x, o))) || null; }
  // Сложить партию по-другому. Соседние приёмы, которые освободились или были заняты, собираются в новые партии.
  function reshape(w, a, shape) {
    const id = slotAt(w, a)[0], nx = nextOf(w);
    if (!shapeOk(w, a, id, shape)) return false;
    if (!Array.isArray(w.g)) w.g = mainGroups(w);
    const evs = mainEvents(w), at = (o) => evs.find((e) => e.occ.some((x) => sameSl(x, o)));
    const cur = at(a), tg = shapeSlots(a, shape);
    const curSl = cur ? cur.occ.map((o) => ({ di: o.di, k: o.k })) : [a];
    const aff = [curSl];
    for (const o of tg) {
      if (o.di > 6 || aff.some((g) => g.some((x) => sameSl(x, o)))) continue;
      const e = at(o);
      aff.push(e ? e.occ.map((x) => ({ di: x.di, k: x.k })) : [o]);
    }
    const wasCross = curSl.some((o) => o.di > 6), isCross = tg.some((o) => o.di > 6);
    const src = slotAt(w, a).slice();
    const moved = aff.slice(1).map((g) => slotAt(w, g[0]).slice()).filter((x) => x[0] !== id);
    const orph = [];
    for (const o of aff.flat()) if (o.di <= 6 && !tg.some((x) => sameSl(x, o)) && !orph.some((x) => sameSl(x, o))) orph.push(o);
    orph.sort(slSort);
    tg.forEach((o) => putSlot(w, o, src));
    const dropSl = aff.flat().concat(tg);
    setGroups(w, dropSl, []);
    const add = (sl, did) => { const d = DISH[did], c = chooseCook(w, sl, d, usedEves(w, sl)); w.g.push(grpStr(sl, normC(d, sl, c === undefined ? null : c))); };
    add(tg, id);
    const used = new Set(), excl = [id];
    const fits = (g2, x) => !!x && chooseCook(w, g2, DISH[x[0]], usedEves(w, g2)) !== undefined;
    for (const o of orph) {
      if (used.has(o)) continue;
      used.add(o);
      let p = orph.find((x) => !used.has(x) && ((x.k === o.k && x.di === o.di + 1) || (x.di === o.di && o.k === 'l' && x.k === 'd')));
      // стык недель: второй приём воскресенья тоже на 4 порции, вместе с понедельником следующей недели
      if (!p && isCross && o.di === 6) p = { di: 7, k: o.k };
      let grp = p ? [o, p] : [o], dv = moved[0];
      if (p && dv && !fits(grp, dv) && fits([o], dv)) grp = [o]; // перенесённое блюдо на 4 порции так не хранится — 2 порции, сосед сам по себе
      if (grp.length > 1) used.add(p);
      if (fits(grp, dv)) moved.shift();
      else { const pk = pickFor(w, grp, { excl: excl.concat(moved.map((m) => m[0])) }); dv = pk ? [pk.id] : slotAt(w, o).slice(); }
      excl.push(dv[0]);
      grp.forEach((x) => putSlot(w, x, dv));
      add(grp, dv[0]);
    }
    tuneWeek(w, tg.concat(orph));
    // день всё равно краснеет — блюдо освободившихся приёмов подбираю под КБЖУ
    const lim = limits();
    for (const o of orph.concat(tg.flatMap((x) => [{ di: x.di, k: 'l' }, { di: x.di, k: 'd' }]))) {
      if (o.di > 6 || violOf(dayTot(w.days[o.di]), lim) === 0) continue;
      const e = mainEventAt(w, o);
      if (!e || e.occ.some((x) => tg.some((y) => sameSl(x, y)))) continue;
      const sl = e.occ.map((x) => ({ di: x.di, k: x.k }));
      const pk = pickFor(w, sl, { excl: [id] });
      if (!pk || dayViol(w, sl, pk.id) > 0) continue;
      sl.forEach((x) => putSlot(w, x, [pk.id]));
      setGroups(w, sl, [grpStr(sl, normC(DISH[pk.id], sl, pk.c))]);
      tuneWeek(w, sl);
    }
    if ((isCross || wasCross) && nx) relayout(nx);
    return true;
  }
  // Убрать приём из его партии: остальные приёмы партии становятся отдельными
  function splitGroup(w, di, k) {
    const e = mainEventAt(w, { di, k });
    if (!e) return;
    setGroups(w, e.occ, e.occ.map((o) => grpStr([{ di: o.di, k: o.k }], null)));
  }
  const dayName = (di) => (di > 6 ? DAYS[di - 7] + ' ' + dm(di) : di < 0 ? 'Вс ' + dm(-1) : DAYS[di]);
  const occTxt = (e, sep) => e.occ.map((o) => dayName(o.di) + ' ' + SLOT_GEN[o.k]).join(sep || ', ');
  // Партия, в которую входит приём недели; для понедельника со стыка — партия прошлой недели (owner)
  function eventOf(di, k, who) {
    const w = week(), own = ownerOf(w, di, k);
    const ev = own.w === w ? cookPlan(w) : mainEvents(own.w);
    const e = ev.find((x) => x.occ.some((o) => o.di === own.o.di && o.k === own.o.k && (!who || o.who === who || o.who === 'both')));
    if (e) e.owner = own.w;
    return e;
  }
  const busyEv = (e) => e.when !== 'утром' && (busyDay(e.cook) || !!e.off) && !DISH[e.id].lazy;
  // Сколько раз за неделю стоишь у плиты: вечера и готовки днём
  const evenings = (ev) => new Set(ev.filter((e) => e.when !== 'утром').map((e) => e.cook)).size + new Set(ev.filter((e) => e.when === 'утром').map((e) => e.cook)).size;
  const actFor = (d, n) => (d.tag === 'batch' && n > 2 ? Math.round(d.act * (1 + 0.15 * (n - 2))) : d.act);

  /* ---------- партии, свежесть, покупки ---------- */
  // Сколько порций в одной готовке и сколько продуктов на всю партию
  function batchInfo(e) {
    const me = e.occ.filter((o) => o.who !== 'her').length, her = e.occ.filter((o) => o.who !== 'me').length, need = {}, prep = {}, fresh = [], sides = [];
    e.occ.forEach((o) => {
      for (const l of rawLines(e.id, o.side, o.v)) {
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
    // понедельник следующей недели со стыка покупается в этой неделе, свежее к нему — к воскресенью
    for (const e of cookPlan(w)) for (const o of e.occ) {
      for (const l of rawLines(e.id, o.side, o.v)) l.fl === 'f' ? add(l.ing, Math.min(o.di, 6), portion(l, o.who), e.id, o.di <= 6 && (o.k === 'd' || o.k === 'e')) : add(l.ing, e.cook, portion(l, o.who), e.id, e.when !== 'утром');
    }
    w.days.forEach((day, di) => {
      if (cheatOf(w, di)) return;
      for (const [k] of SLOTS) for (const { id, side, v, who } of eaters(day, k)) {
        if (!DISH[id].quick) continue;
        for (const l of rawLines(id, side, v)) add(l.ing, di, portion(l, who), id, k === 'd' || k === 'e');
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
  // Сколько остатков из «есть дома» может не хватить, чтобы всё равно ничего не докупать (кладёшь чуть меньше)
  const stockTol = (ing, need) => (D.ING[ing].u === 'pcs' ? 0.99 : Math.max(25, need * 0.04));
  function purchase(w) {
    const U = uses(w), res = {}, st = (w && w.stock) || {};
    for (const ing in U) {
      const I = D.ING[ing], full = U[ing], life = lifeOf(ing);
      const need = full.reduce((t, x) => t + x.q, 0);
      // сначала уходит то, что есть дома (с первых дней), докупаю только остальное
      let left = st[ing] || 0, home = 0;
      const homeL = [];
      let list = full.slice().sort((a, b) => a.day - b.day).map((x) => { const take = Math.min(left, x.q); left -= take; home += take; if (take > 0) homeL.push({ ...x, q: take }); return { ...x, q: x.q - take }; }).filter((x) => x.q > 1e-6);
      const rest = list.reduce((t, x) => t + x.q, 0);
      const short = rest > 0 && home > 0 && rest <= stockTol(ing, need) ? rest : 0;
      if (short) { list = []; home = need; }
      const lateL = I.cat !== 'pantry' && life ? list.filter((x) => x.day - DELIV > life) : [];
      const r = { ing, need, first: Math.min(...full.map((x) => x.day)), list: full, freezeL: [], later: [], now: need - home, auto: false, home, homeL, stock: st[ing] || 0, short };
      const ex = S.where[ing];
      r.where = ex || 'k';
      if (lateL.length && I.freeze) { r.freezeL = lateL; }
      else if (lateL.length) {
        const late = lateL.reduce((t, x) => t + x.q, 0);
        r.later = chain(lateL, life);
        r.now = need - home - late;
        if (r.now < 1e-6) { r.now = 0; if (!ex) { r.where = 'l'; r.auto = true; } }
      }
      // в Ленте у дома скоропортящееся берём ближе к делу, а не в воскресенье
      if (r.where === 'l' && I.cat !== 'pantry' && life && life <= 4 && r.now > 0 && !r.freezeL.length) { r.later = chain(list, life); r.now = 0; }
      if (r.now < 1e-6) r.now = 0;
      res[ing] = r;
    }
    return res;
  }
  // Всё нужное уже дома
  const atHome = (r) => r.home > 0 && r.now <= 0 && !r.later.length;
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
    const left = costOf(r).bought - (r.need - (r.home || 0));
    if (left < Math.max(p.w * 0.2, I.u === 'pcs' ? 2 : 60)) return null;
    const wk = week(), inWeek = new Set(wk.days.flatMap((d) => SLOTS.map(([k]) => d[k][0])));
    // блюдо подходит, только если всё основное для него (мясо, рыба, молочное) и так куплено
    const fits = (d) => d.ing.every(([i]) => ingV(i) === ing || !MAIN_CAT[D.ING[i].cat] || need[ingV(i)]);
    const cands = D.DISHES.filter((d) => !S.ban[d.id] && mainOf(d) === (D.ING[ing].base || ing) && fits(d)).sort((a, b) => (inWeek.has(b.id) ? 1 : 0) - (inWeek.has(a.id) ? 1 : 0));
    let tip = '';
    for (const d of cands) {
      const k = d.t === 'm' ? 'd' : d.t, two = !!S.two[k];
      const per = rawLines(d.id, undefined, D.ING[ing].vi).filter((l) => l.ing === ing).reduce((t, l) => t + both(l, two), 0);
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
  // Ему в генераторе — только быстрые несладкие завтраки; сладкие — ей или выбором вручную
  const myBreak = (d) => d.t === 'b' && d.quick && !d.sweet;
  const poolIds = (f) => D.DISHES.filter((d) => f(d) && !S.ban[d.id]).map((d) => d.id);
  // Подогнать день под коридор КБЖУ: сначала гарниры, потом завтрак и вечер, перекус — в последнюю очередь. Обеды и ужины не меняются.
  function tuneDay(days, di, o) {
    o = o || {};
    const lim = limits(), R = o.R || Math.random, M = o.M || ((id, side, k, v) => macros(id, side, k, 'me', v));
    const QB = o.QB || poolIds(myBreak), SN = o.SN || poolIds((d) => d.t === 's'), EV = o.EV || poolIds((d) => d.t === 'e');
    const day = days[di], prevS = di && days[di - 1] ? days[di - 1].s[0] : '', nextS = di < 6 && days[di + 1] ? days[di + 1].s[0] : '';
    const sideOpts = (sl) => { const d = DISH[sl[0]]; return d.sides ? d.sides.map((s) => [s, s === sl[1] ? 0 : 1]) : [[sl[1], 0]]; };
    const optB = DISH[day.b[0]].quick && (QB.includes(day.b[0]) || o.anyB) ? [[day.b[0], 0]].concat(QB.filter((x) => x !== day.b[0]).map((x) => [x, 2])) : [[day.b[0], 0]];
    const optL = sideOpts(day.l), optD = sideOpts(day.d);
    const optE = [[day.e[0], 0]].concat(EV.filter((x) => x !== day.e[0]).map((x) => [x, 3]));
    let sp = SN.filter((x) => x !== prevS && x !== nextS); if (!sp.length) sp = SN.filter((x) => x !== prevS); if (!sp.length) sp = SN;
    const optS = (sp.includes(day.s[0]) ? [] : [[day.s[0], o.keepS ? 0 : 6]]).concat(sp.map((x) => [x, x === day.s[0] ? 0 : 4]));
    let best = null;
    for (const [b, cb] of optB) { const mb = M(b, undefined, 'b');
      for (const [ls, cl] of optL) { const ml = M(day.l[0], ls, 'l', day.l[2]);
        for (const [ds, cd] of optD) { const md = M(day.d[0], ds, 'd', day.d[2]);
          for (const [e, ce] of optE) { const me = M(e, undefined, 'e');
            for (const [s, cs] of optS) {
              const ms = M(s, undefined, 's');
              const k = mb.k + ml.k + md.k + me.k + ms.k, p = mb.p + ml.p + md.p + me.p + ms.p, fb = mb.fb + ml.fb + md.fb + me.fb + ms.fb;
              const viol = violOf({ k, p }, lim);
              const cost = cb + cl + cd + ce + cs;
              const sc = viol * 100 + cost + (fb < 25 ? (25 - fb) * 0.6 : 0) + R() * 0.01;
              if (!best || sc < best.sc) best = { sc, viol, cost, fb, b, ls, ds, e, s };
            } } } } }
    if (best.b !== day.b[0] && S.split.b && !(day.her && day.her.b)) day.her = { ...(day.her || {}), b: day.b.slice() };
    if (best.e !== day.e[0] && S.split.e && !(day.her && day.her.e)) day.her = { ...(day.her || {}), e: day.e.slice() };
    day.b = [best.b]; day.l = fitSlot([day.l[0], best.ls], day.l); day.d = fitSlot([day.d[0], best.ds], day.d); day.e = [best.e]; day.s = [best.s];
    return best;
  }
  // После перекладки: дни, которые вышли из коридора, подгоняю (гарниры, потом завтрак, перекус, вечер)
  function tuneWeek(w, sl) {
    const lim = limits();
    fitSides(w, sl);
    for (const di of [...new Set(sl.map((o) => o.di))]) {
      if (di > 6 || cheatOf(w, di) || violOf(dayTot(w.days[di]), lim) === 0) continue;
      tuneDay(w.days, di, { R: () => 0.5, keepS: true });
    }
  }
  const FISH_V = [0, 2, 3, 5], PASTA_V = [0, 1, 2, 3];
  // Неделя из блоков (Вс → Пн+Вт, Вт → Ср+Чт, Чт → Пт+Сб, Сб → Вс), каждая партия — 4 порции.
  // ctx: prev — прошлая неделя (её чит-мил в воскресенье), carry — приёмы понедельника со стыка, days — прежние дни (для дней чит-мила)
  function genWeek(R, cheat, ctx) {
    R = R || Math.random; ctx = ctx || {};
    cheat = Array.from({ length: 7 }, (_, i) => (cheat && cheat[i] ? 1 : 0));
    const carry = ctx.carry || {};
    const pw = { days: null, cheat, prev: ctx.prev || null, next: null };
    const plans = blockPlans(pw, { gen: true, carry: new Set(Object.keys(carry)) });
    const costs = plans.map((pl) => planCost(pl));
    const MAIN = poolIds((d) => d.t === 'm' && !d.quick);
    const QB = poolIds(myBreak), QB0 = QB.length ? QB : poolIds((d) => d.t === 'b' && d.quick);
    const SN = poolIds((d) => d.t === 's'), EV = poolIds((d) => d.t === 'e');
    const memo = new Map();
    const M = (id, side, k, v) => { const key = id + '|' + side + '|' + k + '|' + v; let m = memo.get(key); if (!m) memo.set(key, (m = macros(id, side, k, 'me', v))); return m; };
    const sideList = (id) => { const d = DISH[id]; return d.sides ? d.sides.filter((x) => x !== 'none') : []; };

    function attempt() {
      let pi = 0, bs = Infinity;
      costs.forEach((c, i) => { const s = c + R() * 2.5; if (s < bs) { bs = s; pi = i; } });
      const pl = plans[pi] || [];
      const L = { ...carry }, groups = [], open = {}, cnt = {};
      let fishN = 0, funN = 0, prevIds = [];
      for (const b of pl) {
        const here = [];
        for (const g of b.gs) {
          let best = null;
          for (const id of MAIN) {
            const d = DISH[id], ck = cookAt(d, g.sl, g.c);
            if (!ck || (ck.when !== 'утром' && offEve(pw, ck.cook) && !d.lazy) || (g.fresh && d.keeps > 1)) continue;
            let sc = R() * 2.5;
            if (d.tag === 'batch') sc += 3;
            else if (d.tag === 'fish' && !d.lazy) sc += fishN ? 0.2 : 3.8;
            else if (d.tag === 'fun') sc += funN ? 0.1 : d.keeps ? 1.4 : 0.6;
            if (prevIds.includes(id) || here.includes(id)) sc -= 4;
            sc -= (cnt[id] || 0) * 1.5;
            if (open[ingV(mainOf(d))] > 0) sc += 1.2; // доедаем открытую упаковку
            if (!best || sc > best.sc) best = { sc, id };
          }
          const id = best ? best.id : MAIN[0], d = DISH[id];
          here.push(id); cnt[id] = (cnt[id] || 0) + 1;
          if (d.tag === 'fish' && !d.lazy) fishN++;
          if (d.tag === 'fun') funN++;
          // что останется от упаковок мяса и рыбы
          for (const l of rawLines(id)) {
            const I = D.ING[l.ing], p = prodOf(l.ing);
            if (!MAIN_CAT[I.cat] || I.cat === 'dairy' || p.kg || !p.w) continue;
            const need = g.sl.reduce((t, o) => t + portion(l, S.two[o.k] ? 'both' : 'me'), 0), have = open[l.ing] || 0;
            open[l.ing] = have >= need ? have - need : Math.ceil((need - have) / p.w - 1e-9) * p.w - (need - have);
          }
          groups.push({ sl: g.sl, c: g.c, id });
        }
        prevIds = here;
      }
      // варианты: рыба и макароны чередуются по партиям
      const f0 = Math.floor(R() * FISH_V.length), p0 = Math.floor(R() * PASTA_V.length), start = {}, scnt = {};
      let fi = 0, pi2 = 0;
      for (const g of groups) {
        const d = DISH[g.id], sl0 = sideList(g.id);
        let v;
        if (d.pick === 'fish') v = FISH_V[(f0 + fi++) % FISH_V.length];
        for (const o of g.sl) {
          let side;
          if (d.sides) {
            if (!sl0.length || d.tag === 'fun') side = d.sides[0];
            else { if (start[g.id] == null) start[g.id] = Math.floor(R() * sl0.length); const n = scnt[g.id] || 0; scnt[g.id] = n + 1; side = sl0[(start[g.id] + n) % sl0.length]; }
          }
          L[slotKey(o.di, o.k)] = [g.id, side, v];
        }
        if (g.sl.some((o) => varIngOf(g.id, L[slotKey(o.di, o.k)][1]) === 'pasta')) { const pv = PASTA_V[(p0 + pi2++) % PASTA_V.length]; g.sl.forEach((o) => { const x = L[slotKey(o.di, o.k)]; if (varIngOf(x[0], x[1]) === 'pasta') x[2] = pv; }); }
      }
      // завтраки: два чередуются, третий — три дня подряд
      let bf = shuffle(QB0, R).slice(0, 3);
      while (bf.length < 3) bf.push(bf[bf.length - 2] || bf[0]);
      const brk = [bf[0], bf[1], bf[0], bf[1], bf[2], bf[2], bf[2]];
      const EW = EV.map((id) => [id, id === 'e_yog' ? 3 : 1]);
      let prevS = '';
      const old = ctx.days, filler = MAIN.find((id) => DISH[id].tag === 'batch') || MAIN[0];
      const days = Array.from({ length: 7 }, (_, di) => {
        if (cheat[di] && old && old[di]) return clone(old[di]);
        const sp = SN.filter((x) => x !== prevS), s = sp.length ? sp[Math.floor(R() * sp.length)] : SN[0];
        prevS = s;
        const mk = (k) => fitSlot(L[slotKey(di, k)] || [filler], null);
        return { b: [brk[di]], l: mk('l'), s: [s], d: mk('d'), e: [wpick(EW, R)] };
      });
      let fix = 0, bad = 0, lowFb = 0;
      for (let di = 0; di < 7; di++) {
        if (cheat[di]) continue;
        const r = tuneDay(days, di, { R, M, QB: QB0, SN, EV });
        fix += r.cost; if (r.viol > 0) bad++; if (r.fb < 22) lowFb++;
      }
      const g = groups.map((x) => grpStr(x.sl, normC(DISH[x.id], x.sl, x.c)));
      const ev = cookPlan({ days, cheat, g, prev: pw.prev, next: null });
      const busyN = ev.filter(busyEv).length;
      const fishIn = groups.some((x) => DISH[x.id].pick === 'fish');
      const waste = Object.values(open).reduce((t, x) => t + x, 0);
      const morning = ev.filter((e) => e.when === 'утром' && e.cook < 5).length;
      const score = bad * 1000 + busyN * 1000 + fix * 0.3 + lowFb * 2 + (fishIn ? 0 : 6) + evenings(ev) * 4 + morning * 6 + waste * 0.006;
      return { days, g, score, hard: bad + busyN };
    }
    let best = null;
    for (let t = 0; t < 60; t++) {
      const a = attempt();
      if (!best || a.score < best.score) best = a;
      if (best.hard === 0 && t >= 9) break;
    }
    best.days.g = best.g;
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
  const newDays = (cheat, ctx) => genHer(genWeek(null, cheat, ctx), null, cheat);

  /* ---------- сохранение ---------- */
  let dbDoc = null, dbReady = false, lastRemote = '', saveTimer = 0, syncState = 'local', writing = false, again = false;
  // План на сервере сохранён сайтом новее этого: ничего не отправляем, просим обновить страницу
  let stale = false;
  function staleCheck(st) { if (st && typeof st === 'object' && Number(st.v) > MY_VERSION) { if (!stale) { stale = true; setTimeout(() => { if (!modal) render(); }, 0); } return true; } return false; }
  // Старые недели без явных партий: записываю партии так, как они готовились
  function ensureG() { for (const w of S.weeks) if (!Array.isArray(w.g)) w.g = mainGroups(w); S.v = MY_VERSION; }
  function flush() {
    if (!dbDoc || !dbReady || stale) return;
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
    if (staleCheck(data && data.state)) return true;
    const st = valid(data && data.state);
    if (!st) return false;
    S = st; checked = validChecked(data.checked); pruneChecked(); ensureG();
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
    if (!room.code || stale) return;
    if (room.busy) { schedulePush(); return; }
    const body = payload(), now = JSON.stringify(body);
    if (now === room.last) { room.dirty = false; saveRoom(); return; }
    room.busy = true;
    try {
      const { status, j } = await api('PUT', '/api/rooms/' + room.code, { rev: room.rev, data: body });
      if (status === 200) { room.rev = j.rev; room.last = now; room.err = ''; if (JSON.stringify(payload()) === now) room.dirty = false; }
      else if (status === 409) {
        room.rev = j.rev;
        let base = null;
        try { base = room.last ? JSON.parse(room.last) : null; } catch (e) { base = null; }
        const onlyChecks = base && base.state && JSON.stringify(base.state) === JSON.stringify(S) && j.data && !staleCheck(j.data.state) && valid(j.data.state);
        if (onlyChecks) {
          // здесь поменялись только отметки «куплено»: переношу их на свежую версию плана и отправляю ещё раз
          const ck = validChecked(j.data.checked), was = base.checked || {}, mine = { ...checked };
          for (const key of new Set([...Object.keys(was), ...Object.keys(mine)])) { if (!!was[key] === !!mine[key]) continue; if (mine[key]) ck[key] = 1; else delete ck[key]; }
          room.busy = false;
          applyRemote({ state: j.data.state, checked: ck });
          room.last = JSON.stringify({ state: S, checked: validChecked(j.data.checked) }); room.dirty = true; saveRoom();
          retry = true;
        } else { room.dirty = false; room.busy = false; applyRemote(j.data); toast('План только что поменяли на другом телефоне. Показываю свежую версию, повтори своё изменение.'); }
      }
      else if (status === 404) room.err = 'Общий план с этим кодом не найден на сервере. Отключись и создай новый.';
      else throw new Error(status);
    } catch (e) { room.err = 'Нет связи с сервером: изменения сохранены на этом телефоне и уйдут, когда связь появится.'; }
    room.busy = false; saveRoom(); setSync('room');
    if (retry) { retry = false; await push(); }
  }
  let pushTimer = 0, retry = false;
  function schedulePush() { if (stale) return; room.dirty = true; saveRoom(); clearTimeout(pushTimer); pushTimer = setTimeout(push, 500); }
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
  // Дата дня недели: di −1 — воскресенье перед неделей, 7 — понедельник следующей. «21.12»
  const startOf = (w) => { w = w || week(); if (w && okISO(w.start)) return w.start; const i = S.weeks.indexOf(w); return addDays(D.START, 7 * Math.max(0, i)); };
  const dateOf = (w, di) => isoD(addDays(startOf(w), di));
  const dm = (di, w) => { const d = dateOf(w, di); return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const dayDat = (i) => (i < 0 ? 'воскресенью' : DAYS_DAT[i]) + ' ' + dm(i);
  const dayShort = (i) => (i < 0 ? 'Вс' : DAYS[i]);
  // «в воскресенье 20.12»
  const dayAcc = (i, w) => (i < 0 ? 'в воскресенье' : DAYS_ACC[i % 7]) + ' ' + dm(i, w);
  // «21–27 декабря» или «28 декабря – 3 января»
  function weekRange(w) {
    const a = dateOf(w, 0), b = dateOf(w, 6);
    return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}–${b.getUTCDate()} ${MONTH_GEN[b.getUTCMonth()]}` : `${a.getUTCDate()} ${MONTH_GEN[a.getUTCMonth()]} – ${b.getUTCDate()} ${MONTH_GEN[b.getUTCMonth()]}`;
  }

  function render() {
    $('#tabs').innerHTML = TABS.map(([id, n]) => `<button type="button" data-tab="${id}" class="${tab === id ? 'on' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${n}</button>`).join('');
    const showWeeks = tab === 'plan' || tab === 'cook' || tab === 'shop';
    const wb = $('#weekbar');
    wb.hidden = !showWeeks;
    if (showWeeks) {
      wb.innerHTML = `<div class="weeks">${S.weeks.map((w, i) => `<button type="button" class="chip ${i === S.cur ? 'on' : ''}" data-week="${i}">${esc(w.name)}</button>`).join('')}<button type="button" class="chip add" data-newweek>+ Новая неделя</button></div>` + (renaming
        ? `<div class="wact wren"><input id="wname" type="text" maxlength="40" value="${esc(week().name)}" aria-label="Название недели"><button type="button" class="btn" data-wsave>Сохранить</button><button type="button" class="ghost" data-wcancel>Отмена</button></div>`
        : `<div class="wact"><label class="wdate"><span>${weekRange(week())}, с понедельника</span><input id="wstart" type="date" value="${startOf(week())}" aria-label="Понедельник этой недели"></label><button type="button" class="ghost" data-shuffle>Перемешать неделю</button><button type="button" class="ghost" data-wrename>Переименовать</button>${S.weeks.length > 1 ? '<button type="button" class="ghost" data-delweek>Удалить неделю</button>' : ''}</div>`);
    }
    const v = $('#view');
    v.innerHTML = (stale ? '<div class="invite stale"><p><b>Вышла новая версия сайта, обнови страницу.</b> Общий план уже сохранён новой версией: пока не обновишь, правки с этого телефона туда не уходят, чтобы ничего не затереть.</p><button type="button" class="btn" data-reload>Обновить</button></div>' : '') + inviteBar() + (tab === 'plan' ? viewPlan() : tab === 'cook' ? viewCook() : tab === 'shop' ? viewShop() : tab === 'dishes' ? viewDishes() : viewRules());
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
  // Выноска дня: сколько готового класть на тарелку в обед и ужин, тебе и ей
  function plateBox(day) {
    const rows = ['l', 'd'].map((k) => {
      const [id, side, vv] = day[k], me = platePer(id, side, vv, 'me', !!S.two[k]);
      if (!me.length) return '';
      const her = S.two[k] ? platePer(id, side, vv, 'her', true) : null;
      return me.map((x, i) => { const h = her && her.find((y) => y.n === x.n); return `<tr>${i ? '' : `<th rowspan="${me.length}">${SLOT_N[k]}</th>`}<td>${esc(x.n)}</td><td>${gTxt(x.g)}</td>${her ? `<td>${h ? gTxt(h.g) : '—'}</td>` : ''}</tr>`; }).join('');
    }).join('');
    if (!rows) return '';
    const two = S.two.l || S.two.d;
    return `<div class="platebox"><p>Готовый вес на тарелке</p><table><thead><tr><th></th><th></th><th>тебе</th>${two ? '<th>ей</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function viewPlan() {
    const w = week(), evAll = cookPlan(w), bev = evAll.filter(busyEv);
    const carry = carryIn(w), prevEv = carry.size ? mainEvents(prevOf(w), true) : [];
    // подпись у обеда и ужина: когда готовишь, сколько порций и с каким приёмом это одна партия
    const cookTag = (di, k) => {
      if (carry.has(di + k)) { const e = prevEv.find((x) => x.occ.some((o) => o.di === 7 && o.k === k)); return `<span class="ctag carry">готово ${e ? 'с ' + (e.cook < 0 ? 'воскресенья' : DAYS_GEN[e.cook]) + ' ' + dm(e.cook, prevOf(w)) : 'на прошлой неделе'} · одна партия с Вс ${SLOT_GEN[k]}, здесь не готовишь и не покупаешь</span>`; }
      const e = evAll.find((x) => x.occ.some((o) => o.di === di && o.k === k && o.who !== 'her'));
      if (!e) return '';
      const n = batchInfo(e).n, mate = e.occ.filter((o) => !(o.di === di && o.k === k)).map((o) => dayName(o.di) + ' ' + SLOT_GEN[o.k]);
      const when = e.cook === di && e.when !== 'вечером' ? 'готовишь сегодня ' + (e.when === 'утром' ? 'днём' : 'к ужину') : 'готовишь ' + dayAcc(e.cook) + ' вечером';
      return `<span class="ctag">${when} · ${n} ${plural(n, 'порция', 'порции', 'порций')}${mate.length ? ', вместе с ' + mate.join(', ') : ''}</span>`;
    };
    const days = w.days.map((day, di) => {
      const cheat = cheatOf(w, di), cbox = `<label class="cheat"><input type="checkbox" data-cheat="${di}" ${cheat ? 'checked' : ''}><span>Чит-мил</span></label>`;
      if (cheat) return `<article class="day cheatday"><header><h3>${DAYS_F[di]} <span class="dt">${dm(di)}</span></h3>${cbox}</header><p class="cheatnote">День без готовки: едите что хочется, дома ничего не готовим. Блюда этого дня не попадают в готовку и покупки.</p></article>`;
      const t = dayTot(day), pct = Math.min(100, (t.k / S.kcal) * 100);
      const cls = t.k > S.kcal ? 'over' : t.k > S.kcal - 100 ? 'near' : '';
      const warn = bev.filter((e) => e.cook === di || (di === 0 && e.cook < 0));
      const warnTxt = warn.length ? `<p class="warnline">${warn.some((e) => e.cook < 0) ? 'В воскресенье вечером' : 'Этим вечером'} ты не готовишь, а тут готовка: ${warn.map((e) => '«' + esc(DISH[e.id].n) + '»').join(', ')}. Перемешай неделю или замени блюдо.</p>` : '';
      const th = herSplit() ? dayTotHer(day) : null;
      return `<article class="day"><header><h3>${DAYS_F[di]} <span class="dt">${dm(di)}</span>${S.busy[di] ? ' <span class="busy">вечер занят</span>' : ''}</h3><p class="kc ${cls}"><b>${fmt(t.k)}</b> ккал · ${fmt(t.p)} г белка${th ? `<span class="herkc">ей ${fmt(th.k)} ккал · ${fmt(th.p)} г</span>` : ''}</p>${cbox}<div class="bar ${cls}"><i style="width:${pct.toFixed(1)}%"></i></div>${warnTxt}</header><ul>${SLOTS.map(([k, n]) => {
        const [id, side, vv] = day[k], d = DISH[id];
        const pk = pickOf(id, vv);
        const sideTxt = d.sides && side && side !== 'none' ? (side === 'pasta' ? prodOf(ingV('pasta', vv)).sn || D.SIDES[side].n : D.SIDES[side].n).toLowerCase() + ' · ' : (id === 'm_bolo' ? prodOf(ingV('pasta', vv)).sn.toLowerCase() + ' · ' : '');
        const sub = (pk && pk.sn ? pk.sn.toLowerCase() + ' · ' : '') + sideTxt + fmt(macros(id, side, k, 'me', vv).k) + ' ккал' + (TYPE[k] === 'm' ? cookTag(di, k) : '');
        const h = herShown(k) ? herPick(day, k) : null, hd = h && DISH[h[0]];
        const herLi = h ? `<li class="slot her"><button type="button" class="sl" data-open="${di}:${k}:her"><span class="lab">Ей</span>${svgOf(h[0], h[1], 'art sm')}<span class="nm"><b>${esc(hd.n)}</b><small>${fmt(macrosHer(h[0], h[1], k).k)} ккал</small></span></button><button type="button" class="sw" data-swap="${di}:${k}:her" aria-label="Заменить её ${SLOT_GEN[k]}, ${DAYS_F[di]}" title="Заменить на другое">${ICON.swap}</button></li>` : '';
        return `<li class="slot${h ? ' his' : ''}"><button type="button" class="sl" data-open="${di}:${k}"><span class="lab">${n}${h ? '<i>тебе</i>' : ''}</span>${svgOf(id, side, 'art sm', vv)}<span class="nm"><b>${esc(d.n)}</b><small>${sub}</small></span></button><button type="button" class="sw" data-swap="${di}:${k}" aria-label="Заменить: ${esc(n)}, ${DAYS_F[di]}" title="Заменить на другое">${ICON.swap}</button></li>${herLi}`;
      }).join('')}</ul>${plateBox(day)}</article>`;
    }).join('');
    const hintBusy = bev.length ? `<p class="warn">В вечера, когда ты не готовишь, стоит готовка: ${bev.map((e) => `${dayShort(e.cook)} — «${esc(DISH[e.id].n)}»`).join(', ')}. Нажми «Перемешать неделю»: соберу её так, чтобы в эти вечера были только остатки вчерашней партии или филе Vici.</p>` : '';
    return `${stats()}${busyRow()}${hintBusy}<p class="hint">Нажми на блюдо — откроется рецепт, продукты и замены. Стрелки справа меняют блюдо на случайное из того же раздела. «Чит-мил» у дня — день без готовки: он не попадает в готовку и покупки.</p><div class="days">${days}</div>`;
  }

  // Выбор, как съесть партию: 2 порции или 4 (обед+ужин, два обеда, два ужина)
  function shapeRow(e) {
    const w = e.owner || week(), wi = S.weeks.indexOf(w), a = e.occ[0], cur = shapeOf(e.occ.map((o) => ({ di: o.di, k: o.k })));
    const d = DISH[e.id];
    return `<div class="shape" role="group" aria-label="Как съесть партию «${esc(d.n)}»">${SHAPES.map(([sh, n]) => {
      const ok = sh === cur || shapeOk(w, a, e.id, sh), cross = a.di === 6 && (sh === 'll' || sh === 'dd');
      if (cross && !nextOf(w)) return '';
      return `<button type="button" class="chip sm ${sh === cur ? 'on' : ''}" data-shape="${wi}:${a.di}:${a.k}:${sh}" aria-pressed="${sh === cur}" ${ok ? '' : 'disabled'}>${sh === 'one' ? n : '4 порции: ' + n + (cross ? ' (Вс + Пн след. недели)' : '')}</button>`;
    }).join('')}${d.keeps === 0 ? '<span class="mut small">только 2 порции: не хранится</span>' : ''}</div>`;
  }
  // «картофель 360 г (Ср), гречка 180 г (Чт, Пт)»
  function byDays(list) {
    const g = new Map();
    for (const x of list) { if (D.ING[x.ing].cat === 'pantry') continue; const o = g.get(x.ing) || { q: 0, days: new Set() }; o.q += x.q; o.days.add(x.di); g.set(x.ing, o); }
    return [...g].map(([ing, o]) => `${esc(ingName(ing).toLowerCase())} ${qtyTxt(ing, o.q)} (${[...o.days].sort((a, b) => a - b).map(dayName).join(', ')})`).join(', ');
  }
  const mainFirst = (need) => (x, y) => (MAIN_CAT[D.ING[y].cat] || 0) - (MAIN_CAT[D.ING[x].cat] || 0) || need[y] - need[x];
  const buyTxt = (ing, q) => { const b = buy(ing, q); return b.packs ? `${b.packs} уп. (${D.ING[ing].u === 'pcs' ? b.q + ' шт.' : massTxt(b.q, D.ING[ing].u)})` : b.txt; };
  // Вечера зала и дел: отмечаются и в «Плане», и в «Готовке»
  const busyRow = () => `<div class="busyrow" role="group" aria-label="Вечера, когда не готовишь"><span>Вечером не готовлю (зал, дела):</span>${DAYS.map((n, i) => `<button type="button" class="chip sm ${S.busy[i] ? 'on' : ''}" data-busyday="${i}" aria-pressed="${!!S.busy[i]}">${n}</button>`).join('')}</div>`;
  function dayLabel(i) { return i < 0 ? `Воскресенье ${dm(-1)}, перед неделей` : `${DAYS_F[i]} ${dm(i)}`; }
  function viewCook() {
    const w = week(), ev = cookPlan(w), P = purchase(w), need = shopping(w), two = anyTwo();
    const items = ev.map((e, i) => ({ day: e.cook, rank: { 'утром': 1, 'к ужину': 2, 'вечером': 3 }[e.when], e, i }));
    // разморозить то, что заморозили после доставки
    for (const ing in P) {
      const g = new Map();
      for (const u of P[ing].freezeL) { const key = u.day + '|' + u.id, o = g.get(key) || { day: u.day, id: u.id, q: 0 }; o.q += u.q; g.set(key, o); }
      for (const o of g.values()) items.push({ day: o.day - 1, rank: 4, txt: `Вечером достань из морозилки: ${D.ING[ing].n.toLowerCase()}, ${qtyTxt(ing, o.q)}. Переложи в холодильник, завтра «${DISH[o.id].n}».` });
    }
    // мясо и рыба из остатков: если лежат в морозилке — разморозить к готовке
    for (const ing in P) {
      const I = D.ING[ing];
      if (!P[ing].homeL.length || !I.freeze || (I.cat !== 'meat' && I.cat !== 'fish')) continue;
      const g = new Map();
      for (const u of P[ing].homeL) { const key = u.day + '|' + (u.eve ? 1 : 0), o = g.get(key) || { day: u.day, eve: u.eve, q: 0, ids: new Set() }; o.q += u.q; o.ids.add(u.id); g.set(key, o); }
      for (const o of g.values()) {
        const what = `${I.n.toLowerCase()} из остатков, ${qtyTxt(ing, o.q)}`, dishes = [...o.ids].map((id) => '«' + DISH[id].n + '»').join(', ');
        if (o.eve) items.push({ day: o.day, rank: 0, txt: `Утром переложи из морозилки в холодильник (если он там): ${what}. К вечеру оттает, сегодня ${dishes}.` });
        else items.push({ day: o.day - 1, rank: 4, txt: `Вечером переложи из морозилки в холодильник (если он там): ${what}. Завтра ${dishes}.` });
      }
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
    return `<div class="sect"><h2>Когда что готовить</h2><p class="lead">Неделя ${weekRange(w)}. Считаю, что продукты приезжают в воскресенье ${dm(-1)}. Обычный ритм: в воскресенье, вторник и четверг вечером готовишь обеды и ужины на 2 дня вперёд, в субботу — на всё воскресенье. Каждая партия ${two ? 'на 4 порции (2 приёма на двоих)' : 'на 2 приёма'}. Рыба и шаурма хранятся сутки, пицца и Vici не хранятся — их готовишь в день еды. У каждой партии можно выбрать 2 порции или 4, а на стыке недель — воскресенье вместе с понедельником. В карточке видно, сколько порций, что взять и до какого дня съесть. Дни чит-мила пропускаю. ${two ? `Порция девушки — ${Math.round(S.her * 100)}% твоей, а штучное (кофе, булочка, лист лаваша, баночка йогурта, зефир) — целиком. ` : ''}Миски, каши, перекусы и десерты собираются перед едой, их здесь нет.</p></div>${busyRow()}${warn}${after}<ol class="cook">${groups.map((g) => `<li><h3>${dayLabel(g.day)}${g.day >= 0 && S.busy[g.day] ? ' <span class="busy">вечер занят</span>' : g.day < 0 && S.busy[6] ? ' <span class="busy">вечер занят</span>' : ''}</h3><div class="evs">${g.list.map((it) => {
      if (!it.e) return `<p class="remind"><b>Не забудь</b>${esc(it.txt)}</p>`;
      const e = it.e, i = it.i, d = DISH[e.id], b = batchInfo(e);
      const occ = occTxt(e);
      const take = Object.keys(b.prep).filter((ing) => D.ING[ing].cat !== 'pantry').sort(mainFirst(b.prep)).map((ing) => esc(ingName(ing).toLowerCase()) + ' ' + qtyTxt(ing, b.prep[ing]));
      const sides = byDays(b.sides), fresh = byDays(b.fresh);
      const por = porTxt(b);
      const o0 = e.occ[0], pme = platePer(e.id, o0.side, o0.v, 'me', !!S.two[o0.k]), pl = pme.length ? plateTxt(pme, S.two[o0.k] ? platePer(e.id, o0.side, o0.v, 'her', true) : null) : '';
      const until = d.keeps && b.last > e.cook ? ` · разложи в ${b.n} ${plural(b.n, 'контейнер', 'контейнера', 'контейнеров')}, съесть до ${b.last > 6 ? 'понедельника ' + dm(b.last) : DAYS_GEN[b.last] + ' ' + dm(b.last)} включительно` : ' · есть сразу';
      return `<button type="button" class="ev ${busyEv(e) ? 'bad' : ''}" data-cook="${i}">${svgOf(e.id, e.occ[0].side, 'art md')}<span><small>${e.when}</small><b>${esc(d.n)}</b><span>${e.occ.length > 1 ? 'Сразу на ' + e.occ.length + ' приёма: ' : 'На '}${occ}</span><span class="por">${por}${until}</span>${take.length ? `<span class="mut">Возьми: ${take.join(', ')}</span>` : ''}${sides ? `<span class="mut">Гарниры: ${sides}</span>` : ''}${fresh ? `<span class="mut">К столу свежим, не в контейнер: ${fresh}</span>` : ''}${pl ? `<span class="mut">На тарелку готового: ${esc(pl)}</span>` : ''}<span class="mut">${d.time} мин, из них руками ~${actFor(d, b.n)}</span>${busyEv(e) ? '<span class="warnline">Этот вечер у тебя занят</span>' : ''}</span></button>${d.t === 'm' ? shapeRow(e) : ''}`;
    }).join('')}</div></li>`).join('')}</ol>${tail}`;
  }

  // Единица для «есть дома»: штучное — штуками, остальное — г / мл
  function stockUnit(ing) {
    const I = D.ING[ing], p = prodOf(ing);
    if (I.u === 'pcs') return ['шт.', 1];
    if (I.whole) return ['шт.', I.jar ? p.w : (p.pcw || I.pcw || 1)];
    return [I.u === 'ml' ? 'мл' : 'г', 1];
  }
  const STOCK_SKIP = (ing) => { const I = D.ING[ing]; return I.hideQty || I.cup || VAR_ING.includes(ing); };
  function stockBlock(w, P) {
    const st = w.stock || {}, ids = Object.keys(st).sort((a, b) => D.ING[a].n.localeCompare(D.ING[b].n, 'ru'));
    const rows = ids.map((ing) => {
      const [u, mul] = stockUnit(ing), r = P[ing], v = Math.round((st[ing] / mul) * 100) / 100;
      const use = !r ? '<span class="mut">на этой неделе не нужен</span>' : (() => {
        const used = Math.min(st[ing], r.home), left = st[ing] - used;
        return `${left > Math.max(1, stockTol(ing, r.need)) ? `уйдёт ${qtyTxt(ing, used)}, останется ${qtyTxt(ing, left)}` : 'уйдёт целиком'}${atHome(r) ? '' : `, докупить ${qtyTxt(ing, r.need - r.home)}`}`;
      })();
      return `<li><b>${esc(ingName(ing))}</b><span class="stq"><input type="number" inputmode="decimal" min="0" step="${mul > 1 || u === 'шт.' ? 1 : 10}" value="${v}" data-stock="${ing}" aria-label="Сколько дома: ${esc(D.ING[ing].n)}"><i>${u}</i></span><span class="su">${use}</span><button type="button" class="sdel" data-stockdel="${ing}" aria-label="Убрать: ${esc(D.ING[ing].n)}">×</button></li>`;
    }).join('');
    const opts = Object.keys(D.ING).filter((i) => !st[i] && !STOCK_SKIP(i)).sort((a, b) => ingName(a).localeCompare(ingName(b), 'ru'));
    return `<section class="stock"><h3>Есть дома</h3><p class="mut">Остатки с прошлой недели. Сначала трачу их, в списке ниже только то, чего не хватает.</p>${rows ? `<ul>${rows}</ul>` : '<p class="mut small">Пока пусто.</p>'}<label class="alt"><span>Добавить</span><select id="stockadd"><option value="">продукт…</option>${opts.map((i) => `<option value="${i}">${esc(ingName(i))}</option>`).join('')}</select></label></section>`;
  }

  let shopView = 'all';
  function viewShop() {
    const w = week(), P = purchase(w), need = shopping(w);
    const cats = Object.keys(D.CATS);
    const tot = { k: 0, l: 0 }, cnt = { k: 0, l: 0 };
    const inK = (r) => r.where === 'k' && r.now > 0, inL = (r) => !atHome(r) && (r.where === 'l' || r.later.length > 0);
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
        if (r.home > 0) notes += `<p class="fresh home">Дома ${qtyTxt(ing, r.stock)}: ${atHome(r) ? `хватает, покупать не нужно${r.short ? ` (не хватает ~${qtyTxt(ing, r.short)}, положи чуть меньше)` : ''}` : `уйдёт ${qtyTxt(ing, r.home)}, докупить ${qtyTxt(ing, r.need - r.home)}`}.</p>`;
        const lo = leftover(r, need);
        if (lo) notes += `<p class="fresh lo">Останется ~${lo.txt}: ${esc(lo.tip)}.</p>`;
        const packs = c.kg ? (r.later.length ? '≈ ' + massTxt(r.need, 'g') : c.nowB.txt) : c.packs + ' уп.';
        return `<li class="row ${on || atHome(r) ? 'done' : ''} ${inL(r) ? 'lenta' : ''}"><label class="ck"><input type="checkbox" data-check="${key}" ${on ? 'checked' : ''} aria-label="${pantry ? 'Есть дома' : 'Куплено'}: ${esc(I.n)}"><span></span></label><div class="ri"><p class="rn"><b>${esc(I.n)}</b>${I.hideQty ? '' : `<span>нужно ${qtyTxt(ing, r.need)}</span>`}${by}</p>${body}${notes}${seg}</div>${pantry ? '' : atHome(r) ? '<div class="rc"><b>дома</b><span>0 ₽</span></div>' : `<div class="rc"><b>${packs}</b><span>${wh === 'l' || r.later.length ? '≈ ' : ''}${fmt(c.k + c.l)} ₽</span></div>`}</li>`;
      }).join('')}</ul></section>`;
    }).join('');
    const views = [['all', 'Всё'], ['k', 'Заказ в Купер · ' + cnt.k], ['l', 'В Ленте у дома · ' + cnt.l]];
    return `<div class="shophead"><div><h2>Список покупок</h2><p class="lead">${esc(w.name)}, ${weekRange(w)} · ${anyTwo() ? 'на двоих, её порция ' + Math.round(S.her * 100) + '% от твоей' : 'только на тебя'}. У каждого продукта выбери, где берёшь: заказ в Купере (Перекрёсток по твоему адресу) или Лента у дома. Что свежим до готовки не долежит, я сам переношу в Ленту ближе к делу.</p></div><div class="total"><b>≈ ${fmt(tot.k + tot.l)} ₽</b><span>Купер ${fmt(tot.k)} ₽ · Лента ≈ ${fmt(tot.l)} ₽</span></div></div><div class="filters">${views.map(([id, n]) => `<button type="button" class="chip ${shopView === id ? 'on' : ''}" data-shopv="${id}">${n}</button>`).join('')}</div><div class="acts"><a class="btn" href="${SHOP}" target="_blank" rel="noopener">Открыть Перекрёсток ${ICON.out}</a><button type="button" class="ghost" data-allwhere="k">Всё в Купер</button><button type="button" class="ghost" data-allwhere="l">Всё в Ленту</button><button type="button" class="ghost" id="copy">Скопировать список</button><button type="button" class="ghost" id="uncheck">Снять отметки</button></div>${stockBlock(w, P)}${sec || '<p class="mut">Здесь пусто: все продукты отмечены для другого магазина.</p>'}<p class="mut small">Цены и наличие Перекрёстка на 11 декабря 2026, могут меняться; в Ленте цены другие, суммы по ней примерные. Упаковки округлены вверх (недостачу до 5 г не считаю); весовое — примерно.</p>`;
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
    const side = ctx ? cur[1] : (d.sides ? (modal.side || d.sides[0]) : undefined), v = ctx ? cur[2] : modal.v;
    const k = ctx ? modal.k : (d.t === 'm' ? 'd' : d.t), two = !!S.two[k];
    const who = her ? 'her' : two && !(ctx && herDish(dayo, k)) ? 'both' : 'me';
    const mine = lines(id, side, v), need = {}, sides = new Set([side]);
    let count = 1, about = '', e = null;
    if (ctx && !d.quick) e = eventOf(modal.di, modal.k, who === 'both' ? null : who);
    if (e) {
      const b = batchInfo(e);
      Object.assign(need, b.need); count = e.occ.length; e.occ.forEach((o) => sides.add(o.side));
      about = (e.owner !== week() ? `Это приготовлено на прошлой неделе (${e.cook < 0 ? 'в воскресенье' : DAYS_ACC[e.cook]} вечером), вместе с воскресеньем. ` : '') + (count > 1 ? `Готовь сразу на ${count} приёма: ${occTxt(e)}. ` : '') + 'Это ' + porTxt(b);
    } else {
      count = ctx ? 1 : (modal.count || 1);
      for (const l of mine) need[l.ing] = (need[l.ing] || 0) + portion(l, who) * count;
      if (ctx) about = who === 'both' ? 'Продукты на этот приём: твоя порция и её' : who === 'her' ? 'Продукты на этот приём, только её порция' : 'Продукты на этот приём, только твоя порция';
    }
    const order = mine.map((l) => l.ing).concat(Object.keys(need).filter((i) => !mine.some((l) => l.ing === i)));
    const rows = order.filter((ing) => need[ing] > 0 || mine.some((l) => l.ing === ing)).map((ing) => { const l = mine.find((x) => x.ing === ing); return { ing, me: l ? (her ? amt(l, 'her', true) : amt(l, 'me', two)) : 0, total: need[ing] || 0 }; });
    return { ctx, id, d, side, v, k, two: who === 'both', her, rows, count, about, sides, e, m: her ? macrosHer(id, side, k, v) : macros(id, side, k, 'me', v), mh: who === 'both' ? macrosHer(id, side, k, v) : null };
  }
  function renderModal() {
    const el = $('#modal');
    const md = modalData(), { ctx, id, d, side, v, two, rows, count, m, mh, her } = md;
    const dayo = ctx ? week().days[modal.di] : null;
    const chooseIngs = [...new Set(lines(id, side, v).map((l) => l.ing))].filter((i) => D.ING[i].choose);
    // рыба и макароны: в плане — у этой партии, в библиотеке — вариант по умолчанию
    const vi = varIngOf(id, side), vcur = vi ? varIdx(vi, v) : 0;
    const varBlock = vi ? `<div class="sides"><span>${D.ING[vi].choose}</span>${D.ING[vi].pr.map((x, i) => `<button type="button" class="chip ${i === vcur ? 'on' : ''}" ${ctx ? `data-pickvar="${i}"` : `data-pickprod="${vi}:${i}"`}>${esc(x.sn || x.t)}</button>`).join('')}</div><p class="mut small pnote">${esc(D.ING[vi].pr[vcur].t)}${D.ING[vi].pr[vcur].note ? '. ' + esc(D.ING[vi].pr[vcur].note) : ''}. ${ctx ? (md.e && md.e.occ.length > 1 ? 'Выбор действует на всю партию: ' + occTxt(md.e) + '.' : 'Выбор действует на этот приём.') + ' В покупках — отдельной строкой.' : 'Так будет в новых неделях, если у партии не выбрано другое.'}</p>` : '';
    const pickBlock = chooseIngs.map((ci) => { const cp = prodOf(ci); return `<div class="sides"><span>${D.ING[ci].choose}</span>${D.ING[ci].pr.map((x, i) => `<button type="button" class="chip ${i === (S.prod[ci] || 0) ? 'on' : ''}" data-pickprod="${ci}:${i}">${esc(x.sn || x.t)}</button>`).join('')}</div><p class="mut small pnote">${esc(cp.t)}${cp.note ? '. ' + esc(cp.note) : ''}. Выбор действует на все блюда недели и на список покупок.</p>`; }).join('');
    const sideBlock = varBlock + pickBlock + (d.sides && d.sides.length > 1 ? `<div class="sides"><span>Гарнир</span>${d.sides.map((s) => `<button type="button" class="chip ${s === side ? 'on' : ''}" data-side="${s}">${D.SIDES[s].n}</button>`).join('')}</div>` : '');
    const me = ctx && d.t === 'm' ? eventOf(modal.di, modal.k) : null;
    const cnt = ctx ? `<p class="mut">${md.about}.</p>${me ? shapeRow(me) : ''}` : `<div class="cnt"><span>Продукты на</span><button type="button" class="ghost sq" data-cnt="-1" aria-label="Меньше">−</button><b>${count}</b><button type="button" class="ghost sq" data-cnt="1" aria-label="Больше">+</button><span>${plural(count, 'приём', 'приёма', 'приёмов')}${two ? ' на двоих' : ''}</span></div>`;
    const list = rows.map((r) => { const p = prodOf(r.ing); return `<li><a href="${prodUrl(p)}" target="_blank" rel="noopener">${esc(ingName(r.ing))}</a><span>${r.me ? qtyTxt(r.ing, r.me) : '—'}</span><span>${r.total ? qtyTxt(r.ing, r.total) : '—'}</span></li>`; }).join('');
    let plateBlock = '';
    if (d.t === 'm') {
      const pm = platePer(id, side, v, her ? 'her' : 'me', her || !!S.two[md.k]), ph = two ? platePer(id, side, v, 'her', true) : null;
      if (pm.length) {
        let tot = '';
        if (md.e && md.e.occ.length > 1) {
          const t = [];
          md.e.occ.forEach((o) => { for (const x of plateOf(md.e.id, o.side, o.v, (l) => portion(l, o.who))) { const y = t.find((z) => z.n === x.n); if (y) y.g += x.g; else t.push({ ...x }); } });
          tot = `<p class="mut small">Вся партия (${porTxt(batchInfo(md.e)).replace(/ \(.*/, '')}) после готовки: ${esc(t.map((x) => x.n + ' ' + gTxt(x.g)).join(', '))}. Раскладывай по контейнерам на весах.</p>`;
        }
        plateBlock = `<h3>На тарелке</h3><p class="mut small">Готовый вес, примерно: макароны и гречка набирают воду, мясо и рыба теряют сок. Продукты ниже — в сыром виде, калории считаются от них.</p><ul class="ing plt"><li class="ih"><span>Готовое</span><span>${her ? 'Её порция' : 'Тебе'}</span><span>${ph ? 'Ей' : ''}</span></li>${pm.map((x) => { const h = ph && ph.find((y) => y.n === x.n); return `<li><span>${esc(x.n[0].toUpperCase() + x.n.slice(1))}</span><span>${gTxt(x.g)}</span><span>${h ? gTxt(h.g) : ''}</span></li>`; }).join('')}</ul>${tot}`;
      }
    }
    const steps = d.steps.filter((s) => !Array.isArray(s) || s[0].split(' ').some((x) => md.sides.has(x))).map((s) => (Array.isArray(s) ? s[1] : s));
    let tail;
    if (ctx) {
      const alts = D.DISHES.filter((x) => x.t === d.t && x.id !== id);
      const same = her && id !== dayo[modal.k][0] ? `<button type="button" class="ghost sm" data-pick="${dayo[modal.k][0]}">Как у тебя: «${esc(DISH[dayo[modal.k][0]].n)}»</button>` : '';
      const be = batchOf(modal.di, modal.k, modal.who);
      tail = `<h3>Заменить ${her ? 'её ' : ''}${SLOT_GEN[modal.k]} ${DAYS_ACC[modal.di]} на</h3>${be ? `<p class="mut small">Это партия на ${occTxt(be, ' и ')}: заменю блюдо сразу во всех, чтобы готовить один раз на ${porTxt(batchInfo(be)).replace(/ \(.*/, '')}. Блюдо с пометкой «только 2 порции» встанет только сюда, а второй приём я соберу заново.</p>` : ''}${same}<div class="alts">${alts.map((x) => { const s2 = x.sides ? x.sides[0] : undefined; return `<button type="button" class="alt-d" data-pick="${x.id}">${svgOf(x.id, s2, 'art sm')}<span><b>${esc(x.n)}</b><small>${her ? fmt(macrosHer(x.id, s2, modal.k).k) : kc(x.id, s2, modal.k)} ккал${be && x.t === 'm' && x.keeps === 0 ? ' · <i class="badge">только 2 порции</i>' : ''}${x.sweet && !her ? ' · сладкий' : ''}</small></span></button>`; }).join('')}</div>`;
    } else {
      const slots = SLOTS.filter(([k]) => TYPE[k] === d.t);
      tail = `<h3>Поставить в план</h3><div class="place"><select id="pday" aria-label="День">${DAYS_F.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select><select id="pslot" aria-label="Приём пищи">${slots.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button type="button" class="btn" data-place>Поставить в «${esc(week().name)}»</button></div>`;
    }
    const ban = `<button type="button" class="ghost sm banbtn" data-ban="${id}" aria-pressed="${!!S.ban[id]}">${S.ban[id] ? 'Снова ставить при перемешивании' : 'Не ставить при перемешивании'}</button>`;
    el.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mt"><button type="button" class="x" data-close aria-label="Закрыть">×</button><div class="mhead">${svgOf(id, side, 'art xl', v)}<div><p class="kick">${ctx ? SLOT_N[modal.k] + ' · ' + DAYS_F[modal.di] + (her ? ' · ей' : herDish(dayo, modal.k) ? ' · тебе' : '') : TYPE_N[d.t]}</p><h2 id="mt">${esc(d.n)}</h2><p>${esc(d.short)}</p><p class="meta"><span>${d.time} мин, руками ${d.act}</span><span>${d.keeps ? 'хранится ' + d.keeps + ' дн.' : d.quick ? 'собирается перед едой' : 'есть сразу'}</span></p></div></div>${sideBlock}<div class="macro"><div><b>${fmt(m.k)}</b><span>ккал</span></div><div><b>${fmt(m.p)}</b><span>белки, г</span></div><div><b>${fmt(m.f)}</b><span>жиры, г</span></div><div><b>${fmt(m.c)}</b><span>углеводы, г</span></div><p>${her ? 'Её порция' : 'Твоя порция'}${side && side !== 'none' ? ' с гарниром' : ''}${mh ? `. Её порция: ${fmt(mh.k)} ккал, ${fmt(mh.p)} г белка` : ''}</p></div><h3>Что это за блюдо</h3><p>${esc(d.desc)}</p>${plateBlock}<h3>Продукты</h3>${cnt}<ul class="ing"><li class="ih"><span>Продукт (сырой вес)</span><span>${her ? 'Её порция' : 'Твоя порция'}</span><span>${count === 1 ? 'На этот приём' : 'На всю партию'}</span></li>${list}</ul><h3>Как готовить</h3><ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${d.tip ? `<p class="tip">${esc(d.tip)}</p>` : ''}${ban}${tail}</div>`;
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
  const busyC = (w, d, sl, c) => { const ck = cookAt(d, sl, c); return !ck || (ck.when !== 'утром' && offEve(w, ck.cook) && !d.lazy); };
  const slTxt = (o) => dayName(o.di) + ' ' + SLOT_GEN[o.k];
  // Приём недели или понедельник следующей (день 7): в какой неделе он лежит
  const local = (w, o) => (o.di > 6 ? { w: nextOf(w), o: { di: o.di - 7, k: o.k } } : { w, o });
  // Освободившийся приём партии: объединяю с соседним одиночным приёмом или ставлю быстрое блюдо на 2 порции
  function refill(w, o, excl) {
    if (!w) return '';
    const nbs = [{ di: o.di, k: o.k === 'l' ? 'd' : 'l' }, { di: o.di - 1, k: o.k }, { di: o.di + 1, k: o.k }];
    for (const nb of nbs) {
      if (nb.di < 0 || nb.di > 6 || cheatOf(w, nb.di) || carryIn(w).has(slotKey(nb.di, nb.k))) continue;
      const en = mainEventAt(w, nb);
      if (!en || en.occ.length !== 1) continue;
      const pair = [o, nb].sort(slSort), dn = DISH[en.id];
      if (!shapeOf(pair)) continue;
      const c = chooseCook(w, pair, dn, usedEves(w, pair));
      if (c === undefined || busyC(w, dn, pair, c)) continue;
      putSlot(w, o, [en.id]);
      setGroups(w, pair, [grpStr(pair, normC(dn, pair, c))]);
      return `${slTxt(o)} объединил с «${dn.n}» (${slTxt(nb)}): одна готовка на 4 порции.`;
    }
    const pk = pickFor(w, [o], { excl, pref: (d) => (d.lazy ? 0 : d.keeps === 0 || d.tag === 'fun' ? 1 : 4) });
    if (!pk) return '';
    putSlot(w, o, [pk.id]);
    setGroups(w, [o], [grpStr([o], normC(DISH[pk.id], [o], pk.c))]);
    const ck = cookAt(DISH[pk.id], [o], pk.c);
    return `${slTxt(o)} — «${DISH[pk.id].n}» на 2 порции${DISH[pk.id].lazy ? ', почти без готовки' : ''}: готовишь ${ck.when === 'вечером' ? dayAcc(ck.cook, w) + ' вечером' : ck.when === 'утром' ? 'в тот же день к обеду' : 'в тот же день к ужину'}.`;
  }
  // Замена обеда или ужина: блюдо меняется во всей партии, и на стыке недель тоже. Блюдо, которое так не хранится,
  // встаёт только в этот приём, а второй приём не остаётся огрызком на 2 порции: объединяю его с соседним или ставлю быстрое блюдо.
  function replaceMain(di, k, id, side) {
    const own = ownerOf(week(), di, k), W = own.w, t = own.o, nd = DISH[id];
    if (!Array.isArray(W.g)) W.g = mainGroups(W);
    const e = mainEventAt(W, t), sl = e ? e.occ.map((o) => ({ di: o.di, k: o.k })) : [t];
    const val = side ? [id, side] : [id];
    const c = chooseCook(W, sl, nd, usedEves(W, sl));
    if (c !== undefined) {
      sl.forEach((o) => putSlot(W, o, sameSl(o, t) ? val : [id]));
      setGroups(W, sl, [grpStr(sl, normC(nd, sl, c))]);
      tuneWeek(W, sl);
      const ne = mainEventAt(W, t);
      return sl.length > 1 && ne ? ` — сразу на ${occTxt(ne, ' и ')}, партия на ${porTxt(batchInfo(ne)).replace(/ \(.*/, '')}` : '';
    }
    // так не хранится: только этот приём
    setGroups(W, sl, []);
    const lt = local(W, t);
    putSlot(lt.w, lt.o, val);
    const c1 = chooseCook(lt.w, [lt.o], nd, usedEves(lt.w, [lt.o]));
    setGroups(lt.w, [lt.o], [grpStr([lt.o], normC(nd, [lt.o], c1 === undefined ? null : c1))]);
    const notes = sl.filter((o) => !sameSl(o, t)).map((o) => { const lo = local(W, o); return refill(lo.w, lo.o, [id, e ? e.id : '']); });
    tuneWeek(W, sl.filter((o) => o.di <= 6));
    return `. «${nd.n}» ${nd.keeps === 0 ? 'не хранится: только 2 порции в день еды' : 'столько не хранится'}, поэтому оно только в ${slTxt(t)}. ${notes.join(' ')}`.trim();
  }
  // ⇄ у обеда или ужина: блюдо, которое хранится как партия, оба дня в коридоре КБЖУ, лучше доесть открытую упаковку
  function swapMain(di, k) {
    const own = ownerOf(week(), di, k), W = own.w, t = own.o;
    const e = mainEventAt(W, t), sl = e ? e.occ.map((o) => ({ di: o.di, k: o.k })) : [t];
    const P = purchase(W), open = new Set(Object.keys(P).filter((i) => { const c = costOf(P[i]); return !c.kg && MAIN_CAT[D.ING[i].cat] && c.bought - P[i].need > 30; }));
    const pk = pickFor(W, sl, { excl: [slotAt(W, t)[0]], R: Math.random, pref: (d) => (open.has(ingV(mainOf(d))) ? -2.5 : 0) });
    return pk ? pk.id : null;
  }
  // ⇄ у завтрака, перекуса, вечера: ему завтраки только несладкие, день не выходит из коридора
  function swapSmall(di, k, who) {
    const day = week().days[di], cur = ((who === 'her' && herShown(k) && herPick(day, k)) || day[k])[0];
    const pool = D.DISHES.filter((x) => x.t === TYPE[k] && x.id !== cur && !S.ban[x.id] && !(who === 'her' && x.id === day[k][0]) && !(who !== 'her' && k === 'b' && (x.sweet || !x.quick)));
    if (!pool.length) return null;
    if (who === 'her') return pool[Math.floor(Math.random() * pool.length)];
    const lim = limits(), sc = new Map(pool.map((x) => [x, violOf(dayTot({ ...day, [k]: [x.id] }), lim) * 100 + Math.random() * 3]));
    return pool.sort((a, b) => sc.get(a) - sc.get(b))[0];
  }
  function replaceDish(di, k, id, who, side) {
    if (TYPE[k] === 'm' && who !== 'her') return replaceMain(di, k, id, side);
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
  // Перекладка недели с памятью: снять чит-мил или вечер зала — и вернётся ровно как было, если между этим ничего не менял
  const LAYOUT_MEMO = new Map();
  const layoutOf = (w) => JSON.stringify({ days: w.days, g: w.g });
  const patOf = (w) => JSON.stringify([w.cheat, S.busy]);
  function relayoutKeep(w, pat0, lay0) {
    const st = LAYOUT_MEMO.get(w.id) || [], top = st[st.length - 1];
    if (top && top.pat === patOf(w) && top.after === layoutOf(w)) {
      const L = JSON.parse(top.before);
      w.days = L.days; w.g = L.g; st.pop(); return true;
    }
    const ok = relayout(w);
    st.push({ pat: pat0, before: lay0, after: layoutOf(w) });
    if (st.length > 12) st.shift();
    LAYOUT_MEMO.set(w.id, st);
    return ok;
  }
  // Вечер зала: готовка всех недель перекладывается так, чтобы в этот вечер не стоять у плиты
  function setBusy(i, on) {
    const u = snapshot('Вернул как было'), pre = S.weeks.map((w) => { if (!Array.isArray(w.g)) w.g = mainGroups(w); return [patOf(w), layoutOf(w)]; });
    S.busy = S.busy.slice(); S.busy[i] = on ? 1 : 0;
    S.weeks.forEach((w, n) => relayoutKeep(w, pre[n][0], pre[n][1]));
    save(); render();
    toast(`${DAYS_F[i]}: ${on ? 'вечером не готовишь' : 'вечер снова свободен'}. Готовку переложил${cookPlan(week()).some(busyEv) ? ', но один раз всё равно выходит в занятый вечер: он подсвечен' : ''}`, u);
  }
  function saveName() { const inp = $('#wname'); const v = inp ? inp.value.trim().slice(0, 40) : ''; renaming = false; if (v) { week().name = v; save(); } render(); }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, [data-close]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.close != null) { closeModal(); return; }
    if (ds.tab) { setTab(ds.tab); return; }
    if (ds.week) { S.cur = +ds.week; renaming = false; save(); render(); return; }
    if (ds.reload != null) { location.reload(); return; }
    if (ds.stockdel) { const w = week(); if (w.stock) delete w.stock[ds.stockdel]; save(); render(); return; }
    if (ds.newweek != null) { const days = newDays(null, { prev: S.weeks[S.weeks.length - 1] }); S.weeks.push({ id: newId(), name: 'Неделя ' + (S.weeks.length + 1), start: addDays(S.weeks[S.weeks.length - 1].start, 7), days, cheat: [0, 0, 0, 0, 0, 0, 0], g: days.g, stock: {} }); S.cur = S.weeks.length - 1; save(); render(); toast('Собрал новую неделю из библиотеки блюд'); return; }
    if (ds.shuffle != null) {
      const u = snapshot('Вернул как было'), w = week(), carry = {}, nx = nextOf(w), hadCross = nx && carryIn(nx).size > 0;
      for (const key of carryIn(w)) carry[key] = w.days[0][key[1]].slice();
      const days = newDays(w.cheat, { prev: prevOf(w), carry, days: w.days });
      w.days = days; w.g = days.g;
      if (hadCross) relayout(nx); // стык со следующей неделей снят: её понедельник готовится сам
      save(); render(); toast('Неделя перемешана', u); return;
    }
    if (ds.wrename != null) { renaming = true; render(); const i = $('#wname'); if (i) { i.focus(); i.select(); } return; }
    if (ds.wsave != null) { saveName(); return; }
    if (ds.wcancel != null) { renaming = false; render(); return; }
    if (ds.delweek != null) { const u = snapshot('Неделя восстановлена'); const n = week().name; S.weeks.splice(S.cur, 1); S.cur = Math.max(0, S.cur - 1); pruneChecked(); save(); saveChecked(); render(); toast('Удалил «' + n + '»', u); return; }
    if (ds.reset != null) { const u = snapshot('Вернул твои недели'); S.weeks = defaults().weeks; S.cur = 0; checked = {}; save(); saveChecked(); render(); toast('Недели сброшены к исходным', u); return; }
    if (ds.open) { const [di, k, who] = ds.open.split(':'); openModal({ di: +di, k, who }); return; }
    if (ds.swap) {
      const [di, k, who] = ds.swap.split(':');
      const main = TYPE[k] === 'm' && who !== 'her';
      const pid = main ? swapMain(+di, k) : (swapSmall(+di, k, who) || {}).id;
      if (!pid) { toast('Заменить не на что: остальные блюда этого раздела не ставлю при перемешивании'); return; }
      const u = snapshot('Вернул как было'), note = replaceDish(+di, k, pid, who); save(); render();
      toast(DAYS[+di] + ', ' + (who === 'her' ? 'её ' : '') + SLOT_GEN[k] + ': ' + DISH[pid].n + note, u); return;
    }
    if (ds.shape) {
      const [wi, di, k, sh] = ds.shape.split(':'), w = S.weeks[+wi], u = snapshot('Вернул как было');
      if (!w) return;
      const nm = DISH[w.days[+di][k][0]].n;
      if (!reshape(w, { di: +di, k }, sh)) { toast('Так эту партию сложить нельзя: блюдо столько не хранится, день занят чит-милом или нет следующей недели'); return; }
      save(); render();
      const e = mainEventAt(w, { di: +di, k });
      toast(sh === 'one' ? `«${nm}» — на один приём, 2 порции. Соседние приёмы перестроил` : `«${nm}» — 4 порции: ${e ? occTxt(e, ' и ') : ''}. Соседние приёмы перестроил`, u); return;
    }
    if (ds.pickvar != null && modal && modal.di != null) {
      const w = week(), i = +ds.pickvar, e = TYPE[modal.k] === 'm' ? eventOf(modal.di, modal.k) : null;
      const targets = e ? e.occ.map((o) => local(e.owner || w, o)) : [{ w, o: { di: modal.di, k: modal.k } }];
      for (const x of targets) { const day = x.w.days[x.o.di], cur = day[x.o.k]; if (varIngOf(cur[0], cur[1])) day[x.o.k] = [cur[0], cur[1], i]; }
      save(); render(); return;
    }
    if (ds.dish) { const d = DISH[ds.dish]; openModal({ id: ds.dish, count: d && d.t === 'm' && d.keeps > 0 ? 2 : 1 }); return; }
    if (ds.cook) { const e = cookPlan(week())[+ds.cook]; if (e) openModal({ di: e.occ[0].di, k: e.occ[0].k, who: e.occ[0].who }); return; }
    if (ds.side && modal) { if (modal.di != null) { week().days[modal.di][modal.k][1] = ds.side; save(); render(); } else { modal.side = ds.side; renderModal(); } return; }
    if (ds.pick && modal) { const her = modal.who === 'her'; const u = snapshot('Вернул как было'), note = replaceDish(modal.di, modal.k, ds.pick, modal.who); render(); toast((her ? 'Ей — «' : 'Заменил на «') + DISH[ds.pick].n + '»' + note, u); return; }
    if (ds.cnt && modal) { modal.count = Math.min(10, Math.max(1, (modal.count || 1) + +ds.cnt)); renderModal(); return; }
    if (ds.place != null && modal) { const di = +$('#pday').value, k = $('#pslot').value; if (cheatOf(week(), di)) { toast(`${DAYS_F[di]} — чит-мил, в этот день ничего не готовим. Сними галочку чит-мила у дня в «Плане» или выбери другой день`); return; } const u = snapshot('Вернул как было'), note = replaceDish(di, k, modal.id, null, modal.side && DISH[modal.id].sides ? modal.side : undefined); save(); closeModal(); render(); toast('Поставил в ' + DAYS[di] + ', ' + SLOT_GEN[k] + note, u); return; }
    if (ds.ban) { const id = ds.ban; if (S.ban[id]) delete S.ban[id]; else { const why = banBlock(S.ban, id); if (why) { toast(why); return; } S.ban[id] = 1; } save(); render(); toast(S.ban[id] ? `«${DISH[id].n}» больше не ставлю при перемешивании` : `«${DISH[id].n}» снова в перемешивании`); return; }
    if (ds.busyday != null) { setBusy(+ds.busyday, !S.busy[+ds.busyday]); return; }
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
      const kIds = Object.keys(P).filter((i) => P[i].where === 'k' && P[i].now > 0), lIds = Object.keys(P).filter((i) => !atHome(P[i]) && (P[i].where === 'l' || P[i].later.length));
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
      const pat = patOf(w), lay = layoutOf(w);
      w.cheat = (w.cheat || [0, 0, 0, 0, 0, 0, 0]).slice(); w.cheat[i] = t.checked ? 1 : 0;
      // обеды и ужины перекладываются вокруг чит-мила, выбранные блюда остаются
      // соседние недели: стык (понедельник) и вечер воскресенья перед следующей неделей
      const pw = i === 0 ? prevOf(w) : null, nw = i === 6 ? nextOf(w) : null, pre = [pw, nw].map((x) => x && (Array.isArray(x.g) || (x.g = mainGroups(x)), [patOf(x), layoutOf(x)]));
      const ok = relayoutKeep(w, pat, lay);
      if (pw && pw.g.some((g) => grpSlots(g).some((o) => o.di > 6))) relayoutKeep(pw, pre[0][0], pre[0][1]);
      if (nw) relayoutKeep(nw, pre[1][0], pre[1][1]);
      save(); render();
      const cc = cookPlan(w).some(busyEv);
      toast(t.checked ? `${DAYS_F[i]} — чит-мил: ничего не готовим, из покупок убрал${ok ? '. Обеды и ужины вокруг переложил, готовка по 4 порции' : ''}${cc ? '. Из-за чит-милов и вечеров зала один раз готовить придётся в занятый вечер: он подсвечен в «Готовке»' : ''}` : `${DAYS_F[i]} снова по плану${ok ? ', обеды и ужины переложил' : ''}`, u); return;
    }
    if (ds.busy != null) { setBusy(+ds.busy, t.checked); return; }
    if (ds.stock) { const [, mul] = stockUnit(ds.stock), v = +t.value; const w = week(); w.stock = w.stock || {}; if (isFinite(v) && v > 0) w.stock[ds.stock] = Math.min(100000, Math.round(v * mul * 100) / 100); else delete w.stock[ds.stock]; save(); render(); return; }
    if (t.id === 'stockadd') { const ing = t.value; if (Object.hasOwn(D.ING, ing)) { const w = week(), [, mul] = stockUnit(ing), p = prodOf(ing); w.stock = w.stock || {}; w.stock[ing] = mul > 1 ? mul : (p.w || 100); save(); render(); const el = document.querySelector(`[data-stock="${ing}"]`); if (el) { el.focus(); el.select(); } } return; }
    if (t.id === 'wstart') { if (okISO(t.value)) { week().start = mondayOf(t.value); save(); } render(); return; }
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
  ensureG();
  render();

  // офлайн-копия сайта (только на GitHub Pages и локально)
  if ('serviceWorker' in navigator && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* без офлайна тоже работаем */ }); });
  }

  if (window.__MENU_TEST_ON__) {
    window.__MENU_TEST__ = {
      get S() { return S; }, set S(v) { S = v; }, get checked() { return checked; }, set checked(v) { checked = v; },
      room, D, DISH, SLOTS, valid, validChecked, defaults, genWeek, rng, limits, dayTot, dayTotHer, macros, macrosHer, lines, rawLines, amt, both,
      plateOf, platePer, plateTxt, cookPlan, mainEvents, carryIn, batchInfo, busyEv, capOf, cookAt, replaceDish, replaceMain, swapMain, swapSmall, reshape, relayout, relayoutKeep, shapeOk, mainGroups, legacyGroups, eaters, portion, genHer, evenings, blockPlans, setSlot, setBusy, uses, purchase, costOf, buy, shopping, qtyTxt, modalData, openModal, closeModal, render, parseGrp, varIngOf, ensureG, get stale() { return stale; }, MY_VERSION,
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
        try { const raw = JSON.parse(str); if (staleCheck(raw)) return; parsed = valid(raw); } catch (e) { parsed = null; }
        if (!parsed) return;
        lastRemote = str; S = parsed; pruneChecked(); ensureG(); ls.set(LS_KEY, str);
        if (modal) pendingRender = true; else render();
      }, () => { clearTimeout(timer); setSync('local'); });
    } catch (e) { setSync('local'); }
  })();
}
