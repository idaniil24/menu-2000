// Проверка логики меню: node --test tests/ (нужен jsdom, см. tests/README.md)
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, dump } = require('./harness.js');

const WEEKS = +(process.env.MENU_WEEKS || 1000);
const CONFIGS = [];
for (const kcal of [2000, 1800]) for (const busy of [[0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 1, 0, 0, 0], [1, 0, 1, 0, 1, 0, 0]]) for (const cheat of [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 1]]) CONFIGS.push({ kcal, busy, cheat });
// объекты из jsdom живут в другом realm: сравниваем через JSON
const same = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, msg);
const ALL = (T) => T.SLOTS.map(([k]) => k);
const J = (x) => JSON.stringify(x);
const NO = [0, 0, 0, 0, 0, 0, 0];

// Проверки одной недели; возвращает клетчатку по дням
// manualB — его завтраки выбраны вручную (неделя 2: творог с йогуртом), проверку «быстрый несладкий» пропускаю
function checkWeek(T, days, tag, cheat, g, manualB) {
  cheat = cheat || NO;
  // неделя 2 — его выбор блюд: потолок без запаса в 20 ккал
  const lim = { ...T.limits(), ...(manualB ? { cap: T.S.kcal } : {}) }, w = { days, cheat, g: g || days.g };
  const fb = [];
  days.forEach((d, di) => {
    if (cheat[di]) return;
    const t = T.dayTot(d);
    assert.ok(t.k <= lim.cap + 1e-6, `${tag} день ${di}: ${t.k.toFixed(0)} ккал выше потолка ${lim.cap}`);
    assert.ok(t.k >= lim.low - 1e-6, `${tag} день ${di}: ${t.k.toFixed(0)} ккал ниже ${lim.low}`);
    assert.ok(t.p >= 110 - 1e-6, `${tag} день ${di}: белка ${t.p.toFixed(0)} г`);
    const b = T.DISH[d.b[0]];
    if (!manualB) assert.ok(b.quick && !b.sweet, `${tag} день ${di}: ему завтрак ${d.b[0]} — не быстрый несладкий`);
    if (di && !cheat[di - 1] && !manualB) assert.notEqual(d.s[0], days[di - 1].s[0], `${tag} день ${di}: перекус повторяет вчерашний`);
    fb.push(t.fb);
  });
  const ev = T.cookPlan(w), covered = new Set();
  for (const e of ev) {
    const d = T.DISH[e.id], last = Math.max(...e.occ.map((o) => o.di));
    assert.ok(e.occ.length <= T.capOf(d), `${tag}: партия ${e.id} на ${e.occ.length} приёма`);
    assert.ok(last - e.cook <= Math.max(d.keeps, 0), `${tag}: ${e.id} хранится дольше ${d.keeps} дн.`);
    assert.ok(!T.busyEv(e), `${tag}: готовка ${e.id} в занятый вечер (день ${e.cook})`);
    assert.ok(!e.occ.some((o) => cheat[o.di]), `${tag}: ${e.id} готовится на день чит-мила`);
    if (e.occ.some((o) => o.di === 6)) assert.ok(e.cook >= 5, `${tag}: воскресенье готовится раньше субботы (${e.id}, день ${e.cook})`);
    if (d.t === 'm') {
      assert.ok(e.occ.length <= 2, `${tag}: ${e.id} больше 2 приёмов`);
      if (!cheat.some(Boolean)) assert.ok(!(e.when === 'утром' && e.cook < 5), `${tag}: в будни готовка днём (${e.id})`);
      e.occ.forEach((o) => covered.add(o.di + o.k));
    }
  }
  days.forEach((d, di) => { if (!cheat[di]) for (const k of ['l', 'd']) assert.ok(covered.has(di + k), `${tag}: ${di}${k} без готовки`); });
  return fb;
}

test('стартовые недели проходят все проверки: Вс, Вт, Чт, Сб — у плиты, каждая партия на 4 порции', () => {
  const { T } = boot();
  T.S.weeks.forEach((wk, i) => {
    // неделя 2 считается с его товарами: мексиканская смесь и Epica (их ставит миграция)
    if (i === 1) { T.S.prod.vegmix = 3; T.S.prod.sweetYog = 1; }
    assert.ok(Array.isArray(wk.g) && wk.g.length, 'партии записаны явно');
    const fb = checkWeek(T, wk.days, 'неделя ' + (i + 1), wk.cheat, wk.g, i === 1);
    const avg = fb.reduce((a, b) => a + b, 0) / fb.length; // без дней чит-мила
    // неделя 2 — блюда выбрал Daniil (запеканка, гречка по-купечески без гарнира): клетчатки чуть меньше
    assert.ok(avg >= (i === 1 ? 22 : 24), `клетчатка в среднем ${avg.toFixed(1)} г`);
    assert.ok(Math.min(...fb) >= 15, `день с клетчаткой ${Math.min(...fb).toFixed(1)} г`);
    const ev = T.cookPlan(wk);
    // неделя 2 собрана из остатков: болоньезе и индейка — по 2 порции, в воскресенье рыба и шаурма по 2 порции
    if (!wk.stock || !Object.keys(wk.stock).length) for (const e of ev) if (T.DISH[e.id].t === 'm') { assert.equal(T.batchInfo(e).n, 4, `${e.id} на 4 порции`); assert.ok([-1, 1, 3, 5].includes(e.cook) && e.when === 'вечером', `${e.id}: готовка в день ${e.cook}`); }
    assert.ok(T.evenings(ev) <= 4, `вечеров у плиты ${T.evenings(ev)}`);
    // мясо и рыба — целыми упаковками: остаток не больше полупачки
    const P = T.purchase(wk);
    const mainIng = new Set(T.cookPlan(wk).filter((e) => T.DISH[e.id].t === 'm').flatMap((e) => e.occ.flatMap((o) => T.rawLines(e.id, o.side, o.v).map((l) => l.ing))));
    for (const ing in P) { const I = T.D.ING[ing]; if ((I.cat !== 'meat' && I.cat !== 'fish') || !mainIng.has(ing)) continue; const c = T.costOf(P[ing]); if (c.kg) continue; const p = I.pr[T.S.prod[ing] || 0]; assert.ok(c.bought - P[ing].need <= p.w * 0.5 + 1e-6, `неделя ${i + 1}: ${ing} остаётся ${Math.round(c.bought - P[ing].need)} г`); }
  });
});

test(`генератор: ${WEEKS} недель, 1800 и 2000 ккал, с вечерами зала и чит-милами`, () => {
  const { T } = boot();
  const per = Math.ceil(WEEKS / CONFIGS.length);
  const all = [];
  let seed = 1, fishWeeks = 0, twoPasta = 0, twoFishSame = 0, n = 0;
  for (const c of CONFIGS) {
    T.S.kcal = c.kcal; T.S.busy = c.busy.slice();
    for (let i = 0; i < per; i++, n++) {
      const days = T.genWeek(T.rng(seed++), c.cheat);
      const tag = `${c.kcal}/${c.busy.join('')}/${c.cheat.join('')}/#${i}`;
      const fb = checkWeek(T, days, tag, c.cheat);
      const avg = fb.reduce((a, b) => a + b, 0) / fb.length;
      assert.ok(avg >= 20, `неделя ${tag}: клетчатка ${avg.toFixed(1)} г в среднем`);
      all.push(...fb);
      // готовка не уезжает: воскресенье — не раньше субботы, обеды и ужины — партиями по 4 порции
      for (const e of T.cookPlan({ days, cheat: c.cheat, g: days.g })) if (T.DISH[e.id].t === 'm') assert.equal(e.occ.length, 2, `${tag}: ${e.id} на 2 порции`);
      const fishV = T.cookPlan({ days, cheat: c.cheat, g: days.g }).filter((e) => e.id === 'm_fish').map((e) => e.occ[0].v);
      if (fishV.length) fishWeeks++;
      if (fishV.length > 1 && new Set(fishV).size < fishV.length) twoFishSame++;
      const pv = new Set(days.flatMap((d, di) => (c.cheat[di] ? [] : [d.l, d.d])).filter((x) => T.varIngOf(x[0], x[1]) === 'pasta').map((x) => x[2]));
      if (pv.size > 1) twoPasta++;
    }
  }
  const avg = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(avg >= 25, `средняя клетчатка ${avg.toFixed(1)} г`);
  assert.ok(fishWeeks / n >= 0.5, `рыба в ${fishWeeks} из ${n} недель`);
  assert.equal(twoFishSame, 0, 'две рыбные партии в неделе — разная рыба');
  assert.ok(twoPasta / n >= 0.1, `разные макароны в неделе: ${twoPasta} из ${n}`);
});

