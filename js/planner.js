/* Планировщик партий на 1, 2 и 3 дня (базовый ритм: Вс → Пн–Ср, Ср → Чт–Сб, гарнир на 2 дня) и защита постоянных приёмов. */
window.MENU_PLAN = (function () {
  const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const DAYS_F = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const DAYS_ACC = ['в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу', 'в воскресенье'];
  const DAYS_DAT = ['понедельнику', 'вторнику', 'среде', 'четвергу', 'пятнице', 'субботе', 'воскресенью'];
  const DAYS_GEN = ['понедельника', 'вторника', 'среды', 'четверга', 'пятницы', 'субботы', 'воскресенья'];
  const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const isoD = (iso) => new Date(iso + 'T00:00:00Z');
  const toISO = (d) => d.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = isoD(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
  const mondayOf = (iso) => { const d = isoD(iso); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };
  const okISO = (v) => typeof v === 'string' && ISO_RE.test(v) && !isNaN(isoD(v)) && toISO(isoD(v)) === v;

  // Партия: 1, 2 или 3 приёма (например '0l1l2l', '3d4d5d', '0l1l', '4l4d', '6l6d'). День 7 — понедельник следующей недели.
  const GRP_RE = /^([0-7][ld])([0-7][ld])?([0-7][ld])?(!|\^[0-6])?$/;
  const slotKey = (di, k) => di + k;
  const parseKey = (s) => ({ di: +s[0], k: s[1] });
  function parseGrp(g) {
    const m = typeof g === 'string' && GRP_RE.exec(g);
    if (!m) return null;
    const sl = [m[1], m[2], m[3]].filter(Boolean).map(parseKey);
    return { sl, c: m[4] === '!' ? 'same' : m[4] ? +m[4].slice(1) - 1 : null };
  }
  const grpSlots = (g) => parseGrp(g).sl;
  const grpStr = (sl, c) => sl.map((o) => slotKey(o.di, o.k)).join('') + (c === 'same' ? '!' : c == null ? '' : '^' + (c + 1));

  const SHAPES = [
    ['one', '2 порции'],
    ['ld', 'обед + ужин'],
    ['ll', '2 обеда'],
    ['dd', '2 ужина'],
    ['lll', '3 обеда'],
    ['ddd', '3 ужина']
  ];

  const cookedSides = new Set(['buck', 'pasta', 'potato', 'mash']);

  function create(D, C, getS) {
    const { DELIV, SLOTS, SLOT_GEN, MAIN_CAT, plural } = window.MENU_CALC;
    const { DISH } = C;

    const clone = (o) => JSON.parse(JSON.stringify(o));
    const cheatOf = (w, di) => !!(w && w.cheat && di >= 0 && w.cheat[di]);
    const capOf = (d) => (d.t === 'm' ? Math.min(3, d.keeps > 0 ? d.keeps : 1) : Math.max(1, d.keeps));
    const busyDay = (day) => !!getS().busy[(day + 7) % 7];
    const nextOf = (w) => { if (!w) return null; if ('next' in w) return w.next; const S = getS(); const i = S.weeks.indexOf(w); return i > -1 ? S.weeks[i + 1] || null : null; };
    const prevOf = (w) => { if (!w) return null; if ('prev' in w) return w.prev; const S = getS(); const i = S.weeks.indexOf(w); return i > 0 ? S.weeks[i - 1] : null; };
    const offEve = (w, day) => busyDay(day) || (day >= 0 && cheatOf(w, day));
    const slotAt = (w, o) => (o.di > 6 ? (nextOf(w) ? nextOf(w).days[o.di - 7][o.k] : null) : w.days[o.di][o.k]);
    const sameSl = (a, b) => a.di === b.di && a.k === b.k;
    const slSort = (a, b) => a.di - b.di || (a.k === 'l' ? 0 : 1) - (b.k === 'l' ? 0 : 1);

    function shapeOf(sl) {
      if (!sl || !sl.length) return null;
      if (sl.length === 1) return sl[0].di <= 6 ? 'one' : null;
      if (sl.length === 2) {
        const [a, b] = sl;
        if (a.di > 6) return null;
        if (a.di === b.di && a.k === 'l' && b.k === 'd') return 'ld';
        if (a.k === b.k && b.di === a.di + 1) return a.k === 'l' ? 'll' : 'dd';
        return null;
      }
      if (sl.length === 3) {
        const [a, b, c] = sl;
        if (a.di > 6) return null;
        if (a.k === b.k && b.k === c.k && b.di === a.di + 1 && c.di === b.di + 1) return a.k === 'l' ? 'lll' : 'ddd';
        return null;
      }
      return null;
    }

    function cookAt(d, sl, c) {
      if (!d || d.t !== 'm' || d.quick || sl.length > capOf(d) || !shapeOf(sl)) return null;
      const a = sl[0], last = sl[sl.length - 1].di;
      const sh = shapeOf(sl);
      // Основные блюда утром перед работой не готовим: в день еды допустим только ужин (к ужину).
      const same = a.k === 'd' && last - a.di <= d.keeps ? { cook: a.di, when: 'к ужину' } : null;
      if (c === 'same') return (sh === 'll' || sh === 'lll' || sh === 'ddd') ? null : same;
      if (typeof c === 'number') return c >= DELIV && c < a.di && last - c <= d.keeps ? { cook: c, when: 'вечером' } : null;
      if (d.keeps > 0 && last - (a.di - 1) <= d.keeps) return { cook: a.di - 1, when: 'вечером' };
      return (sh === 'll' || sh === 'lll' || sh === 'ddd') ? null : same;
    }
    const sameCook = (x, y) => !!x && !!y && x.cook === y.cook && x.when === y.when;
    const normC = (d, sl, c) => (c == null || sameCook(cookAt(d, sl, null), cookAt(d, sl, c)) ? null : c);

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

    function carryIn(w) {
      const s = new Set(), p = prevOf(w);
      if (!p || cheatOf(w, 0)) return s;
      for (const e of mainEvents(p, true)) for (const o of e.occ) if (o.di > 6) s.add(slotKey(o.di - 7, o.k));
      return s;
    }

    function mainEvents(w, noCarry) {
      const S = getS(), out = [], seen = new Set(), carry = noCarry ? new Set() : carryIn(w), nx = nextOf(w);
      const skip = (o) => (o.di > 6 ? !nx || cheatOf(nx, o.di - 7) : cheatOf(w, o.di) || carry.has(slotKey(o.di, o.k)));
      const mk = (sl, c) => {
        if (sl.some((o) => seen.has(slotKey(o.di, o.k)))) return false;
        const id = slotAt(w, sl[0])[0], d = DISH[id];
        if (sl.some((o) => slotAt(w, o)[0] !== id)) return false;
        const ck = cookAt(d, sl, c);
        if (!ck) return false;
        sl.forEach((o) => seen.add(slotKey(o.di, o.k)));
        out.push({
          id, ...ck,
          occ: sl.map((o) => {
            const x = slotAt(w, o);
            return { di: o.di, k: o.k, side: x[1], v: x[2], who: S.two[o.k] ? 'both' : 'me' };
          }),
          g: grpStr(sl, normC(d, sl, c))
        });
        return true;
      };
      const one = (o) => mk([o], null) || mk([o], 'same');
      for (const g of groupsOf(w)) {
        const P = parseGrp(g);
        if (!P) continue;
        const sl = P.sl.filter((o) => !skip(o));
        if (!sl.length || mk(sl, P.c)) continue;
        // Если сохранённая партия имела устаревший флаг '!' для обеда — пробуем вечер накануне
        if (P.c === 'same' && mk(sl, null)) continue;
        sl.forEach(one);
      }
      for (let di = 0; di < w.days.length; di++) for (const k of ['l', 'd']) {
        if (!seen.has(slotKey(di, k)) && !skip({ di, k })) one({ di, k });
      }
      return out;
    }

    function cookPlan(w) {
      const ev = mainEvents(w), open = {};
      const mainEves = new Set(ev.filter((e) => e.when !== 'утром').map((e) => e.cook));
      w.days.forEach((day, di) => {
        if (cheatOf(w, di)) return;
        for (const k of ['b', 's', 'e']) for (const x of C.eaters(day, k)) {
          const d = DISH[x.id];
          if (d.quick) continue;
          const occ = { di, k, side: x.side, v: x.v, who: x.who }, cur = open[x.id];
          if (cur && di - cur.cook <= d.keeps && cur.occ.length < capOf(d)) { cur.occ.push(occ); continue; }
          // Вечер накануне занят (зал/чит) — готовим ещё на день раньше, если позволяет срок хранения
          // Готовим вечером накануне; если в пределах срока хранения есть вечер, когда и так готовишь основное, — в него (меньше вечеров у плиты).
          // Занятый (зал/чит) вечер обходим, если есть свободный раньше.
          let ck = di - 1;
          const win = [];
          for (let c = di - 1; c >= DELIV && di - c <= Math.max(1, d.keeps); c--) win.push(c);
          const same = win.find((c) => mainEves.has(c) && !offEve(w, c));
          if (same != null) ck = same;
          else if (offEve(w, ck)) { const f = win.find((c) => !offEve(w, c)); if (f != null) ck = f; }
          ev.push(open[x.id] = { id: x.id, cook: ck, when: 'вечером', occ: [occ] });
        }
      });
      for (const e of ev) e.off = e.when !== 'утром' && (e.cook < 0 ? cheatOf(prevOf(w), 6) : cheatOf(w, e.cook));
      const rank = { 'утром': 0, 'к ужину': 1, 'вечером': 2 };
      return ev.sort((a, b) => a.cook - b.cook || rank[a.when] - rank[b.when]);
    }
    const mainGroups = (w) => mainEvents(w).map((e) => e.g);

    // Партия с разделением гарниров: при 3-дневной партии гарнир варится на 2 дня, а 3-й день выносится отдельно!
    function batchInfo(e) {
      const me = e.occ.filter((o) => o.who !== 'her').length;
      const her = e.occ.filter((o) => o.who !== 'me').length;
      const need = {}, prep = {}, fresh = [], sides = [], sidesNow = [], sidesDay3 = [];
      const is3Day = e.occ.length === 3 && DISH[e.id].t === 'm';
      e.occ.forEach((o, idx) => {
        for (const l of C.rawLines(e.id, o.side, o.v)) {
          const q = C.portion(l, o.who);
          if (!q) continue;
          need[l.ing] = (need[l.ing] || 0) + q;
          if (l.side) {
            const item = { ing: l.ing, q, di: o.di, k: o.k, side: o.side };
            sides.push(item);
            if (is3Day && idx === 2 && cookedSides.has(o.side)) sidesDay3.push(item);
            else sidesNow.push(item);
          } else if (l.fl === 'f') {
            fresh.push({ ing: l.ing, q, di: o.di, k: o.k });
          } else {
            prep[l.ing] = (prep[l.ing] || 0) + q;
          }
        }
      });
      return { me, her, n: me + her, need, prep, fresh, sides, sidesNow, sidesDay3, last: Math.max(...e.occ.map((o) => o.di)) };
    }

    // «Свежие овощи к блюду» с выбранным товаром, который уже есть отдельной строкой (черри), покупаем одной строкой: упаковки не округляются дважды
    function freshTwin() {
      const t = C.prodOf('freshVeg').t;
      return Object.keys(D.ING).find((k) => k !== 'freshVeg' && !D.ING[k].hideQty && C.prodOf(k).t === t) || null;
    }
    function uses(w) {
      const u = {}, twin = D.ING.freshVeg ? freshTwin() : null;
      const add = (ing0, day, q, id, eve) => { const ing = ing0 === 'freshVeg' && twin ? twin : ing0; if (q > 0) (u[ing] = u[ing] || []).push({ day, q, id, eve }); };
      for (const e of cookPlan(w)) {
        const is3Day = e.occ.length === 3 && DISH[e.id].t === 'm';
        e.occ.forEach((o, idx) => {
          for (const l of C.rawLines(e.id, o.side, o.v)) {
            // Свежее к понедельнику следующей недели (di = 7) помним как понедельник: докупить в воскресенье, а не в пятницу
            if (l.fl === 'f') add(l.ing, Math.min(o.di, 7), C.portion(l, o.who), e.id, o.di <= 6 && (o.k === 'd' || o.k === 'e'));
            else if (l.side && is3Day && idx === 2 && cookedSides.has(o.side)) add(l.ing, Math.min(o.di, 6), C.portion(l, o.who), e.id, false);
            else add(l.ing, e.cook, C.portion(l, o.who), e.id, e.when !== 'утром');
          }
        });
      }
      w.days.forEach((day, di) => {
        if (cheatOf(w, di)) return;
        for (const [k] of SLOTS) for (const { id, side, v, who } of C.eaters(day, k)) {
          if (!DISH[id].quick) continue;
          for (const l of C.rawLines(id, side, v)) add(l.ing, di, C.portion(l, who), id, k === 'd' || k === 'e');
        }
      });
      return u;
    }

    function shopping(w) {
      const u = uses(w), need = {};
      for (const ing in u) need[ing] = u[ing].reduce((t, x) => t + x.q, 0);
      return need;
    }
    const purchase = (w) => {
      const tw = D.ING.freshVeg ? freshTwin() : null;
      const ww = tw && w.stock && w.stock.freshVeg ? { ...w, stock: { ...w.stock, [tw]: (w.stock[tw] || 0) + w.stock.freshVeg } } : w;
      return C.purchaseFromUses(ww, uses(w));
    };
    function shopTotal(w) {
      const P = purchase(w);
      let t = 0;
      for (const ing in P) if (C.ingDef(ing).cat !== 'pantry') { const c = C.costOf(P[ing]); t += c.k + c.l; }
      return t;
    }

    const busyEv = (e) => e.when !== 'утром' && (busyDay(e.cook) || !!e.off) && !DISH[e.id].lazy;
    const evenings = (ev) => new Set(ev.filter((e) => e.when !== 'утром').map((e) => e.cook)).size + new Set(ev.filter((e) => e.when === 'утром').map((e) => e.cook)).size;
    const actFor = (d, n) => (d.tag === 'batch' && n > 2 ? Math.round(d.act * (1 + 0.12 * (n - 2))) : d.act);
    const porTxt = (b) => `${b.n} ${plural(b.n, 'порция', 'порции', 'порций')}${b.her && b.me ? ` (${b.me} тебе + ${b.her} ей)` : b.her ? ' (ей)' : ''}`;

    const startOf = (w) => {
      if (w && okISO(w.start)) return w.start;
      const S = getS(), i = S.weeks.indexOf(w);
      return addDays(D.START, 7 * Math.max(0, i));
    };
    const dateOf = (w, di) => isoD(addDays(startOf(w), di));
    const dm = (di, w) => { const d = dateOf(w, di); return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
    const dayName = (di, w) => (di > 6 ? DAYS[di - 7] + ' ' + dm(di, w) : di < 0 ? 'Вс ' + dm(-1, w) : DAYS[di]);
    const dayDat = (i, w) => (i < 0 ? 'воскресенью' : DAYS_DAT[i % 7]) + ' ' + dm(i, w);
    const dayShort = (i) => (i < 0 ? 'Вс' : DAYS[i % 7]);
    const dayAcc = (i, w) => (i < 0 ? 'в воскресенье' : DAYS_ACC[i % 7]) + ' ' + dm(i, w);
    const occTxt = (e, sep, w) => e.occ.map((o) => dayName(o.di, w) + ' ' + SLOT_GEN[o.k]).join(sep || ', ');
    function weekRange(w) {
      const a = dateOf(w, 0), b = dateOf(w, 6);
      return a.getUTCMonth() === b.getUTCMonth()
        ? `${a.getUTCDate()}–${b.getUTCDate()} ${MONTH_GEN[b.getUTCMonth()]}`
        : `${a.getUTCDate()} ${MONTH_GEN[a.getUTCMonth()]} – ${b.getUTCDate()} ${MONTH_GEN[b.getUTCMonth()]}`;
    }

    function shapeSlots(a, shape) {
      if (shape === 'one') return [a];
      if (shape === 'ld') return [{ di: a.di, k: 'l' }, { di: a.di, k: 'd' }];
      if (shape === 'lll') return [{ di: a.di, k: 'l' }, { di: a.di + 1, k: 'l' }, { di: a.di + 2, k: 'l' }];
      if (shape === 'ddd') return [{ di: a.di, k: 'd' }, { di: a.di + 1, k: 'd' }, { di: a.di + 2, k: 'd' }];
      const k = shape === 'll' ? 'l' : 'd';
      return [{ di: a.di, k }, { di: a.di + 1, k }];
    }

    function usedEves(w, except) {
      const s = new Set();
      for (const e of cookPlan(w)) if (e.when !== 'утром' && !e.occ.some((o) => except.some((x) => sameSl(x, o)))) s.add(e.cook);
      return s;
    }

    function chooseCook(w, sl, d, used) {
      const a = sl[0], opts = [], sun = sl.some((o) => o.di === 6);
      const add = (c, cost) => { if (cookAt(d, sl, c)) opts.push([c, cost]); };
      for (const x of [a.di - 1, a.di - 2, a.di - 3]) {
        if (x < DELIV || (sun && x < 5)) continue;
        if (offEve(w, x) && !d.lazy) { if (x === a.di - 1) add(x, 9); continue; }
        add(x, (used && used.has(x) ? 0 : 1) + 0.6 * (a.di - 1 - x));
      }
      add('same', 2 + (a.di < 5 ? 1.5 : 0) + (a.k === 'd' && offEve(w, a.di) && !d.lazy ? 6 : 0));
      opts.sort((x, y) => x[1] - y[1]);
      return opts.length ? opts[0][0] : undefined;
    }

    function shapeOk(w, a, id, shape) {
      const tg = shapeSlots(a, shape), nx = nextOf(w);
      if (tg.some((o) => o.di < 0)) return false;
      if (shape === 'lll' || shape === 'ddd') {
        if (tg.some((o) => o.di > 6 || cheatOf(w, o.di))) return false;
      } else if (!tg.every((o) => (o.di > 6 ? a.di === 6 && nx && !cheatOf(nx, 0) : o.di >= 0 && !cheatOf(w, o.di)))) {
        return false;
      }
      return chooseCook(w, tg, DISH[id], usedEves(w, tg)) !== undefined;
    }

    function fitSlot(val, old) {
      const id = val[0], d = DISH[id];
      if (!d.sides) return [id];
      const sd = d.sides.includes(val[1]) ? val[1] : old && d.sides.includes(old[1]) ? old[1] : d.sides[0];
      const out = [id, sd], vi = C.varIngOf(id, sd);
      const v = Number.isInteger(val[2]) ? val[2] : old && Number.isInteger(old[2]) && C.varIngOf(old[0], old[1]) === vi ? old[2] : undefined;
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

    const limits = () => { const S = getS(); return { cap: S.kcal - 20, low: S.kcal <= 2200 ? S.kcal - 350 : 0, pmin: 110 }; };
    const violOf = (t, lim) => Math.max(0, t.k - lim.cap) * 10 + Math.max(0, lim.low - t.k) * 3 + Math.max(0, lim.pmin - t.p) * 20;

    function dayViol(w, sl, id) {
      const lim = limits(), d = DISH[id];
      let tot = 0;
      for (const di of [...new Set(sl.map((o) => o.di))]) {
        const day = di > 6 ? (nextOf(w) && nextOf(w).days[di - 7]) : w.days[di];
        if (!day) continue;
        const ks = sl.filter((o) => o.di === di).map((o) => o.k), base = C.dayTot(day);
        for (const k of ks) { const m = C.macros(day[k][0], day[k][1], k, 'me', day[k][2]); base.k -= m.k; base.p -= m.p; }
        const sides = d.sides || [undefined];
        let best = Infinity;
        const rec = (i, t) => {
          if (i === ks.length) { best = Math.min(best, violOf(t, lim)); return; }
          for (const sd of sides) { const m = C.macros(id, sd, ks[i]); rec(i + 1, { k: t.k + m.k, p: t.p + m.p }); }
        };
        rec(0, { k: base.k, p: base.p });
        tot += best;
      }
      return tot;
    }

    // Правило 2: автоматически меняем ТОЛЬКО гарнир обедов/ужинов, никогда завтраки, перекусы и десерты!
    function fitSides(w, sl) {
      const lim = limits();
      for (const di of [...new Set(sl.map((o) => o.di))]) {
        const day = di > 6 ? (nextOf(w) && nextOf(w).days[di - 7]) : w.days[di];
        if (!day || violOf(C.dayTot(day), lim) === 0) continue;
        const ks = sl.filter((o) => o.di === di).map((o) => o.k);
        let best = null;
        const rec = (i, pick) => {
          if (i === ks.length) {
            const t = C.dayTot({ ...day, ...pick });
            const sc = violOf(t, lim) * 100 + ks.filter((k) => pick[k][1] !== day[k][1]).length;
            if (!best || sc < best.sc) best = { sc, pick: { ...pick } };
            return;
          }
          const k = ks[i], d = DISH[day[k][0]];
          for (const sd of d.sides || [undefined]) { pick[k] = fitSlot([day[k][0], sd], day[k]); rec(i + 1, pick); }
        };
        rec(0, {});
        if (best) Object.assign(day, best.pick);
      }
    }

    const inWeekN = (w, id) => w.days.reduce((t, d) => t + (d.l[0] === id ? 1 : 0) + (d.d[0] === id ? 1 : 0), 0);
    function pickFor(w, sl, opt) {
      opt = opt || {};
      const S = getS(), used = usedEves(w, sl), R = opt.R || (() => 0.5);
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

    // Новый базовый планировщик: предпочитаем 3-дневные блоки (Пн–Ср, Чт–Сб → Вс и Ср вечером!)
    function blockPlans(w, opt) {
      opt = opt || {};
      const carry = opt.carry || carryIn(w), fixed = opt.fixed || new Set();
      const skipD = (i) => cheatOf(w, i) || fixed.has(i);
      const free = (x) => x >= DELIV && !offEve(w, x);
      const L = (x) => ({ di: x, k: 'l' }), Dn = (x) => ({ di: x, k: 'd' });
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
        // 3-дневная партия (6 порций, Вс → Пн–Ср или Ср → Чт–Сб)
        if (i + 2 < 6 && !skipD(i + 1) && !skipD(i + 2) && free(i - 1)) {
          acc.push({ t: 'P3', s: i, gs: [{ sl: [L(i), L(i + 1), L(i + 2)], c: i - 1 }, { sl: [Dn(i), Dn(i + 1), Dn(i + 2)], c: i - 1 }] });
          rec(i + 3, acc); acc.pop();
        }
        // 2-дневная партия (4 порции); если вечер накануне занят — за 2 дня (подходит ли по сроку, решает cookAt)
        const c2 = free(i - 1) ? i - 1 : free(i - 2) ? i - 2 : null;
        if (i + 1 < 6 && !skipD(i + 1) && c2 != null) {
          acc.push({ t: 'P2', s: i, gs: [{ sl: [L(i), L(i + 1)], c: c2 }, { sl: [Dn(i), Dn(i + 1)], c: c2 }] });
          rec(i + 2, acc); acc.pop();
        }
        // 1 день (обед + ужин) — никогда не ставим на утро; если вечер занят, оставляем ближайший вечер накануне
        // Если вечера накануне заняты (зал/чит), ищем свободный вечер на 2–3 дня раньше (подходит ли он по сроку хранения, решает cookAt)
        const early = [i - 2, i - 3].filter(free);
        const cs = free(i - 1) ? [i - 1] : early.length ? early : [Math.max(DELIV, i - 1)];
        for (const c of cs) { acc.push({ t: 'D1', s: i, gs: [{ sl: [L(i), Dn(i)], c }] }); rec(i + 1, acc); acc.pop(); }
      };
      rec(0, []);
      return res;
    }

    const STD_EVE = new Set([-1, 2, 5]); // Вс (на Пн–Ср), Ср (на Чт–Сб), Сб (на Вс)
    function planCost(pl, old) {
      const eves = new Set();
      let c = 0;
      for (const b of pl) {
        if (b.t === 'P3') c -= 2.2;
        else if (b.t === 'P2') c -= 0.6;
        else if (b.t === 'D1') c += 0.6;
        for (const g of b.gs) {
          const a = g.sl[0];
          if (g.c === 'same') { if (a.k === 'd') eves.add(a.di); else c += 3.0 + (a.di < 5 ? 1.5 : 0); }
          else { eves.add(g.c); c += 0.4 * Math.max(0, a.di - 1 - g.c); } // чем раньше готовка, тем дороже
          if (old && old.has(g.sl.map((o) => slotKey(o.di, o.k)).join(''))) c -= 1.2;
        }
      }
      for (const e of eves) c += STD_EVE.has(e) ? 2.2 : 2.8;
      return c;
    }
    const slKeys = (sl) => sl.map((o) => slotKey(o.di, o.k)).join('');

    function relayout(w) {
      if (!Array.isArray(w.g)) w.g = legacyGroups(w);
      const old = w.g.filter((g) => parseGrp(g)), nx = nextOf(w);
      const cross = old.filter((g) => grpSlots(g).some((o) => o.di > 6));
      let keep = [];
      const fixed = new Set();
      if (cross.length && !cheatOf(w, 6) && nx && !cheatOf(nx, 0) && mainEvents(w).some((e) => e.occ.some((o) => o.di > 6))) {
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
      const carry = carryIn(w);
      // Слоты, которые теперь занимает партия прошлой недели (carry), не считаем своими: иначе её блюдо растащится по неделе
      const live = old.filter((g) => !cross.includes(g) || !fixed.size).map((g) => grpSlots(g).filter((o) => o.di <= 6 && !cheatOf(w, o.di) && !carry.has(slotKey(o.di, o.k)))).filter((sl) => sl.length && !fixed.has(sl[0].di));
      for (let di = 0; di < 7; di++) if (!cheatOf(w, di) && !fixed.has(di)) for (const k of ['l', 'd']) if (!carry.has(di + k) && !live.some((sl) => sl.some((o) => o.di === di && o.k === k))) live.push([{ di, k }]);
      const exact = new Map(live.filter((sl) => gs.some((g) => slKeys(g.sl) === slKeys(sl))).map((sl) => [slKeys(sl), w.days[sl[0].di][sl[0].k].slice()]));
      const queue = live.filter((sl) => !exact.has(slKeys(sl))).sort((x, y) => slSort(x[0], y[0])).map((sl) => w.days[sl[0].di][sl[0].k].slice());
      const ok = (id, g) => { const d = DISH[id], ck = cookAt(d, g.sl, g.c); return !!ck && !(ck.when !== 'утром' && offEve(w, ck.cook) && !d.lazy); };
      const used = [], out = [], assign = [], changed = [];
      for (const g of gs) {
        let dv = exact.get(slKeys(g.sl));
        if (dv && !ok(dv[0], g)) { queue.unshift(dv); dv = null; }
        assign.push([g, dv]);
        if (dv) used.push(dv[0]);
      }
      for (const a of assign) {
        const g = a[0];
        if (!a[1]) {
          const fitQ = (f) => queue.findIndex((x) => ok(x[0], g) && f(x) && dayViol(w, g.sl, x[0]) === 0);
          let i = fitQ((x) => !used.includes(x[0]));
          if (i < 0) { const p = pickFor(w, g.sl, { excl: used, only: (d) => ok(d.id, g) }); if (p && dayViol(w, g.sl, p.id) === 0) { a[1] = [p.id]; i = -2; } }
          if (i === -1) i = fitQ(() => true);
          if (i === -1) i = queue.findIndex((x) => ok(x[0], g) && !used.includes(x[0]));
          if (i === -1) i = queue.findIndex((x) => ok(x[0], g));
          if (i === -2) { /* найдено */ }
          else if (i > -1) a[1] = queue.splice(i, 1)[0];
          else {
            const cur = w.days[g.sl[0].di][g.sl[0].k];
            if (ok(cur[0], g) && !used.includes(cur[0])) a[1] = cur.slice();
            else { g.sl.forEach((o) => putSlot(w, o, cur)); const p = pickFor(w, g.sl, { excl: used, only: (d) => ok(d.id, g) }); a[1] = p ? [p.id] : cur.slice(); }
          }
          used.push(a[1][0]);
        }
        // Блюдо в слоте не поменялось — оставляем его гарнир и вариант как были (в т.ч. свежий гарнир 3-го дня)
        g.sl.forEach((o) => {
          const cur = slotAt(w, o);
          if (cur && cur[0] === a[1][0]) return;
          putSlot(w, o, a[1]); changed.push(o);
        });
        out.push(grpStr(g.sl, normC(DISH[a[1][0]], g.sl, g.c)));
      }
      w.g = keep.concat(out);
      fitSides(w, changed);
      return true;
    }

    function ownerOf(w, di, k) {
      if (di === 0 && carryIn(w).has('0' + k)) return { w: prevOf(w), o: { di: 7, k } };
      return { w, o: { di, k } };
    }
    const mainEventAt = (w, o) => mainEvents(w).find((e) => e.occ.some((x) => sameSl(x, o))) || null;
    function eventOf(w, di, k, who) {
      const own = ownerOf(w, di, k);
      const ev = own.w === w ? cookPlan(w) : mainEvents(own.w);
      const e = ev.find((x) => x.occ.some((o) => o.di === own.o.di && o.k === own.o.k && (!who || o.who === who || o.who === 'both')));
      if (e) e.owner = own.w;
      return e;
    }
    const local = (w, o) => (o.di > 6 ? { w: nextOf(w), o: { di: o.di - 7, k: o.k } } : { w, o });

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
      setGroups(w, aff.flat().concat(tg), []);
      const add = (sl, did) => { const d = DISH[did], c = chooseCook(w, sl, d, usedEves(w, sl)); w.g.push(grpStr(sl, normC(d, sl, c === undefined ? null : c))); };
      add(tg, id);
      const used = new Set(), excl = [id];
      const fits = (g2, x) => !!x && chooseCook(w, g2, DISH[x[0]], usedEves(w, g2)) !== undefined;
      for (const o of orph) {
        if (used.has(o)) continue;
        used.add(o);
        let p = orph.find((x) => !used.has(x) && ((x.k === o.k && x.di === o.di + 1) || (x.di === o.di && o.k === 'l' && x.k === 'd')));
        // Второй слот субботы в следующую неделю не утягиваем: иначе молча меняются обед и ужин её понедельника
        let grp = p ? [o, p] : [o], dv = moved[0];
        if (p && dv && !fits(grp, dv) && fits([o], dv)) grp = [o];
        if (grp.length > 1) used.add(p);
        if (fits(grp, dv)) moved.shift();
        else if (grp.length === 1 && slotAt(w, o)[0] === id && fits([o], slotAt(w, o))) dv = slotAt(w, o).slice(); // осиротевший слот остаётся с тем же блюдом
        else { const pk = pickFor(w, grp, { excl: excl.concat(moved.map((m) => m[0])) }); dv = pk ? [pk.id] : slotAt(w, o).slice(); }
        excl.push(dv[0]);
        grp.forEach((x) => putSlot(w, x, dv));
        add(grp, dv[0]);
      }
      fitSides(w, tg.concat(orph));
      if (wasCross && nx) relayout(nx);
      else if (isCross && nx) dropCarry(nx);
      return true;
    }

    // Слоты понедельника, которые забрала партия прошлой недели, убираем из партий этой недели; остальные блюда не трогаем
    function dropCarry(w) {
      if (!Array.isArray(w.g)) w.g = mainGroups(w);
      const carry = carryIn(w), out = [];
      for (const g of w.g) {
        const P = parseGrp(g);
        if (!P) continue;
        if (!P.sl.some((o) => carry.has(slotKey(o.di, o.k)))) { out.push(g); continue; }
        const rest = P.sl.filter((o) => !carry.has(slotKey(o.di, o.k)));
        if (!rest.length) continue;
        const d = DISH[slotAt(w, rest[0])[0]];
        const was = cookAt(d, P.sl, P.c), c0 = was && was.when === 'вечером' && cookAt(d, rest, was.cook) ? was.cook : null; // готовим в тот же вечер, что и раньше
        if (shapeOf(rest) && rest.every((o) => slotAt(w, o)[0] === d.id) && cookAt(d, rest, c0)) out.push(grpStr(rest, normC(d, rest, c0)));
        else rest.forEach((o) => out.push(grpStr([o], null)));
      }
      w.g = out;
    }

    function splitGroup(w, di, k) {
      const e = mainEventAt(w, { di, k });
      if (!e) return;
      setGroups(w, e.occ, e.occ.map((o) => grpStr([{ di: o.di, k: o.k }], null)));
    }

    const busyC = (w, d, sl, c) => { const ck = cookAt(d, sl, c); return !ck || (ck.when !== 'утром' && offEve(w, ck.cook) && !d.lazy); };
    const slTxt = (o, w) => dayName(o.di, w) + ' ' + SLOT_GEN[o.k];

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
        return `${slTxt(o, w)} объединил с «${dn.n}».`;
      }
      const pk = pickFor(w, [o], { excl, pref: (d) => (d.lazy ? 0 : d.keeps === 0 || d.tag === 'fun' ? 1 : 4) });
      if (!pk) return '';
      putSlot(w, o, [pk.id]);
      setGroups(w, [o], [grpStr([o], normC(DISH[pk.id], [o], pk.c))]);
      return `${slTxt(o, w)} — «${DISH[pk.id].n}» на 2 порции.`;
    }

    // Замена обеда/ужина (НИКОГДА не трогает завтраки, перекусы и десерты)
    function replaceMain(w, di, k, id, side) {
      const own = ownerOf(w, di, k), W = own.w, t = own.o, nd = DISH[id];
      if (!Array.isArray(W.g)) W.g = mainGroups(W);
      const e = mainEventAt(W, t), sl = e ? e.occ.map((o) => ({ di: o.di, k: o.k })) : [t];
      const val = side ? [id, side] : [id];
      const c = chooseCook(W, sl, nd, usedEves(W, sl));
      // Блюдо, которое не хранится (keeps: 0), готовится только к ужину: в обед его не ставим, план не трогаем
      if (c === undefined) { const lt0 = local(W, t); if (!cookAt(nd, [lt0.o], null) && !cookAt(nd, [lt0.o], 'same')) return null; }
      if (c !== undefined) {
        sl.forEach((o) => putSlot(W, o, sameSl(o, t) ? val : [id]));
        setGroups(W, sl, [grpStr(sl, normC(nd, sl, c))]);
        fitSides(W, sl);
        const ne = mainEventAt(W, t);
        return sl.length > 1 && ne ? ` — сразу на ${occTxt(ne, ', ', W)} (${porTxt(batchInfo(ne)).replace(/ \(.*/, '')})` : '';
      }
      setGroups(W, sl, []);
      const lt = local(W, t);
      putSlot(lt.w, lt.o, val);
      const c1 = chooseCook(lt.w, [lt.o], nd, usedEves(lt.w, [lt.o]));
      setGroups(lt.w, [lt.o], [grpStr([lt.o], normC(nd, [lt.o], c1 === undefined ? null : c1))]);
      // Освободившиеся слоты партии: слот, который уже объединили на предыдущем шаге, второй раз не трогаем
      const done = [];
      const notes = sl.filter((o) => !sameSl(o, t)).map((o) => {
        const lo = local(W, o);
        if (done.some((x) => x.w === lo.w && sameSl(x.o, lo.o))) return '';
        const txt = refill(lo.w, lo.o, [id, e ? e.id : '']);
        const ne = lo.w && mainEventAt(lo.w, lo.o);
        if (ne) ne.occ.forEach((x) => done.push({ w: lo.w, o: { di: x.di, k: x.k } }));
        return txt;
      }).filter(Boolean);
      fitSides(W, sl.filter((o) => o.di <= 6));
      return `. «${nd.n}» хранится меньше (${nd.keeps} дн.), поэтому стоит только в ${slTxt(t, W)}. ${notes.join(' ')}`.trim();
    }

    // Генератор недели: базовый ритм — 2 готовки (Вс → Пн–Ср, Ср → Чт–Сб), Вс — рыба/быстрое; завтраки/перекусы постоянные!
    function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const FISH_V = [0, 2, 3, 5, 8], PASTA_V = [0, 1, 2, 3, 6];
    const poolIds = (f) => { const S = getS(); return D.DISHES.filter((d) => f(d) && !S.ban[d.id]).map((d) => d.id); };

    function genWeek(R, cheat, ctx) {
      R = R || Math.random; ctx = ctx || {};
      cheat = Array.from({ length: 7 }, (_, i) => (cheat && cheat[i] ? 1 : 0));
      const carry = ctx.carry || {};
      const pw = { days: null, cheat, prev: ctx.prev || null, next: null };
      const plans = blockPlans(pw, { gen: true, carry: new Set(Object.keys(carry)) });
      const costs = plans.map((pl) => planCost(pl));
      const MAIN = poolIds((d) => d.t === 'm' && !d.quick);
      const EV = ['e_zef', 'e_yog', 'e_kefir'];
      const sideList = (id) => { const d = DISH[id]; return d.sides ? d.sides.filter((x) => x !== 'none') : []; };

      function attempt() {
        let pi = 0, bs = Infinity;
        costs.forEach((c, i) => { const s = c + R() * 2.2; if (s < bs) { bs = s; pi = i; } });
        const pl = plans[pi] || [];
        const L = { ...carry }, groups = [], cnt = {};
        let fishN = 0, prevIds = [];
        for (const b of pl) {
          const here = [];
          for (const g of b.gs) {
            let best = null;
            for (const id of MAIN) {
              const d = DISH[id], ck = cookAt(d, g.sl, g.c);
              if (!ck || (ck.when !== 'утром' && offEve(pw, ck.cook) && !d.lazy)) continue;
              let sc = R() * 2.5;
              if (d.tag === 'batch') sc += 3.2;
              else if (d.tag === 'fish' && !d.lazy) sc += fishN ? 0.1 : 3.8;
              else if (d.tag === 'fun') sc += 0.8;
              // Правило ритма: воскресенье — рыба (или чит-мил)
              if (g.sl.some((o) => o.di === 6)) sc += d.tag === 'fish' ? 6 : -3;
              if (prevIds.includes(id) || here.includes(id)) sc -= 4.5;
              sc -= (cnt[id] || 0) * 2.0;
              if (!best || sc > best.sc) best = { sc, id };
            }
            const id = best ? best.id : MAIN[0], d = DISH[id];
            here.push(id); cnt[id] = (cnt[id] || 0) + 1;
            if (d.tag === 'fish' && !d.lazy) fishN++;
            groups.push({ sl: g.sl, c: g.c, id });
          }
          prevIds = here;
        }
        const f0 = Math.floor(R() * FISH_V.length), p0 = Math.floor(R() * PASTA_V.length);
        let fi = 0, pi2 = 0;
        for (const g of groups) {
          const d = DISH[g.id], sl0 = sideList(g.id);
          let v;
          if (d.pick === 'fish') v = FISH_V[(f0 + fi++) % FISH_V.length];
          const chosenSide = d.sides ? (sl0.length ? sl0[Math.floor(R() * sl0.length)] : d.sides[0]) : undefined;
          g.sl.forEach((o) => { L[slotKey(o.di, o.k)] = [g.id, chosenSide, v]; });
          if (g.sl.some((o) => C.varIngOf(g.id, L[slotKey(o.di, o.k)][1]) === 'pasta')) {
            const pv = PASTA_V[(p0 + pi2++) % PASTA_V.length];
            g.sl.forEach((o) => { const x = L[slotKey(o.di, o.k)]; if (C.varIngOf(x[0], x[1]) === 'pasta') x[2] = pv; });
          }
        }
        const old = ctx.days, filler = MAIN.find((id) => DISH[id].tag === 'batch') || MAIN[0];
        const days = Array.from({ length: 7 }, (_, di) => {
          if (cheat[di] && old && old[di]) return clone(old[di]);
          const mk = (k) => fitSlot(L[slotKey(di, k)] || [filler], null);
          const eDish = EV[di % EV.length];
          // Пересборка недели меняет только обеды и ужины: завтраки, перекус, десерт и её блюда переносим как были
          if (old && old[di]) { const o = clone(old[di]); o.l = mk('l'); o.d = mk('d'); return o; }
          // Постоянные завтраки и перекус по умолчанию!
          return { b: ['b_bowl'], l: mk('l'), s: ['s_apple'], d: mk('d'), e: [eDish], her: { b: ['b_eggs'] } };
        });
        const wTmp = { days, cheat, g: groups.map((x) => grpStr(x.sl, normC(DISH[x.id], x.sl, x.c))), prev: pw.prev, next: null };
        fitSides(wTmp, groups.flatMap((g) => g.sl));
        const lim = limits();
        let bad = 0;
        for (let di = 0; di < 7; di++) if (!cheat[di] && violOf(C.dayTot(days[di]), lim) > 0) bad++;
        const ev = cookPlan(wTmp);
        const busyN = ev.filter(busyEv).length;
        const score = bad * 1000 + busyN * 1000 + evenings(ev) * 5;
        return { days, g: wTmp.g, score, hard: bad + busyN };
      }
      let best = null;
      for (let t = 0; t < 40; t++) {
        const a = attempt();
        if (!best || a.score < best.score) best = a;
        if (best.hard === 0 && t >= 6) break;
      }
      best.days.g = best.g;
      return best.days;
    }

    // Точечные подсказки под остатки дома (правило 2: только обед/ужин)
    function suggestForStock(w, ing) {
      const S = getS(), base = C.ingDef(ing).base || ing;
      return D.DISHES.filter((d) => d.t === 'm' && !d.quick && d.keeps > 0 && !S.ban[d.id] && d.ing.some(([i]) => i === base)).slice(0, 4);
    }

    // Точечные подсказки «нет в наличии в магазине»
    function suggestOutOfStock(w, ing) {
      const S = getS(), base = C.ingDef(ing).base || ing;
      const evs = mainEvents(w).filter((e) => e.occ.some((o) => C.rawLines(e.id, o.side, o.v).some((l) => C.ingDef(l.ing).base === base || l.ing === ing || l.ing === base)));
      // Для варианта рыбы/макарон (fish_8) текущий товар — сам вариант, а не общий выбор по умолчанию
      const curI = C.ingDef(ing).vi != null ? C.ingDef(ing).vi : C.prodIdx(base);
      const prAlts = D.ING[base] && D.ING[base].pr.length > 1 ? D.ING[base].pr.map((p, i) => ({ idx: i, p })).filter((x) => x.idx !== curI) : [];
      const dishAlts = D.DISHES.filter((d) => d.t === 'm' && !d.quick && d.keeps > 0 && !S.ban[d.id] && !d.ing.some(([i]) => i === base)).slice(0, 4);
      return { events: evs, prAlts, dishAlts };
    }

    return {
      clone, cheatOf, capOf, busyDay, nextOf, prevOf, offEve, slotAt, sameSl, shapeOf, cookAt, normC,
      legacyGroups, groupsOf, carryIn, mainEvents, cookPlan, mainGroups, batchInfo, uses, shopping, purchase, shopTotal,
      busyEv, evenings, actFor, porTxt, startOf, dateOf, dm, dayName, dayDat, dayShort, dayAcc, occTxt, weekRange,
      shapeSlots, usedEves, chooseCook, shapeOk, fitSlot, putSlot, setGroups, limits, violOf, dayViol, fitSides, pickFor,
      blockPlans, planCost, relayout, ownerOf, mainEventAt, eventOf, local, reshape, splitGroup, replaceMain,
      rng, genWeek, suggestForStock, suggestOutOfStock
    };
  }

  return { DAYS, DAYS_F, DAYS_ACC, DAYS_DAT, DAYS_GEN, MONTH_GEN, ISO_RE, isoD, toISO, addDays, mondayOf, okISO, GRP_RE, slotKey, parseKey, parseGrp, grpSlots, grpStr, SHAPES, cookedSides, create };
})();
