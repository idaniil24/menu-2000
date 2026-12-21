/* Расчёты порций, КБЖУ, готового веса на тарелке (Способ 1 + опциональный вес кастрюли) и покупок. */
window.MENU_CALC = (function () {
  const SID = 140299;
  const SHOP = 'https://web.kuper.ru/perekrestok?sid=' + SID;
  const searchUrl = (q) => 'https://web.kuper.ru/perekrestok/search?sid=' + SID + '&q=' + encodeURIComponent(q);
  const prodUrl = (p) => (p && p.slug ? 'https://web.kuper.ru/product/' + p.slug + '?sid=' + SID : searchUrl((p && (p.sq || p.t)) || ''));
  const lentaUrl = (q) => 'https://lenta.com/search/?searchText=' + encodeURIComponent(q);

  const WHERE = { k: 'Купер', l: 'Лента' };
  const SLOTS = [['b', 'Завтрак'], ['l', 'Обед'], ['s', 'Перекус'], ['d', 'Ужин'], ['e', 'Вечер']];
  const SLOT_N = Object.fromEntries(SLOTS);
  const SLOT_GEN = { b: 'завтрак', l: 'обед', s: 'перекус', d: 'ужин', e: 'десерт' };
  const TYPE = { b: 'b', l: 'm', s: 's', d: 'm', e: 'e' };
  const TYPE_N = { b: 'Завтраки', m: 'Обеды и ужины', s: 'Перекусы', e: 'Вечерний десерт' };
  const SPLIT_K = ['b', 'e'];
  const VAR_ING = ['fish', 'pasta'];
  const MAIN_CAT = { meat: 3, fish: 3, dairy: 2 };
  const DELIV = -1; // продукты приезжают в воскресенье перед неделей

  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
  const dec = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');

  function create(D, getS) {
    const DISH = Object.fromEntries(D.DISHES.map((d) => [d.id, d]));
    const DEF_PROD = D.DEFAULT_PROD || {};
    const ING_MAP = { ...D.ING };
    for (const base of VAR_ING) {
      const I = D.ING[base];
      I.pr.forEach((p, i) => {
        const key = base + '_' + i;
        ING_MAP[key] = { ...I, n: I.choose + ': ' + (p.sn || p.t).toLowerCase(), pr: [p], base, vi: i, choose: undefined, vchoose: I.choose };
      });
    }

    const ingDef = (ing) => ING_MAP[ing] || D.ING[ing];
    const prodIdx = (ing) => {
      const S = getS(), I = ingDef(ing);
      if (I && I.base != null) return 0;
      if (S.prod && Object.hasOwn(S.prod, ing)) {
        const i = S.prod[ing];
        if (Number.isInteger(i) && i >= 0 && i < I.pr.length) return i;
      }
      const d = DEF_PROD[ing];
      return Number.isInteger(d) && d >= 0 && d < I.pr.length ? d : 0;
    };
    const prodOf = (ing) => { const I = ingDef(ing); return I.pr[prodIdx(ing)] || I.pr[0]; };
    const nut = (ing) => { const p = prodOf(ing); return p.k != null ? p : ingDef(ing); };
    const fbOf = (ing) => { const p = prodOf(ing); return p.k != null && p.fb != null ? p.fb : (ingDef(ing).fb || 0); };

    function varIngOf(id, side) {
      const d = DISH[id]; if (!d) return null;
      const ings = d.ing.map((x) => x[0]).concat(d.sides && side && D.SIDES[side] ? D.SIDES[side].ing.map((x) => x[0]) : []);
      return VAR_ING.find((b) => ings.includes(b)) || null;
    }
    const varIdx = (base, v) => {
      const I = D.ING[base];
      if (Number.isInteger(v) && v >= 0 && v < I.pr.length) return v;
      return prodIdx(base);
    };
    const ingV = (ing, v) => (VAR_ING.includes(ing) ? ing + '_' + varIdx(ing, v) : ing);

    function rawLines(id, side, v) {
      const d = DISH[id];
      if (!d) return [];
      const out = d.ing.map(([ing, q, fl]) => ({ ing: ingV(ing, v), q, fl: fl || (D.ING[ing].fresh ? 'f' : ''), side: false }));
      const sd = d.sides && side && D.SIDES[side];
      if (sd) for (const [ing, q] of sd.ing) out.push({ ing: ingV(ing, v), q, fl: sd.fresh || D.ING[ing].fresh ? 'f' : '', side: true });
      return out;
    }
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

    function amt(l, who, two) {
      if (who === 'both') return amt(l, 'me', two) + amt(l, 'her', two);
      const S = getS();
      if (who === 'her' && !two) return 0;
      const I = ingDef(l.ing), p = prodOf(l.ing);
      if (I.share) { const sh = p.share || I.share; return l.q * p.w * (two ? sh[who === 'her' ? 1 : 0] : 0.5); }
      if (I.whole) return l.q * (I.u === 'pcs' ? 1 : I.jar ? p.w : (p.pcw || I.pcw || 1));
      if (l.fl === 'e') return who === 'her' ? Math.max(1, Math.floor(l.q * S.her + 1e-9)) : l.q;
      return l.q * (p.pq || 1) * (who === 'her' ? S.her : 1);
    }
    const both = (l, two) => amt(l, 'me', two) + amt(l, 'her', two);

    function portion(l, who) {
      if (who === 'both') return both(l, true);
      if (who === 'me' || ingDef(l.ing).share) return amt(l, 'me', false);
      return amt(l, 'her', true);
    }

    const Z = () => ({ k: 0, p: 0, f: 0, c: 0, fb: 0 });
    function addNut(t, ing, a) {
      const I = ingDef(ing), n = nut(ing), m = I.u === 'pcs' ? a : a / 100;
      t.k += n.k * m; t.p += n.p * m; t.f += n.f * m; t.c += n.c * m; t.fb += fbOf(ing) * m;
      return t;
    }

    const anyTwo = () => { const S = getS(); return SLOTS.some(([k]) => S.two[k]); };
    const twoFor = (k) => (k ? !!getS().two[k] : anyTwo());
    function macros(id, side, k, who, v) {
      const two = twoFor(k), t = Z();
      // 'both' — сумма двух порций (тебе + ей)
      for (const l of lines(id, side, v)) addNut(t, l.ing, who === 'both' ? both(l, two) : amt(l, who || 'me', two));
      return t;
    }
    const macrosHer = (id, side, k, v) => macros(id, side, k, 'her', v);

    const herShown = (k) => { const S = getS(); return SPLIT_K.includes(k) && !!S.split[k] && !!S.two[k]; };
    const herPick = (day, k) => (day.her && day.her[k]) || day[k];
    const herDish = (day, k) => {
      const S = getS();
      return S.split[k] && S.two[k] && day.her && day.her[k] && day.her[k][0] !== day[k][0] ? day.her[k] : null;
    };
    function eaters(day, k) {
      const S = getS();
      const me = { id: day[k][0], side: day[k][1], v: day[k][2] };
      if (!S.two[k]) return [{ ...me, who: 'me' }];
      const h = herDish(day, k);
      return h ? [{ ...me, who: 'me' }, { id: h[0], side: h[1], v: h[2], who: 'her' }] : [{ ...me, who: 'both' }];
    }

    function dayTot(day) {
      const t = Z();
      for (const [k] of SLOTS) {
        const m = macros(day[k][0], day[k][1], k, 'me', day[k][2]);
        for (const x in t) t[x] += m[x];
      }
      return t;
    }
    function dayTotHer(day) {
      const S = getS(), t = Z();
      for (const [k] of SLOTS) if (S.two[k]) {
        const h = herDish(day, k) || day[k], m = macrosHer(h[0], h[1], k, h[2]);
        for (const x in t) t[x] += m[x];
      }
      return t;
    }

    function massTxt(q, u) {
      if (u === 'ml') return q >= 1000 ? dec(q / 1000) + ' л' : fmt(q >= 50 ? Math.round(q / 10) * 10 : q) + ' мл';
      if (q >= 1000) return dec(q / 1000) + ' кг';
      return fmt(q >= 50 ? Math.round(q / 5) * 5 : Math.max(1, q)) + ' г';
    }
    const PIECE = { sweetYog: ['баночка', 'баночки', 'баночек'], lavash: ['лист', 'листа', 'листов'], bun: ['булочка', 'булочки', 'булочек'], zefir: ['шт.', 'шт.', 'шт.'] };
    function qtyTxt(ing, q) {
      const I = ingDef(ing);
      if (I.hideQty) return 'по вкусу';
      if (I.cup) { const n = Math.max(1, Math.round(q)); return n + ' ' + plural(n, 'чашка', 'чашки', 'чашек'); }
      if (I.whole && I.u !== 'pcs') {
        const p = prodOf(ing), pw = I.jar ? p.w : (p.pcw || I.pcw), n = q / pw;
        if (n >= 0.99 && Math.abs(n - Math.round(n)) < 0.02) {
          const r = Math.round(n), w = PIECE[I.base || ing] || ['шт.', 'шт.', 'шт.'];
          return `${r} ${plural(r, w[0], w[1], w[2])} (${massTxt(q, I.u)})`;
        }
      }
      if (I.u === 'pcs') {
        const r = Math.max(0.25, Math.round(q * 4) / 4);
        return (r < 1 ? { 0.25: '¼', 0.5: '½', 0.75: '¾' }[r] : Math.round(q)) + ' шт.';
      }
      if (ing === 'garlic') return Math.max(1, Math.round(q / 5)) + ' зубч.';
      if (I.spoon && q < I.spoon[0] * 6) {
        const n = Math.max(0.5, Math.round((q / I.spoon[0]) * 2) / 2);
        return dec(n) + ' ' + I.spoon[1];
      }
      return massTxt(q, I.u);
    }

    const gTxt = (g) => '~' + fmt(Math.max(5, Math.round(g / 5) * 5)) + ' г';
    const gExact = (g) => fmt(Math.max(1, Math.round(g))) + ' г';

    // Готовый вес компонентов (совместимый со старым форматом)
    function plateOf(id, side, v, qf) {
      const P = D.PLATE || {}, out = [];
      const add = (comps, ls, scale) => {
        for (const [n, y, extra] of comps || []) {
          let g = 0, any = false;
          for (const l of ls) {
            const I = ingDef(l.ing), f = y[I.base || l.ing];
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
      const scale = (ls) => { const l = ls[0], r = l && l.q ? qf(l) / l.q : 1; return ingDef(l.ing).u === 'pcs' ? 1 : r; };
      add(P[id], raw.filter((l) => !l.side), scale);
      if (side && side !== 'none') add(P.sides && P.sides[side], raw.filter((l) => l.side), scale);
      return out;
    }
    const platePer = (id, side, v, who, two) => plateOf(id, side, v, (l) => amt(l, who, two));

    // Расширенный расчёт для Способа 1 (+ опциональный фактический вес кастрюли actualMap: { 'котлеты': 800 })
    // Возвращает массив { n, meG, herG, expectedMeG, meK, herK, meP, herP, kcal100, isSide }
    // sideFactor — сколько «порций-долей» гарнира варится в этой кастрюле (гарнир в 3-дневной партии варят на 2 дня, в обед+ужин гарниры могут быть разные)
    function plateDetails(id, side, v, two, sumFactor, actualMap, sideFactor) {
      const P = D.PLATE || {}, out = [];
      const raw = rawLines(id, side, v);
      const ratioMe = sumFactor ? 1 / sumFactor : 1;
      const ratioHer = sumFactor ? (getS().her / sumFactor) : getS().her;
      const add = (comps, ls, isSide) => {
        const fac = isSide && sideFactor != null ? sideFactor : sumFactor;
        for (const [n, y, extra] of comps || []) {
          let gMe = 0, gHer = 0, any = false, allF = true;
          const nutMe = Z(), nutHer = Z();
          for (const l of ls) {
            const I = ingDef(l.ing), f = y[I.base || l.ing];
            if (f == null) continue;
            const aMe = amt(l, 'me', two);
            const aHer = two ? amt(l, 'her', true) : 0;
            if (!aMe && !aHer) continue;
            any = true;
            if (l.fl !== 'f') allF = false;
            gMe += aMe * (I.u === 'pcs' ? (I.gw || 0) : 1) * f;
            gHer += aHer * (I.u === 'pcs' ? (I.gw || 0) : 1) * f;
            addNut(nutMe, l.ing, aMe);
            addNut(nutHer, l.ing, aHer);
          }
          if (!any) continue;
          if (extra) { gMe += extra; gHer += extra * (two ? getS().her : 0); }
          const expectedTotal = gMe + gHer;
          const actual = actualMap && actualMap[n] > 0 ? actualMap[n] : null;
          let finalMeG = gMe, finalHerG = gHer;
          if (actual) {
            // если указан фактический вес партии, делим ровно по долям (не меняя ккал порции!)
            const denom = fac || (two ? 1 + getS().her : 1);
            finalMeG = actual / denom;
            finalHerG = two ? finalMeG * getS().her : 0;
          }
          const kcal100 = finalMeG > 0 ? Math.round((nutMe.k / finalMeG) * 100) : 0;
          const exist = out.find((o) => o.n === n);
          if (exist) {
            exist.meG += finalMeG; exist.herG += finalHerG;
            exist.meK += nutMe.k; exist.herK += nutHer.k;
            exist.meP += nutMe.p; exist.herP += nutHer.p;
            exist.kcal100 = exist.meG > 0 ? Math.round((exist.meK / exist.meG) * 100) : 0;
          } else {
            out.push({
              n,
              meG: finalMeG,
              herG: finalHerG,
              expectedTotalG: fac ? (expectedTotal / (two ? 1 + getS().her : 1)) * fac : expectedTotal,
              expectedMeG: gMe,
              meK: nutMe.k,
              herK: nutHer.k,
              meP: nutMe.p,
              herP: nutHer.p,
              kcal100,
              isSide,
              fresh: allF // свежее к столу: в кастрюлю не входит
            });
          }
        }
      };
      add(P[id], raw.filter((l) => !l.side), false);
      if (side && side !== 'none') add(P.sides && P.sides[side], raw.filter((l) => l.side), true);
      void ratioMe; void ratioHer;
      return out;
    }

    function plateTxt(me, her) {
      return me.map((x) => { const h = her && her.find((y) => y.n === x.n); return `${x.n} ${gTxt(x.g)}${h ? ` (ей ${gTxt(h.g).replace(' г', '')})` : ''}`; }).join(' · ');
    }

    // Компактные граммы/штуки для быстрых приёмов (Завтрак, Перекус, Вечер)
    function quickLines(id, side, v, who, two) {
      return lines(id, side, v)
        .filter((l) => !ingDef(l.ing).hideQty)
        .map((l) => ({ ing: l.ing, name: shortIngName(l.ing), txt: qtyTxt(l.ing, amt(l, who, two)) }));
    }
    function shortIngName(ing) {
      const I = ingDef(ing), p = prodOf(ing);
      if (ing === 'sweetYog' && p.sn) return p.sn;
      if (ing === 'apple' && p.sn === 'Груша') return 'Груша Конференция';
      if (ing === 'bread' && /Ржаной край/i.test(p.t)) return 'Хлеб «Ржаной край»';
      return I.n.replace(/\s*\(.*\)/, '');
    }

    const ingName = (ing) => {
      const I = ingDef(ing), p = prodOf(ing);
      if (!I.choose || !p.sn) return I.n;
      return I.choose === 'Вариант' || I.choose === 'Начинка' ? p.sn : I.choose + ': ' + p.sn.toLowerCase();
    };

    const lifeOf = (ing) => { const I = ingDef(ing), p = prodOf(ing); return p.frozen ? 0 : (p.life || I.life || 0); };
    const stockTol = (ing, need) => (ingDef(ing).u === 'pcs' ? 0.99 : Math.max(25, need * 0.04));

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

    function purchaseFromUses(w, U) {
      const S = getS(), res = {}, st = (w && w.stock) || {};
      for (const ing in U) {
        const I = ingDef(ing), full = U[ing], life = lifeOf(ing);
        const need = full.reduce((t, x) => t + x.q, 0);
        let left = st[ing] || 0, home = 0;
        const homeL = [];
        let list = full.slice().sort((a, b) => a.day - b.day).map((x) => {
          const take = Math.min(left, x.q);
          left -= take; home += take;
          if (take > 0) homeL.push({ ...x, q: take });
          return { ...x, q: x.q - take };
        }).filter((x) => x.q > 1e-6);
        const rest = list.reduce((t, x) => t + x.q, 0);
        const short = rest > 0 && home > 0 && rest <= stockTol(ing, need) ? rest : 0;
        if (short) { list = []; home = need; }
        const lateL = I.cat !== 'pantry' && life ? list.filter((x) => x.day - DELIV > life) : [];
        const r = { ing, need, first: Math.min(...full.map((x) => x.day)), list: full, freezeL: [], later: [], now: need - home, auto: false, lateWarn: false, home, homeL, stock: st[ing] || 0, short };
        const ex = S.where[ing];
        r.where = ex || 'k';
        if (lateL.length && I.freeze) {
          r.freezeL = lateL;
        } else if (lateL.length && ex === 'k') {
          // Пользователь явно перенёс товар в Купер — держим весь объём в воскресном заказе и предупреждаем про срок
          r.lateWarn = true;
          r.now = need - home;
        } else if (lateL.length) {
          const late = lateL.reduce((t, x) => t + x.q, 0);
          r.later = chain(lateL, life);
          r.now = need - home - late;
          if (r.now < 1e-6) { r.now = 0; if (!ex) { r.where = 'l'; r.auto = true; } }
        }
        if (r.where === 'l' && I.cat !== 'pantry' && life && life <= 4 && r.now > 0 && !r.freezeL.length) {
          r.later = chain(list, life); r.now = 0;
        }
        if (r.now < 1e-6) r.now = 0;
        res[ing] = r;
      }
      return res;
    }

    const atHome = (r) => r.home > 0 && r.now <= 0 && !r.later.length;

    function buy(ing, qty) {
      const I = ingDef(ing), p = prodOf(ing);
      if (!(qty > 1e-9)) return { txt: '—', cost: 0, packs: 0, q: 0 };
      if (p.kg) {
        const g = Math.max(qty, I.min || 0);
        return { txt: '≈ ' + massTxt(g, 'g'), cost: (g / 1000) * p.price, packs: 0, q: g };
      }
      const tol = I.u === 'pcs' ? 0 : 5;
      const packs = Math.max(1, Math.ceil((qty - tol) / p.w - 1e-9));
      return { txt: packs + ' уп.', cost: packs * p.price, packs, q: packs * p.w };
    }

    function costOf(r) {
      const nowB = buy(r.ing, r.now);
      const lat = r.later.map((x) => buy(r.ing, x.q));
      const latCost = lat.reduce((t, b) => t + b.cost, 0);
      const latPacks = lat.reduce((t, b) => t + b.packs, 0);
      const latQ = lat.reduce((t, b) => t + b.q, 0);
      const k = r.where === 'k' ? nowB.cost : 0;
      const l = (r.where === 'l' ? nowB.cost : 0) + latCost;
      const lPacks = (r.where === 'l' ? nowB.packs : 0) + latPacks;
      const lQ = (r.where === 'l' ? nowB.q : 0) + latQ;
      const kg = !!prodOf(r.ing).kg;
      const kTxt = r.where === 'k' && r.now > 0 ? nowB.txt : '—';
      const lTxt = lQ > 0 ? (kg ? '≈ ' + massTxt(lQ, 'g') : lPacks + ' уп.') : '—';
      return { nowB, lat, k, l, packs: nowB.packs + latPacks, bought: nowB.q + latQ, kg, kTxt, lTxt, lPacks, lQ };
    }

    const lineW = (ing, q) => { const I = ingDef(ing); return I.u === 'pcs' ? q * 50 : I.whole ? q * (I.pcw || 100) : q; };
    const mainOf = (d) => d.ing.filter(([i]) => ingDef(i).cat !== 'pantry').sort((x, y) => (MAIN_CAT[ingDef(y[0]).cat] || 0) - (MAIN_CAT[ingDef(x[0]).cat] || 0) || lineW(y[0], y[1]) - lineW(x[0], x[1]))[0][0];

    function leftover(r, need, wk) {
      const S = getS(), ing = r.ing, I = ingDef(ing), p = prodOf(ing);
      if (I.cat === 'pantry' || p.kg || !p.w || !(I.life || I.freeze) || p.frozen) return null;
      const left = costOf(r).bought - (r.need - (r.home || 0));
      if (left < Math.max(p.w * 0.2, I.u === 'pcs' ? 2 : 60)) return null;
      const inWeek = new Set(wk.days.flatMap((d) => SLOTS.map(([k]) => d[k][0])));
      const fits = (d) => d.ing.every(([i]) => ingV(i) === ing || !MAIN_CAT[ingDef(i).cat] || need[ingV(i)]);
      const cands = D.DISHES.filter((d) => !S.ban[d.id] && mainOf(d) === (I.base || ing) && fits(d)).sort((a, b) => (inWeek.has(b.id) ? 1 : 0) - (inWeek.has(a.id) ? 1 : 0));
      let tip = '';
      for (const d of cands) {
        const k = d.t === 'm' ? 'd' : d.t, two = !!S.two[k];
        const per = rawLines(d.id, undefined, I.vi).filter((l) => l.ing === ing).reduce((t, l) => t + both(l, two), 0);
        const meals = per ? Math.floor(left / per) : 0;
        if (meals >= 1 && d.t === 'm') { tip = `хватит ещё на ${meals} ${plural(meals, 'приём', 'приёма', 'приёмов')} «${d.n}»${two ? ' на двоих' : ''}: поставь в план или заморозь`; break; }
        if (meals >= 1) { tip = `хватит ещё на ${meals} ${plural(meals, 'раз', 'раза', 'раз')} «${d.n}»`; break; }
      }
      if (!tip) tip = I.cat === 'meat' || I.cat === 'fish' ? 'заморозь до следующей недели' : I.freeze ? 'заморозь, пригодится на следующей неделе' : 'доешь в перекус или добавь в завтрак';
      return { left, txt: qtyTxt(ing, left), tip };
    }

    const pickOf = (id, v) => { const d = DISH[id]; return d && d.pick ? prodOf(ingV(d.pick, v)) : null; };
    const buyTxt = (ing, q) => { const b = buy(ing, q); return b.packs ? `${b.packs} уп. (${ingDef(ing).u === 'pcs' ? b.q + ' шт.' : massTxt(b.q, ingDef(ing).u)})` : b.txt; };
    const kc = (id, side, k, v) => fmt(macros(id, side, k, 'me', v).k);

    return {
      D, DISH, ING_MAP, ingDef, prodIdx, prodOf, nut, fbOf, varIngOf, varIdx, ingV,
      rawLines, lines, amt, both, portion, Z, addNut, anyTwo, twoFor, macros, macrosHer,
      herShown, herPick, herDish, eaters, dayTot, dayTotHer,
      massTxt, qtyTxt, gTxt, gExact, plateOf, platePer, plateDetails, plateTxt, quickLines, shortIngName, ingName,
      lifeOf, stockTol, purchaseFromUses, atHome, buy, costOf, mainOf, leftover, pickOf, buyTxt, kc
    };
  }

  return { SID, SHOP, prodUrl, searchUrl, lentaUrl, WHERE, SLOTS, SLOT_N, SLOT_GEN, TYPE, TYPE_N, SPLIT_K, VAR_ING, MAIN_CAT, DELIV, plural, fmt, dec, create };
})();