test('упаковки: никогда меньше нужного (кроме 5 г допуска) и без лишней упаковки', () => {
  const { T } = boot();
  for (const ing in T.D.ING) {
    const I = T.D.ING[ing];
    I.pr.forEach((p, pi) => {
      T.S.prod[ing] = pi;
      for (const q of [0.5, 1, 3, 4.9, 5, 5.1, 37, 99, 100, 101, 140, 255, 270, 300, 371, 512, 999, 1000, 1001, 1850, 4321]) {
        const b = T.buy(ing, q);
        if (p.kg) { assert.ok(b.q >= q, `${ing}: на вес меньше нужного`); continue; }
        const tol = I.u === 'pcs' ? 0 : 5;
        assert.ok(b.q >= q - tol - 1e-9, `${ing}/${pi}: ${b.packs} уп. по ${p.w} < ${q}`);
        if (b.packs > 1) assert.ok((b.packs - 1) * p.w < q - tol, `${ing}/${pi}: лишняя упаковка на ${q}`);
      }
    });
    delete T.S.prod[ing];
  }
});

test('гарниры и свежее не теряются: покупки = сумма всех приёмов', () => {
  const { T } = boot();
  for (const two of [1, 0]) {
    for (const k of ALL(T)) T.S.two[k] = two;
    T.S.weeks.forEach((wk) => {
      const direct = {};
      wk.days.forEach((d, di) => { if (wk.cheat && wk.cheat[di]) return; for (const k of ALL(T)) for (const l of T.rawLines(d[k][0], d[k][1], d[k][2])) direct[l.ing] = (direct[l.ing] || 0) + T.both(l, !!T.S.two[k]); });
      const shop = T.shopping(wk), ev = {};
      for (const e of T.cookPlan(wk)) { const b = T.batchInfo(e); for (const i in b.need) ev[i] = (ev[i] || 0) + b.need[i]; }
      wk.days.forEach((d, di) => { if (wk.cheat && wk.cheat[di]) return; for (const k of ALL(T)) if (T.DISH[d[k][0]].quick) for (const l of T.rawLines(d[k][0], d[k][1], d[k][2])) ev[l.ing] = (ev[l.ing] || 0) + T.both(l, !!T.S.two[k]); });
      for (const i in direct) {
        if (direct[i] === 0) continue;
        assert.ok(Math.abs(shop[i] - direct[i]) < 1e-6, `${i}: в покупках ${shop[i]}, в приёмах ${direct[i]}`);
        assert.ok(Math.abs(ev[i] - direct[i]) < 1e-6, `${i}: в партиях ${ev[i]}, в приёмах ${direct[i]}`);
      }
      const P = T.purchase(wk);
      for (const i in P) { const r = P[i], later = r.later.reduce((t, x) => t + x.q, 0); assert.ok(Math.abs(r.now + later + r.home - r.need) < 1e-6, `${i}: сейчас + позже + дома ≠ нужно`); }
    });
  }
});

test('окно блюда: «На всю партию» = сумма партии, «На этот приём» — один приём', () => {
  const { w, T } = boot();
  T.S.weeks.forEach((wk, wi) => {
    T.S.cur = wi;
    wk.days.forEach((d, di) => {
      for (const k of ALL(T)) {
        T.setModal({ di, k });
        const md = T.modalData();
        const e = T.DISH[d[k][0]].quick ? null : T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === di && o.k === k));
        const need = e ? T.batchInfo(e).need : {};
        if (!e) for (const l of T.lines(d[k][0], d[k][1])) need[l.ing] = (need[l.ing] || 0) + T.both(l, !!T.S.two[k]);
        for (const r of md.rows) assert.ok(Math.abs(r.total - (need[r.ing] || 0)) < 1e-6, `${wi}/${di}/${k} ${r.ing}`);
        for (const i in need) if (need[i] > 0) assert.ok(md.rows.some((r) => r.ing === i), `${wi}/${di}/${k}: нет строки ${i}`);
        T.openModal({ di, k });
        const head = w.document.querySelector('.ing:not(.plt) .ih span:last-child').textContent;
        assert.equal(head, md.count === 1 ? 'На этот приём' : 'На всю партию');
        T.closeModal();
      }
    });
  });
});

test('штучное — целыми штуками: кофе, булочка, лаваш, йогурт, зефир, Vici, яйца', () => {
  const { T } = boot();
  const D = T.D, day = (b, l, s, d, e) => ({ b: [b], l, s: [s], d, e: [e] });
  const wk = { days: Array.from({ length: 7 }, () => day('b_bowl', ['m_chicken', 'buck'], 's_apple', ['m_burger', 'none'], 'e_zef')) };
  T.S.her = 0.85;
  let need = T.shopping(wk);
  assert.equal(need.coffee, 14, '14 чашек кофе на двоих за неделю');
  assert.equal(need.bun, 14 * D.ING.bun.pcw / 1, 'по булочке на каждого');
  assert.equal(need.zefir, 14 * D.ING.zefir.pr[0].pcw, 'по зефиру на каждого');
  assert.equal(need.sweetYog, 14 * D.ING.sweetYog.pr[0].w, 'по целой баночке йогурта на каждого');
  const one = { days: [day('b_eggs', ['m_shawarma', 'none'], 's_apple', ['m_vici', 'buck'], 'e_yog')] };
  need = T.shopping(one);
  assert.equal(need.eggs, 5, 'яйца: 3 тебе + 2 ей при 85%');
  assert.equal(need.lavash, 2 * D.ING.lavash.pcw, 'лаваш: по листу');
  assert.equal(need.vici, D.ING.vici.pr[0].w, 'Vici: одна пачка на ужин вдвоём');
  T.S.her = 0.5; assert.equal(T.shopping(one).eggs, 4, 'при 50% ей одно яйцо');
  T.S.her = 1; assert.equal(T.shopping(one).eggs, 6);
  T.S.her = 0.85;
  for (const k of ALL(T)) T.S.two[k] = 0;
  need = T.shopping(one);
  assert.equal(need.vici, D.ING.vici.pr[0].w / 2, 'один ест — полпачки');
  assert.equal(need.eggs, 3); assert.equal(need.coffee, 1);
  // её калории считаются отдельно и тоже со штучным целиком
  for (const k of ALL(T)) T.S.two[k] = 1;
  const h = T.macrosHer('e_zef', undefined, 'e'), m = T.macros('e_zef', undefined, 'e');
  assert.ok(Math.abs(h.k - m.k) < 1e-9, 'зефир ей целиком');
  assert.ok(T.dayTotHer(one.days[0]).k < T.dayTot(one.days[0]).k);
});

test('свежесть и магазин: поздний скоропорт — в Ленту, частично — делится', () => {
  const { w, T } = boot();
  const base = T.S.weeks[0].days[0];
  const mk = (over) => Array.from({ length: 7 }, (_, i) => Object.assign(JSON.parse(JSON.stringify(base)), over[i] || {}));
  // капуста (живёт 3 дня) нужна только в пятницу → сразу Лента
  const wk = { id: 'w0', name: 't', days: mk({ 4: { d: ['m_shawarma', 'none'] } }) };
  wk.days.forEach((d, i) => { if (i !== 4 && d.d[0] === 'm_shawarma') d.d = ['m_vici', 'buck']; if (d.d[0] === 'm_burger') d.d = ['m_vici', 'buck']; });
  T.S.weeks[0] = wk; T.S.cur = 0;
  let P = T.purchase(wk);
  assert.equal(P.cabbage.where, 'l'); assert.equal(P.cabbage.auto, true); assert.equal(P.cabbage.now, 0);
  // явный выбор человека сохраняется
  T.S.where.cabbage = 'k'; P = T.purchase(wk); assert.equal(P.cabbage.where, 'k'); assert.equal(P.cabbage.later.length, 1);
  delete T.S.where.cabbage;
  // и напоминание в «Готовке»
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const txt = w.document.querySelector('#view').textContent;
  assert.match(txt, /Докупи в Ленте (сегодня, по дороге домой|к завтрашнему дню): капуста соломкой, 1 уп\. \(\d+ г\) — для «Домашняя шаурма»/);
  // частичный случай: огурцы в понедельник и в воскресенье
  const wk2 = { id: 'w0', name: 't', days: mk({ 0: { b: ['b_eggs'] }, 6: { b: ['b_fishtoast'] } }) };
  T.S.weeks[0] = wk2;
  P = T.purchase(wk2);
  assert.ok(P.cucumber.now > 0 && P.cucumber.later.length > 0, 'огурцы: часть в воскресенье, часть позже');
});

test('разморозка: рыба к обеду — утром в день готовки, к обеду, приготовленному утром, — с вечера', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0];
  wk.days[3].l = ['m_fish', 'buck'];
  T.S.prod.fish = 0; // минтай замороженный
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  let items = [...w.document.querySelectorAll('.cook > li')].map((li) => li.textContent);
  // рыба хранится сутки: обед четверга готовится в среду вечером
  assert.match(items.find((t) => t.startsWith('Среда')), /Утром переложи из морозилки в холодильник: минтай.*К вечеру оттает/);
  // блюдо, которое не хранится, к обеду готовится утром — рыбу достают с вечера
  T.DISH.m_fish.keeps = 0;
  w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  items = [...w.document.querySelectorAll('.cook > li')].map((li) => li.textContent);
  assert.match(items.find((t) => t.startsWith('Среда')), /Вечером переложи из морозилки в холодильник: минтай.*К утру оттает, завтра «Рыба в духовке»/);
  T.DISH.m_fish.keeps = 1;
});

test('тексты: без корицы, без риса, без «на двоих», когда ест один', () => {
  const { w, T } = boot();
  const kef = T.DISH.e_kefir;
  assert.equal(kef.n, 'Стакан кефира');
  assert.ok(!/кориц/i.test(JSON.stringify(kef)));
  assert.ok(!/кориц/i.test(JSON.stringify(T.D.DISHES)), 'корица в блюдах');
  assert.equal(T.DISH.m_fish.n, 'Рыба в духовке');
  assert.equal(T.DISH.m_legs.n, 'Куриные голени в духовке');
  same(T.DISH.m_bolo.sides, ['pasta']);
  assert.ok(!Object.values(T.D.ING).some((I) => /(^|\s)рис(\s|$|ов)/i.test(I.n)), 'рис в продуктах');
  for (const k of ALL(T)) T.S.two[k] = 0;
  for (const tab of ['plan', 'cook', 'shop']) {
    w.location.hash = tab; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
    assert.ok(!/на двоих/.test(w.document.querySelector('#view').textContent), tab);
  }
  T.openModal({ id: 'm_chicken', count: 2 });
  assert.ok(!/на двоих/.test(w.document.querySelector('#modal').textContent));
  T.closeModal();
});

test('шаги без картошки, когда гарнир — гречка', () => {
  const { w, T } = boot();
  for (const id of ['m_fish', 'm_legs', 'm_chicken', 'm_chcut']) {
    T.openModal({ id, side: 'buck', count: 1 });
    const steps = w.document.querySelector('.steps').textContent;
    assert.ok(!/картош/i.test(steps), id);
    T.closeModal();
  }
});

test('состояние: миграция, проверка отметок, потолок калорий', () => {
  const { w, T } = boot({ storage: { 'menu.state.v1': JSON.stringify({ v: 1, weeks: [{ name: 'Старая', days: [] }], her: 0.8 }), 'menu.checked.v1': JSON.stringify({ '0:chicken': 1, '1:fish': 1, 'x:y': 1, '0:nope': 1, '0:beef': 2 }) } });
  assert.equal(T.S.her, 0.85);
  assert.equal(T.S.weeks[0].id, 'w0');
  same(Object.keys(T.checked), ['w0:chicken']);
  same(T.validChecked([1, 2]), {});
  const big = {}; for (let i = 0; i < 2001; i++) big['w0:chicken' + 'abcdefghij'[i % 10]] = 1;
  same(T.validChecked(big), {});
  same(T.validChecked({ __proto__: { a: 1 }, 'w0:fish': 1, 'w0:fish ': 1 }), { 'w0:fish': 1 });
  const st = T.valid({ weeks: [{ name: 'A', days: [] }], busy: [1, 0, 'x', 1], ban: { m_chicken: 1, nope: 1 }, where: { fish: 'l', beef: 'k', milk: 'x' } });
  same(st.busy, [1, 0, 1, 1, 0, 0, 0]);
  same(st.ban, { m_chicken: 1 });
  same(st.where, { fish: 'l', beef: 'k' });
  w.location.hash = 'rules'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const inp = w.document.querySelector('#kcal');
  inp.value = '900'; inp.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.kcal, 1200); assert.equal(w.document.querySelector('#kcal').value, '1200');
  const inp2 = w.document.querySelector('#kcal');
  inp2.value = '9000'; inp2.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.kcal, 4000);
});

test('баны: в каждом разделе остаётся минимум, генератор их не ставит', () => {
  const { w, T } = boot();
  const click = (sel) => w.document.querySelector(sel).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const bs = T.D.DISHES.filter((d) => d.t === 'b');
  for (const d of bs) { T.openModal({ id: d.id, count: 1 }); click('[data-ban]'); T.closeModal(); }
  assert.equal(bs.filter((d) => !T.S.ban[d.id]).length, 2, 'два завтрака остаются');
  T.S.ban.m_chicken = 1; T.S.ban.m_pizza = 1;
  for (let i = 0; i < 30; i++) {
    const days = T.genWeek(T.rng(100 + i));
    for (const d of days) for (const k of ALL(T)) assert.ok(!T.S.ban[d[k][0]] || T.DISH[d[k][0]].lazy, `${d[k][0]} забанен`);
  }
});

test('замена блюда из партии: меняется вся партия; блюдо «только 2 порции» не оставляет огрызка', () => {
  const { w, T } = boot();
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const wk = T.S.weeks[0], lim = T.limits();
  const batches = () => T.cookPlan(wk).filter((x) => T.DISH[x.id].t === 'm');
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  // ⇄ у обеда и ужина — 30 раз подряд: партии не дробятся, дни в коридоре КБЖУ
  for (let n = 0; n < 30; n++) {
    const e = batches()[n % batches().length], o = e.occ[0];
    click(w.document.querySelector(`[data-swap="${o.di}:${o.k}"]`));
    for (const x of batches()) assert.equal(T.batchInfo(x).n, 4, `после замены ${n}: ${x.id} на ${T.batchInfo(x).n} порции`);
    wk.days.forEach((d, di) => { const t = T.dayTot(d); assert.ok(t.k <= lim.cap + 1e-6 && t.k >= lim.low - 1e-6 && t.p >= 110 - 1e-6, `после замены ${n}: день ${di} ${t.k.toFixed(0)} ккал, ${t.p.toFixed(0)} г белка`); });
  }
  assert.match(w.document.querySelector('#toast').textContent, /сразу на .* и .*, партия на 4 порции/);
  // замена из окна блюда
  const e = batches()[2], o = e.occ[0], other = e.occ[1];
  const id = T.D.DISHES.find((d) => d.tag === 'batch' && d.id !== e.id && !batches().some((x) => x.id === d.id)).id;
  T.openModal({ di: o.di, k: o.k });
  assert.match(w.document.querySelector('#modal').textContent, /заменю блюдо сразу во всех/);
  assert.match(w.document.querySelector('#modal').textContent, /только 2 порции/);
  click(w.document.querySelector(`[data-pick="${id}"]`));
  assert.equal(wk.days[o.di][o.k][0], id); assert.equal(wk.days[other.di][other.k][0], id);
  T.closeModal();
  // пицца не хранится: только этот приём, второй приём партии не остаётся старым блюдом на 2 порции
  const e2 = batches()[0], o2 = e2.occ[0], rest = e2.occ[1];
  T.openModal({ di: o2.di, k: o2.k });
  click(w.document.querySelector('[data-pick="m_pizza"]'));
  assert.equal(wk.days[o2.di][o2.k][0], 'm_pizza');
  const pz = T.cookPlan(wk).find((x) => x.id === 'm_pizza');
  assert.equal(T.batchInfo(pz).n, 2); assert.equal(pz.cook, o2.di);
  const re = T.cookPlan(wk).find((x) => x.occ.some((y) => y.di === rest.di && y.k === rest.k));
  assert.ok(re.id !== e2.id || T.batchInfo(re).n === 4, `огрызок «${e2.id}» на 2 порции`);
  assert.ok(re.occ.length === 2 || T.DISH[re.id].lazy || T.DISH[re.id].keeps <= 1 || T.DISH[re.id].tag === 'fun', `второй приём: ${re.id}`);
  assert.match(w.document.querySelector('#toast').textContent, /не хранится: только 2 порции в день еды/);
  assert.match(w.document.querySelector('#toast').textContent, /объединил|на 2 порции/);
  T.closeModal();
  // рыба (хранится сутки) в пару «обед + обед завтра» не встаёт целиком
  const ll = batches().find((x) => x.occ.length === 2 && x.occ[0].k === 'l' && x.occ[1].k === 'l' && x.occ[0].di < 5);
  T.replaceDish(ll.occ[0].di, 'l', 'm_fish');
  assert.equal(wk.days[ll.occ[0].di].l[0], 'm_fish');
  for (const x of T.cookPlan(wk)) assert.ok(Math.max(...x.occ.map((y) => y.di)) - x.cook <= T.DISH[x.id].keeps, `${x.id} дольше срока`);
});

test('все вкладки и окна открываются, занятый вечер подсвечивается', () => {
  const { w, T } = boot();
  T.S.busy = [1, 1, 1, 1, 1, 1, 1];
  for (const tab of ['plan', 'cook', 'shop', 'dishes', 'rules']) { w.location.hash = tab; w.dispatchEvent(new w.HashChangeEvent('hashchange')); assert.ok(w.document.querySelector('#view').innerHTML.length > 100); }
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.ok(w.document.querySelector('.warn'), 'предупреждение про готовку в занятый вечер');
  for (const d of T.D.DISHES) { T.openModal({ id: d.id, count: 3 }); T.closeModal(); }
  // её строка в правилах и предупреждение при малой порции
  T.S.her = 0.5; w.location.hash = 'rules'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.match(w.document.querySelector('#herline').textContent, /У неё выходит ≈ [\d\s ]+ ккал и \d+ г белка в день/);
  assert.match(w.document.querySelector('#herline').textContent, /меньше 1 200 ккал/);
});

test('синхронизация: правки без связи переживают перезагрузку', async () => {
  const url = 'https://idaniil24.github.io/menu-2000/', syncUrl = 'https://sync.test';
  const room = JSON.stringify({ code: 'abcdefghjkmn', rev: 3, dirty: false, last: '' });
  const offline = () => Promise.reject(new TypeError('offline'));
  // 1) первый телефон без связи: правка сохраняется локально и помечается как неотправленная
  const a = boot({ url, syncUrl, fetch: offline, storage: { 'menu.room.v1': room } });
  await new Promise((r) => setTimeout(r, 50));
  a.T.S.kcal = 1900; a.T.save();
  await new Promise((r) => setTimeout(r, 700));
  const saved = dump(a.w);
  assert.equal(JSON.parse(saved['menu.room.v1']).dirty, true);
  a.w.close();
  // 2) перезагрузка, связь есть: сначала отправляется своё, а не скачивается чужое
  const calls = [];
  const online = (u, o) => { calls.push({ u, m: o.method, body: o.body && JSON.parse(o.body) }); return Promise.resolve({ status: 200, json: () => Promise.resolve(o.method === 'PUT' ? { rev: 4 } : { rev: 3, data: {} }) }); };
  const b = boot({ url, syncUrl, fetch: online, storage: saved });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(calls[0].m, 'PUT');
  assert.equal(calls[0].body.rev, 3);
  assert.equal(calls[0].body.data.state.kcal, 1900);
  assert.equal(b.T.room.dirty, false);
  assert.equal(JSON.parse(b.w.localStorage.getItem('menu.room.v1')).rev, 4);
  b.w.close();
});

test('синхронизация: пока шёл GET, локальная правка не затирается', async () => {
  const url = 'https://idaniil24.github.io/menu-2000/', syncUrl = 'https://sync.test';
  let release;
  const gate = new Promise((r) => { release = r; });
  const remote = { state: { weeks: [{ name: 'Чужая', days: [] }] }, checked: {} };
  const fetch = (u, o) => (o.method === 'GET' ? gate.then(() => ({ status: 200, json: () => Promise.resolve({ rev: 9, data: remote }) })) : Promise.resolve({ status: 200, json: () => Promise.resolve({ rev: 10 }) }));
  const { w, T } = boot({ url, syncUrl, fetch, storage: { 'menu.room.v1': JSON.stringify({ code: 'abcdefghjkmn', rev: 3, dirty: false, last: '' }) } });
  await new Promise((r) => setTimeout(r, 20)); // GET ушёл и висит
  T.S.weeks[0].name = 'Моя'; T.save();        // правка во время запроса
  release();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(T.S.weeks[0].name, 'Моя');
  w.close();
});

test('пюре как гарнир и вечера зала прямо в «Плане»', () => {
  const { w, T } = boot();
  const m = T.macros('m_cutlets', 'mash', 'd'), p = T.macros('m_cutlets', 'potato', 'd');
  assert.ok(m.k > p.k && m.k - p.k < 60, 'пюре чуть калорийнее запечённой картошки');
  const ings = T.lines('m_cutlets', 'mash').map((l) => l.ing);
  for (const i of ['potato', 'milk', 'butter']) assert.ok(ings.includes(i), i);
  T.openModal({ id: 'm_fish', side: 'mash', count: 1 });
  const steps = w.document.querySelector('.steps').textContent;
  assert.match(steps, /пюре/); assert.match(steps, /Выложи рыбу на противень/); assert.ok(!/дольками/.test(steps));
  T.closeModal();
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  w.document.querySelector('#view [data-busyday="2"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(T.S.busy[2], 1);
  assert.ok(w.document.querySelector('#view [data-busyday="2"]').classList.contains('on'));
});

test('готовка: партии по 4 порции на 2 дня, ритм Вс → Пн+Вт, Вт → Ср+Чт, Чт → Пт+Сб, Сб → Вс', () => {
  const { T } = boot();
  let eves = 0, single = 0, std = 0, n = 0;
  for (const busy of [[0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 1, 0, 0, 0]]) {
    T.S.busy = busy;
    for (let s = 1; s <= 60; s++, n++) {
      const days = T.genWeek(T.rng(s)), ev = T.cookPlan({ days, g: days.g });
      eves += T.evenings(ev); single += ev.filter((e) => T.DISH[e.id].t === 'm' && !T.DISH[e.id].lazy && e.occ.length < 2).length;
      if (!busy.some(Boolean) && ev.filter((e) => T.DISH[e.id].t === 'm').every((e) => [-1, 1, 3, 5].includes(e.cook))) std++;
    }
  }
  assert.ok(eves / n <= 4.5, `в среднем ${(eves / n).toFixed(2)} раза у плиты`);
  assert.equal(single, 0, 'партии на 2 порции');
  assert.equal(std, 60, 'без зала — всегда Вс, Вт, Чт, Сб');
});

test('чит-мил: день не готовится и не покупается, генератор его обходит', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0], before = T.shopping(wk);
  wk.cheat = [0, 0, 0, 0, 0, 1, 0]; T.relayout(wk);
  for (const e of T.cookPlan(wk)) { assert.ok(!e.occ.some((o) => o.di === 5), 'суббота в готовке'); assert.ok(!e.off, `готовка в вечер чит-мила: ${e.id}`); }
  const after = T.shopping(wk);
  assert.ok(after.coffee === before.coffee - 2, 'кофе субботы не покупается');
  wk.cheat = [0, 0, 0, 0, 0, 0, 0];
  // чекбокс в «Плане»
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const box = w.document.querySelector('[data-cheat="2"]');
  box.checked = true; box.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.weeks[0].cheat[2], 1);
  assert.match(w.document.querySelector('.cheatday').textContent, /День без готовки/);
  same(T.valid({ weeks: [{ name: 'A', days: [], cheat: [1, 0, 'x', 1] }] }).weeks[0].cheat, [1, 0, 1, 1, 0, 0, 0]);
  // «Поставить в план» в день чит-мила не ставит молча
  const was = J(T.S.weeks[0].days[2]);
  T.openModal({ id: 'm_chicken', count: 2 });
  w.document.querySelector('#pday').value = '2'; w.document.querySelector('#pslot').value = 'l';
  w.document.querySelector('[data-place]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(J(T.S.weeks[0].days[2]), was);
  assert.match(w.document.querySelector('#toast').textContent, /чит-мил/);
  T.closeModal();
});

test('раздельные завтраки и вечер: её блюдо, её калории и покупки', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0], cnt = (need) => JSON.stringify(need);
  const base = T.shopping(wk);
  T.S.split.b = 1; T.S.split.e = 1;
  same(JSON.parse(cnt(T.shopping(wk))), JSON.parse(cnt(base)), 'без её блюд ничего не меняется');
  T.genHer(wk.days, T.rng(5));
  wk.days.forEach((d, di) => { for (const k of ['b', 'e']) assert.ok(d.her && d.her[k] && d.her[k][0] !== d[k][0], `день ${di} ${k}: ей то же`); });
  // покупки = сумма его и её порций
  const direct = {};
  wk.days.forEach((d) => { for (const k of ALL(T)) for (const x of T.eaters(d, k)) for (const l of T.rawLines(x.id, x.side, x.v)) direct[l.ing] = (direct[l.ing] || 0) + T.portion(l, x.who); });
  const shop = T.shopping(wk);
  for (const i in direct) if (direct[i]) assert.ok(Math.abs(shop[i] - direct[i]) < 1e-6, `${i}: ${shop[i]} ≠ ${direct[i]}`);
  // её калории считаются по её блюду
  const d0 = wk.days[0], h = T.dayTotHer(d0), same0 = T.dayTotHer({ ...d0, her: null });
  const diff = T.macrosHer(d0.her.b[0], undefined, 'b').k - T.macrosHer(d0.b[0], undefined, 'b').k + T.macrosHer(d0.her.e[0], undefined, 'e').k - T.macrosHer(d0.e[0], undefined, 'e').k;
  assert.ok(Math.abs(h.k - same0.k - diff) < 1e-6);
  // в «Плане» строка «Ей», окно её блюда, замена только её приёма
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.ok(w.document.querySelector('[data-open="0:b:her"]'));
  const his = d0.b[0];
  T.openModal({ di: 0, k: 'b', who: 'her' });
  assert.match(w.document.querySelector('#modal .kick').textContent, /ей/);
  T.closeModal();
  w.document.querySelector('[data-swap="0:b:her"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(T.S.weeks[0].days[0].b[0], his, 'его завтрак не тронут');
  // выключили — снова одно блюдо на двоих, её выбор сохраняется
  T.S.split.b = 0; T.S.split.e = 0;
  same(JSON.parse(cnt(T.shopping(wk))), JSON.parse(cnt(base)));
  assert.ok(T.valid(JSON.parse(JSON.stringify(T.S))).weeks[0].days[0].her.b);
  // её приготовленный завтрак — отдельная партия «ей»
  T.S.split.b = 1;
  wk.days[0].her.b = ['b_cass']; wk.days[1].her = { b: ['b_cass'] };
  const e = T.cookPlan(wk).find((x) => x.id === 'b_cass');
  assert.equal(T.batchInfo(e).me, 0); assert.equal(T.batchInfo(e).her, 2);
});

test('выбор у партии: 2 порции, обед+ужин, два обеда, два ужина — обратимо, план и покупки остаются целыми', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0], lim = T.limits();
  const check = (tag) => {
    const ev = T.cookPlan(wk), seen = new Map();
    for (const e of ev) {
      const d = T.DISH[e.id];
      for (const o of e.occ) {
        const key = o.di + o.k + o.who; assert.ok(!seen.has(key), `${tag}: ${key} в двух партиях`); seen.set(key, e.id);
        const slot = o.di > 6 ? T.S.weeks[1].days[o.di - 7][o.k] : wk.days[o.di][o.k];
        assert.equal(slot[0], e.id, `${tag}: ${key} не то блюдо`);
      }
      if (d.t === 'm') { assert.ok(e.occ.length <= 2, `${tag}: ${e.id} больше 2 приёмов`); assert.ok(Math.max(...e.occ.map((o) => o.di)) - e.cook <= Math.max(d.keeps, 0), `${tag}: ${e.id} хранится дольше`); }
    }
    wk.days.forEach((d, di) => { for (const k of ['l', 'd']) assert.ok(seen.has(di + k + 'both'), `${tag}: ${di}${k} без партии`); });
    if (!ev.some((e) => e.occ.some((o) => o.di > 6))) {
      const direct = {}; wk.days.forEach((d) => { for (const k of ALL(T)) for (const l of T.rawLines(d[k][0], d[k][1], d[k][2])) direct[l.ing] = (direct[l.ing] || 0) + T.both(l, true); });
      const shop = T.shopping(wk); for (const i in direct) if (direct[i]) assert.ok(Math.abs(shop[i] - direct[i]) < 1e-6, `${tag}: ${i}`);
    }
  };
  // пара {обеды А пн+вт, ужины Б пн+вт} → «обед + ужин» в пн: А в пн, Б во вторник — без потерь
  const A = wk.days[0].l[0], B = wk.days[0].d[0], g0 = J(wk.g), d0 = J(wk.days);
  assert.ok(T.reshape(wk, { di: 0, k: 'l' }, 'ld'));
  let e = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === 0 && o.k === 'l'));
  assert.equal(e.id, A); same(e.occ.map((o) => o.di + o.k), ['0l', '0d']); assert.equal(T.batchInfo(e).n, 4);
  const tue = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === 1 && o.k === 'l'));
  assert.equal(tue.id, B); same(tue.occ.map((o) => o.di + o.k), ['1l', '1d']); assert.equal(tue.cook, -1, 'вторник по-прежнему из воскресной готовки');
  check('ld');
  // и обратно одним нажатием
  assert.ok(T.reshape(wk, { di: 0, k: 'l' }, 'll'));
  same(JSON.parse(J(wk.g)).sort(), JSON.parse(g0).sort());
  same(JSON.parse(J(wk.days)).map((d) => [d.l[0], d.d[0]]), JSON.parse(d0).map((d) => [d.l[0], d.d[0]]));
  check('ll');
  assert.ok(T.reshape(wk, { di: 0, k: 'l' }, 'one'));
  e = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === 0 && o.k === 'l'));
  assert.equal(T.batchInfo(e).n, 2);
  check('one');
  // пицца не хранится — 4 порции ей нельзя
  T.replaceDish(2, 'd', 'm_pizza');
  assert.equal(T.shapeOk(wk, { di: 2, k: 'd' }, 'm_pizza', 'dd'), false);
  assert.equal(T.reshape(wk, { di: 2, k: 'd' }, 'dd'), false);
  // 300 случайных перестроек внутри недели
  const R = T.rng(7);
  for (let n = 0; n < 300; n++) {
    const di = Math.floor(R() * 6), k = R() < 0.5 ? 'l' : 'd', sh = ['one', 'ld', 'll', 'dd'][Math.floor(R() * 4)];
    const ev = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === di && o.k === k));
    if (!ev || T.DISH[ev.id].t !== 'm' || ev.occ[0].di > 5) continue;
    T.reshape(wk, ev.occ[0], sh);
    check('#' + n);
  }
  // день, где одно блюдо и на обед, и на ужин (так сложил сам), может недобрать белка, но в потолок укладывается
  wk.days.forEach((d, di) => { const t = T.dayTot(d), one = d.l[0] === d.d[0]; assert.ok(t.k <= lim.cap + 1e-6 && t.k >= lim.low - 1e-6 && t.p >= (one ? 95 : 110) - 1e-6, `день ${di}: ${t.k.toFixed(0)} ккал, ${t.p.toFixed(0)} г`); });
  // кнопки в «Готовке» и сохранение
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.ok(w.document.querySelectorAll('[data-shape]').length >= 4);
  const btn = [...w.document.querySelectorAll('[data-shape]')].find((b) => !b.disabled && b.getAttribute('aria-pressed') === 'false');
  btn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.match(w.document.querySelector('#toast').textContent, /порци/);
  same(T.valid(JSON.parse(J(T.S))).weeks[0].g, JSON.parse(J(T.S.weeks[0].g)));
});

test('её вечер не пропадает, если он выбрал то же блюдо', () => {
  const { w, T } = boot();
  T.S.split.e = 1;
  const d0 = T.S.weeks[0].days[0];
  d0.her = { e: ['e_kefir'] };
  T.setSlot(0, 'e', 'e_kefir');
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.ok(w.document.querySelector('[data-open="0:e:her"]'), 'строка «Ей» есть');
  T.openModal({ di: 0, k: 'e', who: 'her' });
  w.document.querySelector('[data-pick="e_zef"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(T.S.weeks[0].days[0].her.e[0], 'e_zef'); assert.equal(T.S.weeks[0].days[0].e[0], 'e_kefir');
  T.closeModal();
});

test('чит-мил в любой день: ничего не готовим и не покупаем, остальное по 4 порции; снял — как было', () => {
  const { w, T } = boot();
  const toggle = (i, on) => { const b = w.document.querySelector(`[data-cheat="${i}"]`); b.checked = on; b.dispatchEvent(new w.Event('change', { bubbles: true })); };
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const wk = () => T.S.weeks[0], lim = T.limits();
  const ok = (tag) => {
    const c = wk().cheat, ev = T.cookPlan(wk()), cov = new Set();
    for (const e of ev) {
      const d = T.DISH[e.id];
      assert.ok(!T.busyEv(e), `${tag}: готовка ${e.id} в занятый вечер ${e.cook}`);
      assert.ok(!e.occ.some((o) => c[o.di]), `${tag}: еда в чит-мил`);
      assert.ok(Math.max(...e.occ.map((o) => o.di)) - e.cook <= d.keeps, `${tag}: ${e.id} дольше срока`);
      if (e.occ.some((o) => o.di === 6)) assert.ok(e.cook >= 5, `${tag}: воскресенье готовится раньше субботы`);
      if (d.t === 'm') { assert.equal(T.batchInfo(e).n, 4, `${tag}: ${e.id} на ${T.batchInfo(e).n} порции`); e.occ.forEach((o) => cov.add(o.di + o.k)); }
    }
    wk().days.forEach((d, di) => {
      if (c[di]) return;
      for (const k of ['l', 'd']) assert.ok(cov.has(di + k), `${tag}: ${di}${k} не готовится`);
      const t = T.dayTot(d); assert.ok(t.k <= lim.cap + 1e-6 && t.k >= lim.low - 1e-6 && t.p >= 110 - 1e-6, `${tag}: день ${di} ${t.k.toFixed(0)} ккал, ${t.p.toFixed(0)} г белка`);
    });
    const u = T.uses(wk());
    for (const ing in u) for (const x of u[ing]) assert.ok(!(x.day >= 0 && c[x.day]), `${tag}: ${ing} покупается на день чит-мила`);
  };
  const snap = () => J({ d: wk().days, g: wk().g });
  const s0 = snap();
  for (let i = 0; i < 7; i++) {
    toggle(i, true); ok('чит ' + i);
    if (i === 5) { // суббота у друзей: в воскресенье свежая готовка в тот же день, четверг и вечер субботы не трогаем
      const sun = T.cookPlan(wk()).find((e) => e.occ.some((o) => o.di === 6));
      assert.equal(sun.cook, 6, 'воскресенье — готовка в тот же день'); assert.equal(T.batchInfo(sun).n, 4);
      assert.ok(!T.cookPlan(wk()).some((e) => e.cook === 5 && e.when !== 'утром'), 'в субботу вечером не готовим');
    }
    if (i === 2) { // среда: четверг готовится во вторник вечером
      const thu = T.cookPlan(wk()).find((e) => e.occ.some((o) => o.di === 3 && o.k === 'l'));
      assert.equal(thu.cook, 1);
    }
    toggle(i, false); assert.equal(snap(), s0, `чит ${i}: снял — вернулось как было`);
  }
  // два чит-мила подряд, снятые в обратном порядке и вразнобой
  for (const [a, b] of [[2, 3], [5, 6], [0, 1]]) {
    const s1 = snap();
    toggle(a, true); toggle(b, true); ok(`чит ${a}+${b}`);
    toggle(b, false); toggle(a, false); assert.equal(snap(), s1, `чит ${a}+${b}: вернулось`);
    toggle(a, true); toggle(b, true); toggle(a, false); ok(`чит ${b} после ${a}`); toggle(b, false); ok(`снял ${a}, ${b}`);
  }
  // чит-мил и вечера зала: в среду чит-мил, во вторник зал — четверг без готовки во вторник
  for (const i of [1, 3]) w.document.querySelector(`#view [data-busyday="${i}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  same(T.S.busy, [0, 1, 0, 1, 0, 0, 0]);
  ok('зал вт, чт');
  toggle(2, true); ok('зал + чит ср');
  toggle(2, false); ok('зал, чит снят');
  // случайные чит-милы и вечера зала
  const R = T.rng(3);
  for (let n = 0; n < 40; n++) {
    if (R() < 0.7) { const i = Math.floor(R() * 7); toggle(i, !wk().cheat[i]); }
    else { const i = Math.floor(R() * 7); w.document.querySelector(`#view [data-busyday="${i}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }
    if (T.S.busy.filter(Boolean).length + wk().cheat.filter(Boolean).length <= 3) ok('#' + n);
  }
});

test('вечер зала прямо из «Плана»: готовка уходит с этого вечера и возвращается', () => {
  const { w, T } = boot();
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const wk = T.S.weeks[0], s0 = J({ d: wk.days, g: wk.g });
  const click = (i) => w.document.querySelector(`#view [data-busyday="${i}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  click(3);
  for (const e of T.cookPlan(wk)) assert.ok(!(e.cook === 3 && e.when !== 'утром' && !T.DISH[e.id].lazy), `в четверг вечером ${e.id}`);
  for (const e of T.cookPlan(wk)) if (T.DISH[e.id].t === 'm') assert.equal(T.batchInfo(e).n, 4);
  assert.match(w.document.querySelector('#toast').textContent, /Готовку переложил/);
  click(3);
  assert.equal(J({ d: wk.days, g: wk.g }), s0);
});

test('стык недель: воскресенье на 4 порции вместе с понедельником следующей недели, без дублей', () => {
  const { w, T } = boot();
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const [W0, W1] = T.S.weeks;
  W0.days[6].l = ['m_cutlets', 'buck']; W0.days[6].d = ['m_cutlets', 'mash'];
  const direct = () => { const t = {}; for (const wk of [W0, W1]) wk.days.forEach((d, di) => { if (wk.cheat && wk.cheat[di]) return; for (const k of ALL(T)) for (const l of T.rawLines(d[k][0], d[k][1], d[k][2])) t[l.ing] = (t[l.ing] || 0) + T.both(l, true); }); return t; };
  const sumShop = () => { const t = {}; for (const wk of [W0, W1]) { const s = T.shopping(wk); for (const i in s) t[i] = (t[i] || 0) + s[i]; } return t; };
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const btn = [...w.document.querySelectorAll('[data-shape]')].find((b) => b.dataset.shape === '0:6:l:ll');
  assert.match(btn.textContent, /4 порции: обед \+ обед завтра \(Вс \+ Пн след\. недели\)/);
  assert.equal(btn.disabled, false);
  click(btn);
  const cross = T.cookPlan(W0).filter((e) => e.occ.some((o) => o.di === 7));
  assert.ok(cross.length >= 1);
  const lunch = cross.find((e) => e.occ.some((o) => o.k === 'l'));
  assert.equal(lunch.id, 'm_cutlets'); assert.equal(lunch.cook, 5); assert.equal(T.batchInfo(lunch).n, 4);
  assert.equal(W1.days[0].l[0], 'm_cutlets');
  assert.ok(T.carryIn(W1).has('0l'));
  // понедельник следующей недели не готовится и не покупается второй раз
  for (const e of T.cookPlan(W1)) assert.ok(!e.occ.some((o) => o.di === 0 && T.carryIn(W1).has('0' + o.k)), 'понедельник в готовке следующей недели');
  const dir = direct(), sh = sumShop();
  for (const i in dir) if (dir[i]) assert.ok(Math.abs((sh[i] || 0) - dir[i]) < 1e-6, `${i}: в покупках двух недель ${sh[i]}, в приёмах ${dir[i]}`);
  checkWeek(T, W1.days, 'вторая неделя', W1.cheat, W1.g, true);
  // в плане следующей недели — пометка
  T.S.cur = 1; w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.match(w.document.querySelector('.ctag.carry').textContent, /готово с субботы \d\d\.\d\d/);
  // замена в понедельнике следующей недели меняет и воскресенье
  T.openModal({ di: 0, k: 'l' });
  assert.match(w.document.querySelector('#modal').textContent, /приготовлено на прошлой неделе/);
  click(w.document.querySelector('[data-pick="m_chicken"]'));
  T.closeModal();
  assert.equal(W0.days[6].l[0], 'm_chicken'); assert.equal(W1.days[0].l[0], 'm_chicken');
  // вернули 2 порции — понедельник снова готовится на своей неделе
  assert.ok(T.reshape(W0, { di: 6, k: 'l' }, 'one'));
  assert.ok(!T.carryIn(W1).has('0l'));
  assert.ok(T.cookPlan(W1).some((e) => e.occ.some((o) => o.di === 0 && o.k === 'l')));
  const dir2 = direct(), sh2 = sumShop();
  for (const i in dir2) if (dir2[i]) assert.ok(Math.abs((sh2[i] || 0) - dir2[i]) < 1e-6, `${i}: после отмены стыка`);
  // без следующей недели кнопки стыка нет
  T.S.weeks.pop(); T.S.cur = 0;
  assert.equal(T.shapeOk(W0, { di: 6, k: 'l' }, W0.days[6].l[0], 'll'), false);
});

test('рыба и макароны выбираются у партии: в покупках отдельные строки с упаковками', () => {
  const { w, T } = boot();
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const wk = T.S.weeks[0];
  wk.days[0].d = ['m_fish', 'potato']; wk.days[1].d = ['m_fish', 'mash'];
  wk.days[2].d = ['m_fish', 'buck']; wk.days[3].d = ['m_fish', 'potato'];
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  T.openModal({ di: 0, k: 'd' });
  click(w.document.querySelector('[data-pickvar="2"]')); // треска на пн
  T.openModal({ di: 2, k: 'd' });
  click(w.document.querySelector('[data-pickvar="3"]')); // тилапия на ср
  T.closeModal();
  const need = T.shopping(wk);
  assert.ok(need.fish_2 > 0 && need.fish_3 > 0, 'две рыбы отдельными строками');
  assert.ok(!need.fish, 'без общей строки «рыба на выбор»');
  const P = T.purchase(wk);
  assert.ok(T.costOf(P.fish_2).packs >= 1 && T.costOf(P.fish_3).packs >= 1);
  w.location.hash = 'shop'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const txt = w.document.querySelector('#view').textContent;
  assert.match(txt, /Рыба: треска/); assert.match(txt, /Рыба: тилапия/);
  // отметка «куплено» у варианта проходит проверку
  same(T.validChecked({ 'w0:fish_2': 1, 'w0:pasta_1': 1, 'w0:fish_99': 1 }), { 'w0:fish_2': 1, 'w0:pasta_1': 1 });
  // макароны у разных партий
  wk.days[4].l = ['m_bolo', 'pasta', 1]; wk.days[5].l = ['m_bolo', 'pasta', 1];
  wk.days[4].d = ['m_cutlets', 'pasta', 3]; wk.days[5].d = ['m_cutlets', 'pasta', 3];
  const n2 = T.shopping(wk);
  assert.ok(n2.pasta_1 > 0 && n2.pasta_3 > 0);
  // по умолчанию — выбранный товар
  T.S.prod.fish = 5;
  assert.ok(T.shopping({ days: [{ ...wk.days[0], d: ['m_fish', 'potato'] }] }).fish_5 > 0);
  // 4 порции рыбы = 3,7 твоей порции: ровно 2 пачки по 400 г
  const e = { id: 'm_fish', cook: -1, when: 'вечером', occ: [{ di: 0, k: 'd', side: 'potato', v: 0, who: 'both' }, { di: 1, k: 'd', side: 'potato', v: 0, who: 'both' }] };
  assert.equal(T.buy('fish_0', T.batchInfo(e).need.fish_0).packs, 2);
});

test('целые упаковки на партию из 4 порций: фарш, томаты, фасоль, голени, лаваш, булочки', () => {
  const { T } = boot();
  const pack = (id, side, ing) => { const e = { id, cook: -1, when: 'вечером', occ: [{ di: 0, k: 'l', side, who: 'both' }, { di: 1, k: 'l', side, who: 'both' }] }; const q = T.batchInfo(e).need[ing], p = T.D.ING[ing].pr[0]; const b = T.buy(ing, q); return { packs: b.packs, left: b.q - q, w: p.w }; };
  for (const [id, side, ing, n] of [['m_cutlets', 'buck', 'turkeyMince', 1], ['m_meatballs', 'pasta', 'turkeyMince', 1], ['m_chcut', 'buck', 'chickenMince', 2], ['m_legs', 'potato', 'drum', 1], ['m_bolo', 'pasta', 'tomatoes', 1], ['m_chili', 'none', 'beans', 2], ['m_chili', 'none', 'tomatoes', 1], ['m_kupech', 'none', 'turkey', 1], ['m_turkey', 'buck', 'turkey', 2], ['m_shawarma', 'none', 'lavash', 1], ['m_burger', 'none', 'bun', 1]]) {
    const r = pack(id, side, ing);
    assert.equal(r.packs, n, `${id}: ${ing} — ${r.packs} уп.`);
    assert.ok(r.left <= r.w * 0.3 + 1e-6, `${id}: ${ing} остаётся ${Math.round(r.left)}`);
  }
});

test('завтраки: ему — только быстрые несладкие, сладкие — ей и вручную; ⇄ не ставит сладкое', () => {
  const { w, T } = boot();
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  for (const id of ['b_bowl', 'b_oat', 'b_cass']) assert.ok(T.DISH[id].sweet, id);
  for (const id of ['b_scramble', 'b_omelet']) { const d = T.DISH[id]; assert.ok(d.quick && !d.sweet); const m = T.macros(id, undefined, 'b'); assert.ok(m.fb >= 5, `${id}: клетчатка ${m.fb.toFixed(1)}`); assert.ok(m.p >= 20, `${id}: белок`); }
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  for (let n = 0; n < 40; n++) {
    click(w.document.querySelector(`[data-swap="${n % 7}:b"]`));
    const b = T.DISH[T.S.weeks[0].days[n % 7].b[0]];
    assert.ok(b.quick && !b.sweet, `⇄ поставил ему ${b.id}`);
  }
  // вручную — можно
  T.openModal({ di: 0, k: 'b' });
  assert.match(w.document.querySelector('#modal').textContent, /сладкий/);
  click(w.document.querySelector('[data-pick="b_bowl"]'));
  assert.equal(T.S.weeks[0].days[0].b[0], 'b_bowl');
  T.closeModal();
  // ей при раздельных завтраках подбираются любые быстрые
  T.S.split.b = 1;
  const days = T.genHer(T.genWeek(T.rng(2)), T.rng(2));
  assert.ok(days.some((d) => d.her && d.her.b));
});

test('миграция v1/v2 → v3: партии записываются явно, ничего не теряется', () => {
  const old = { v: 2, weeks: [{ id: 'w0', name: 'Старая', days: Array.from({ length: 7 }, (_, i) => ({ b: ['b_oat'], l: [i < 2 ? 'm_chicken' : 'm_legs', 'buck'], s: ['s_apple'], d: ['m_bolo', 'pasta'], e: ['e_yog'] })), cheat: [0, 0, 0, 0, 0, 0, 0] }], cur: 0, her: 0.85, kcal: 1900 };
  const { T } = boot({ storage: { 'menu.state.v1': J(old), 'menu.checked.v1': J({ 'w0:fish': 1, 'w0:fish_2': 1, 'w0:pasta_10': 1 }) } });
  assert.equal(T.S.v, 8);
  const wk = T.S.weeks[0];
  assert.ok(Array.isArray(wk.g) && wk.g.length);
  same(wk.g.slice(0, 1), ['0l1l']);
  same(wk.days.map((d) => d.b[0]), Array(7).fill('b_oat'), 'старые завтраки на месте');
  assert.equal(T.S.kcal, 1900);
  same(Object.keys(T.checked).sort(), ['w0:fish', 'w0:fish_2']);
  // v1: старая порция девушки
  const { T: T1 } = boot({ storage: { 'menu.state.v1': J({ v: 1, weeks: [{ name: 'A', days: [] }], her: 0.8 }) } });
  assert.equal(T1.S.her, 0.85); assert.equal(T1.S.v, 8);
  // неверные партии отбрасываются
  same(T.valid({ weeks: [{ name: 'A', days: [], g: ['0l1l', '0l2l', '7l', '6l7l', '6d7d^6', '3l3d!', 'x', 5] }] }).weeks[0].g, ['0l1l', '6l7l', '6d7d^6', '3l3d!']);
});

test('синхронизация: 409 — если поменялись только отметки «куплено», они переносятся на свежий план', async () => {
  const url = 'https://idaniil24.github.io/menu-2000/', syncUrl = 'https://sync.test';
  const remote1 = { state: { v: 3, weeks: [{ id: 'w0', name: 'Общая', days: [] }] }, checked: {} };
  const remote2 = { state: { v: 3, weeks: [{ id: 'w0', name: 'Поменяли там', days: [] }] }, checked: { 'w0:beef': 1 } };
  const puts = [];
  let gets = 0;
  const fetch = (u, o) => {
    if (o.method === 'GET') { gets++; return Promise.resolve({ status: 200, json: () => Promise.resolve({ rev: 3, data: remote1 }) }); }
    puts.push(JSON.parse(o.body));
    return Promise.resolve(puts.length === 1 ? { status: 409, json: () => Promise.resolve({ rev: 5, data: remote2 }) } : { status: 200, json: () => Promise.resolve({ rev: 6 }) });
  };
  const { w, T } = boot({ url, syncUrl, fetch, storage: { 'menu.room.v1': J({ code: 'abcdefghjkmn', rev: 1, dirty: false, last: '' }) } });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(T.S.weeks[0].name, 'Общая');
  T.checked['w0:chicken'] = 1;
  w.localStorage.setItem('menu.checked.v1', J(T.checked)); T.push();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(puts.length, 2, 'после 409 отправил ещё раз');
  assert.equal(puts[1].rev, 5);
  assert.equal(puts[1].data.state.weeks[0].name, 'Поменяли там', 'план — свежий с сервера');
  same(Object.keys(puts[1].data.checked).sort(), ['w0:beef', 'w0:chicken'], 'и его отметки, и мои');
  assert.equal(T.room.rev, 6);
  w.close();
});

test('синхронизация: план от новой версии сайта не затирается, просим обновить страницу', async () => {
  const url = 'https://idaniil24.github.io/menu-2000/', syncUrl = 'https://sync.test';
  const puts = [];
  const fetch = (u, o) => {
    if (o.method === 'GET') return Promise.resolve({ status: 200, json: () => Promise.resolve({ rev: 9, data: { state: { v: 9, weeks: [{ name: 'Из будущего', days: [] }] }, checked: {} } }) });
    puts.push(o); return Promise.resolve({ status: 200, json: () => Promise.resolve({ rev: 10 }) });
  };
  const { w, T } = boot({ url, syncUrl, fetch, storage: { 'menu.room.v1': J({ code: 'abcdefghjkmn', rev: 3, dirty: false, last: '' }) } });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(T.stale, true);
  assert.notEqual(T.S.weeks[0].name, 'Из будущего');
  T.S.kcal = 1700; T.save();
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(puts.length, 0, 'ничего не отправлено');
  assert.match(w.document.querySelector('#view').textContent, /Вышла новая версия сайта, обнови страницу/);
  w.close();
});

test('готовый вес на тарелке: котлеты, макароны, её доля, сырой вес и калории не меняются', () => {
  const { w, T } = boot();
  const g = (id, side, who) => Object.fromEntries(T.platePer(id, side, undefined, who, true).map((x) => [x.n, Math.round(x.g)]));
  const me = g('m_cutlets', 'pasta', 'me'), her = g('m_cutlets', 'pasta', 'her');
  assert.ok(me['котлеты'] >= 115 && me['котлеты'] <= 135, `котлеты ${me['котлеты']} г`);
  assert.equal(me['макароны'], 140);
  assert.ok(Math.abs(her['котлеты'] - me['котлеты'] * T.S.her) <= 1, 'её котлеты — её доля');
  for (const d of T.D.DISHES.filter((x) => x.t === 'm')) for (const s of d.sides || []) {
    const p = T.platePer(d.id, s, undefined, 'me', true);
    assert.ok(p.length && p.every((x) => x.g > 0), `${d.id}/${s}: нет готового веса`);
    if (s !== 'none') assert.ok(p.some((x) => x.n === T.D.PLATE.sides[s][0][0]), `${d.id}/${s}: нет гарнира`);
  }
  T.render();
  const box = w.document.querySelector('.day .platebox');
  assert.ok(box, 'у дня есть выноска с готовым весом');
  assert.match(box.textContent, /Готовый вес на тарелке.*тебе.*ей.*Обед.*~\d+ г.*Ужин.*~\d+ г/);
});

test('даты: подпись готовки с датой, а не «вчера»; неделя 2 — с 21.12; дату можно поменять', () => {
  const { w, T } = boot();
  same(T.S.weeks.map((x) => x.start), ['2026-12-14', '2026-12-21']);
  T.S.cur = 1; T.render();
  const txt = w.document.querySelector('#view').textContent;
  assert.doesNotMatch(txt, /вчера вечером/);
  assert.match(txt, /Понедельник 21\.12/);
  assert.match(txt, /готовишь в воскресенье 20\.12 вечером · 4 порции, вместе с Вт обед/);
  assert.match(txt, /готовишь во вторник 22\.12 вечером/);
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.match(w.document.querySelector('#view').textContent, /Воскресенье 20\.12, перед неделей/);
  // дата недели: любой день → понедельник этой недели
  const inp = w.document.querySelector('#wstart');
  inp.value = '2026-12-31'; inp.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.weeks[1].start, '2026-12-28');
  assert.match(w.document.querySelector('#view').textContent, /Воскресенье 27\.12, перед неделей/);
  // новая неделя — через 7 дней после последней
  w.document.querySelector('[data-newweek]').click();
  assert.equal(T.S.weeks[2].start, '2027-01-04');
  // кривая дата в сохранённом состоянии — по порядку недель
  same(T.valid({ weeks: [{ name: 'A', days: [], start: '2026-13-01' }, { name: 'B', days: [], start: '2026-12-23' }] }).weeks.map((x) => x.start), ['2026-12-14', '2026-12-21']);
  w.close();
});

test('есть дома: остатки уходят первыми, докупаю только недостающее; неделя 2 почти целиком из остатков', () => {
  const { w, T } = boot();
  T.S.cur = 1; T.S.prod.vegmix = 3; T.S.prod.sweetYog = 1;
  const wk = T.S.weeks[1], P = T.purchase(wk);
  // всё, что дома, и так покрывает неделю: фарш, фасоль, бедро индейки, смесь, Epica, кефир, яйца (на ~0,7 яйца меньше в фарше)
  for (const ing of ['beans', 'buck']) assert.ok(P[ing].now === 0 && !P[ing].later.length && P[ing].home > 0, `${ing}: дома хватает`);
  // фарш: весь из дома уходит, на болоньезе и запеканку — докупить
  assert.ok(P.beef.home === 668 && P.beef.now > 0, 'фарш: остатки уходят, остальное докупить');
  // индейки дома 420 г: уходит вся, остальное докупить
  assert.equal(P.turkey.home, 420);
  for (const i in P) { const r = P[i], later = r.later.reduce((t, x) => t + x.q, 0); assert.ok(Math.abs(r.now + later + r.home - r.need) < 1e-6, `${i}: сходится`); }
  // в «Покупках» блок «Есть дома» и пометка «дома»
  w.location.hash = 'shop'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const v = w.document.querySelector('#view');
  assert.ok(v.querySelector('.stock [data-stock="beef"]'));
  assert.match(v.textContent, /Дома 800 г: хватает, покупать не нужно/);
  // поменять количество и убрать
  const inp = v.querySelector('[data-stock="beef"]'); inp.value = '100'; inp.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.weeks[1].stock.beef, 100);
  assert.ok(T.purchase(T.S.weeks[1]).beef.now > 0, 'фарша стало мало — докупить');
  w.document.querySelector('[data-stockdel="beef"]').click();
  assert.ok(!('beef' in T.S.weeks[1].stock));
  w.document.querySelector('[data-stockdel="eggs"]').click();
  assert.ok(!('eggs' in T.S.weeks[1].stock));
  // йогурт — штуками
  assert.equal(+w.document.querySelector('[data-stock="sweetYog"]').value, 4);
  // разморозить фарш из остатков — в день готовки утром
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.match(w.document.querySelector('#view').textContent, /Утром переложи из морозилки в холодильник \(если он там\): филе бедра индейки из остатков, \d+ г/);
  w.close();
});

test('миграция v3–v7 → v8: неделя 2 под остатки, открыта она, свои товары не трогаю', () => {
  const st = (prod) => J({ v: 7, cur: 0, prod, weeks: [{ id: 'w0', name: 'Неделя 1', days: [] }, { id: 'w1', name: 'Моя вторая', days: [] }] });
  const { T } = boot({ storage: { 'menu.state.v1': st({ vegmix: 1 }) } });
  assert.equal(T.S.cur, 1);
  same(T.S.weeks[1].days.map((d) => d.l[0]), ['m_bolo', 'm_bolo', 'm_kupech', 'm_kupech', 'm_turkey', 'm_legs', 'm_fish']);
  same(T.S.weeks[1].cheat, [0, 0, 0, 0, 0, 1, 1]);
  assert.equal(T.S.weeks[1].stock.beef, 668);
  assert.equal(T.S.prod.vegmix, 1); assert.equal(T.S.prod.sweetYog, 1);
  // уже v8 — неделю не трогаю
  const again = T.valid(JSON.parse(J({ ...T.S, weeks: T.S.weeks.map((x, i) => (i === 1 ? { ...x, stock: {} } : x)) })));
  same(again.weeks[1].stock, {});
});
