// Автотесты v9+: партии на 3 дня, гарнир на 2 дня, Способ 1 + ккал/100 г, защита постоянных приёмов, ссылки Купера, переключение Лента ↔ Купер и миграция v8→v9.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./harness.js');

const ALL = (T) => T.SLOTS.map(([k]) => k);

test('стартовые недели (1, 2, 3): потолок ккал, белок ≥ 110 г, без Роллтона/корицы/риса и без утренней готовки', () => {
  const { T } = boot();
  assert.ok(!/роллтон/i.test(JSON.stringify(T.D.ING)), 'в data.js остался Роллтон');
  assert.ok(!/кориц/i.test(JSON.stringify(T.D.DISHES)), 'в блюдах осталась корица');
  assert.ok(!Object.values(T.D.ING).some((I) => /(^|\s)рис(\s|$|ов)/i.test(I.n)), 'рис в продуктах');

  assert.match(T.C.prodOf('sweetYog').t, /Viola Free/i);
  assert.match(T.C.prodOf('apple').t, /Груша Конференция/i);
  assert.match(T.C.prodOf('bread').t, /Ржаной край/i);
  assert.equal(T.S.split.b, 1, 'по умолчанию у неё свой завтрак');
  assert.equal(T.S.weeks[2].name, 'Неделя 3', 'название недели без лишней пометки');

  T.S.weeks.forEach((wk, i) => {
    for (const e of T.cookPlan(wk)) {
      if (T.DISH[e.id].t === 'm') assert.notEqual(e.when, 'утром', `Неделя ${i + 1}: основное блюдо ${e.id} не готовится утром`);
    }
    wk.days.forEach((d, di) => {
      if (wk.cheat && wk.cheat[di]) return;
      const t = T.dayTot(d);
      assert.ok(t.k <= T.S.kcal + 1e-6, `Неделя ${i + 1} день ${di}: ${t.k.toFixed(0)} ккал > ${T.S.kcal}`);
      assert.ok(t.p >= 110 - 1e-6, `Неделя ${i + 1} день ${di}: белок ${t.p.toFixed(1)} г < 110`);
    });
  });
});

test('3-дневная партия и гарнир на 2 дня: закупки = все 3 дня, напоминание на 3-й день', () => {
  const { T } = boot();
  const wk = T.S.weeks[2];
  const evs = T.mainEvents(wk);
  assert.ok(evs.some((e) => e.occ.length === 3), 'в Неделе 3 есть 3-дневные партии');
  assert.ok(T.P_MOD.evenings(T.cookPlan(wk)) <= 3, 'всего 2–3 вечера у плиты');

  const cut = evs.find((e) => e.id === 'm_cutlets');
  assert.ok(cut, 'есть партия котлет на 3 дня');
  const bi = T.batchInfo(cut);
  assert.equal(bi.n, 6, '6 порций на двоих за 3 дня');
  assert.ok(bi.sidesNow.length >= 1, 'гарнир на первые 2 дня');
  assert.ok(bi.sidesDay3.some((x) => x.ing === 'potato'), 'гарнир 3-го дня (картошка) вынесен отдельно');
  assert.ok(Math.abs(bi.need.turkeyMince - 162 * 5.55) < 0.01, '2 пачки фарша (900 г) ровно');
  assert.equal(T.buy('turkeyMince', bi.need.turkeyMince).packs, 2, 'ровно 2 пачки фарша по 450 г');

  const direct = {};
  wk.days.forEach((d, di) => {
    if (wk.cheat && wk.cheat[di]) return;
    for (const k of ALL(T)) for (const e of T.C.eaters(d, k)) for (const l of T.rawLines(e.id, e.side, e.v)) {
      direct[l.ing] = (direct[l.ing] || 0) + T.C.portion(l, e.who);
    }
  });
  // «Свежие овощи к блюду» с выбранной черри покупаются одной строкой с черри
  if (direct.freshVeg && T.C.prodOf('freshVeg').t === T.C.prodOf('cherry').t) { direct.cherry = (direct.cherry || 0) + direct.freshVeg; delete direct.freshVeg; }
  const shop = T.shopping(wk);
  for (const ing in direct) {
    assert.ok(Math.abs(shop[ing] - direct[ing]) < 1e-6, `Покупки расходятся по ${ing}`);
  }
});

test('Способ 1 и пересчёт реальной кастрюли: ккал порции постоянны, ккал/100 г меняется', () => {
  const { T } = boot();
  const plan = T.plateDetails('m_cutlets', 'buck', undefined, true, 5.55, null);
  const cutPlan = plan.find((x) => x.n === 'котлеты');
  assert.ok(cutPlan.kcal100 > 150 && cutPlan.kcal100 < 240);
  const actual = T.plateDetails('m_cutlets', 'buck', undefined, true, 5.55, { 'котлеты': 800 });
  const cutAct = actual.find((x) => x.n === 'котлеты');
  assert.ok(Math.abs(cutAct.meG - 800 / 5.55) < 0.2, 'делит реальный вес 800 г по долям');
  assert.ok(Math.abs(cutAct.meK - cutPlan.meK) < 0.01, 'калории тарелки не меняются от ужарки');
  assert.ok(cutAct.kcal100 > cutPlan.kcal100, 'плотность на 100 г выросла при меньшем выходе');
});

test('защита постоянных приёмов (Правила 1 и 2): замена обеда, чит-мил и зал не трогают завтраки/перекусы/десерты', () => {
  const { T } = boot();
  const wk = T.S.weeks[2];
  const snapSmall = () => wk.days.map((d) => ({ b: d.b, s: d.s, e: d.e, her: d.her }));
  const before = JSON.stringify(snapSmall());

  T.replaceMain(wk, 0, 'l', 'm_chicken');
  assert.equal(JSON.stringify(snapSmall()), before, 'replaceMain не тронул постоянные приёмы');

  T.S.busy[2] = 1;
  T.relayout(wk);
  assert.equal(JSON.stringify(snapSmall()), before, 'relayout при зале не тронул постоянные приёмы');

  wk.cheat[5] = 1;
  T.relayout(wk);
  assert.equal(JSON.stringify(snapSmall()), before, 'relayout при чит-миле не тронул постоянные приёмы');
});

test('экран Покупки: открытые прямые ссылки Купера, кнопка ⋯ и переключение Лента ↔ Купер', () => {
  const { w, T } = boot();
  T.S.cur = 1;
  T.setTab('shop');
  T.setShopView('k');
  T.render();
  const links = [...w.document.querySelectorAll('#view a.sku-link')];
  assert.ok(links.length >= 5, 'в режиме Купера сразу видны прямые ссылки в DOM');
  links.forEach((a) => {
    assert.match(a.getAttribute('href'), /https:\/\/web\.kuper\.ru\/(product\/|perekrestok\/search\?).*sid=140299/, 'ссылка ведёт в Купер sid=140299');
  });
  assert.equal(w.document.querySelectorAll('#view select.sku-sel').length, 0, 'по умолчанию выпадающие списки брендов свёрнуты');
  const moreBtn = w.document.querySelector('#view button.row-more-btn[data-rowmore]');
  assert.ok(moreBtn, 'есть кнопка ⋯ для раскрытия настроек товара');
  moreBtn.click();
  assert.ok(w.document.querySelector('#view .row-drawer'), 'после клика на ⋯ открывается панель с вариантами и заменой');

  // Перенос скоропорта из Ленты в Купер
  T.S.cur = 2; // Неделя 3: огурцы и черри на Вс 03.01 по умолчанию уходят в Ленту
  delete T.S.where.cucumber;
  let P3 = T.purchase(T.S.weeks[2]);
  assert.ok(P3.cucumber.later.length > 0, 'по умолчанию поздние огурцы идут в Ленту');
  T.S.where.cucumber = 'k';
  P3 = T.purchase(T.S.weeks[2]);
  assert.equal(P3.cucumber.later.length, 0, 'при явном выборе Купера later пустой');
  assert.equal(P3.cucumber.lateWarn, true, 'ставится предупреждение о сроке годности');
  assert.ok(Math.abs(P3.cucumber.now - (P3.cucumber.need - P3.cucumber.home)) < 1e-6, 'весь объём уходит в заказ Купера');
  T.setShopView('l'); T.render();
  assert.equal(w.document.querySelector('#view li.shop-row[data-ing="cucumber"]'), null, 'огурцы исчезли из вкладки Лента');
  T.setShopView('k'); T.render();
  assert.ok(w.document.querySelector('#view li.shop-row[data-ing="cucumber"]'), 'огурцы появились во вкладке Купер');
  delete T.S.where.cucumber;
});

test('миграция v8 → v9: Неделя 2 и остатки сохранены, её завтрак включён автоматически', () => {
  const v8 = {
    v: 8,
    cur: 1,
    her: 0.85,
    kcal: 2000,
    split: { b: 0, e: 0 },
    two: { b: 1, l: 1, s: 1, d: 1, e: 1 },
    prod: { vegmix: 3 },
    where: {},
    busy: [0, 0, 0, 0, 0, 0, 0],
    ban: {},
    weeks: [
      { id: 'w0', name: 'Неделя 1', start: '2026-12-14', days: Array.from({ length: 7 }, () => ({ b: ['b_bowl'], l: ['m_chicken', 'buck'], s: ['s_apple'], d: ['m_bolo', 'pasta'], e: ['e_zef'] })), cheat: [0, 0, 0, 0, 0, 0, 0], g: null, stock: {} },
      { id: 'w1', name: 'Неделя 2', start: '2026-12-21', days: Array.from({ length: 7 }, () => ({ b: ['b_bowl'], l: ['m_bolo', 'pasta'], s: ['s_apple'], d: ['m_chili', 'buck'], e: ['e_zef'], her: { b: ['b_eggs'] } })), cheat: [0, 0, 0, 0, 0, 1, 1], g: ['0l1l', '0d1d'], stock: { beef: 668, beans: 800 } }
    ]
  };
  const { T } = boot({ storage: { 'menu.state.v1': JSON.stringify(v8) } });
  assert.equal(T.S.v, 9);
  assert.equal(T.S.cur, 1, 'открыта Неделя 2');
  assert.equal(T.S.weeks[1].stock.beef, 668, 'остаток говяжьего фарша сохранён');
  assert.equal(T.S.split.b, 1, 'её раздельный завтрак включён автоматически');
  assert.equal(T.S.prod.vegmix, 3, 'пользовательский выбор товара сохранён');
});

test('генератор новых недель (120 недель): партии до 3 дней, без утренней готовки, постоянные завтраки/перекус', () => {
  const { T } = boot();
  const configs = [
    { kcal: 2000, busy: [0, 0, 0, 0, 0, 0, 0], cheat: [0, 0, 0, 0, 0, 0, 0] },
    { kcal: 2000, busy: [0, 1, 0, 1, 0, 0, 0], cheat: [0, 0, 0, 0, 0, 1, 1] },
    { kcal: 1900, busy: [1, 0, 0, 0, 1, 0, 0], cheat: [0, 0, 0, 0, 0, 0, 1] }
  ];
  let seed = 1, p3Weeks = 0, total = 0;
  for (const cfg of configs) {
    T.S.kcal = cfg.kcal; T.S.busy = cfg.busy.slice();
    for (let i = 0; i < 40; i++, total++) {
      const days = T.genWeek(T.rng(seed++), cfg.cheat, { prev: T.S.weeks[1] });
      const evs = T.mainEvents({ days, cheat: cfg.cheat, g: days.g, prev: T.S.weeks[1] });
      for (const e of evs) assert.notEqual(e.when, 'утром', 'основное блюдо не ставится на утро даже после воскресного чит-мила');
      if (evs.some((e) => e.occ.length === 3)) p3Weeks++;
      days.forEach((d, di) => {
        if (cfg.cheat[di]) return;
        assert.equal(d.b[0], 'b_bowl', 'по умолчанию ему творог с йогуртом');
        assert.equal(d.her.b[0], 'b_eggs', 'по умолчанию ей яйца с хлебом');
        assert.equal(d.s[0], 's_apple', 'по умолчанию перекус кефир + груша');
        assert.ok(T.dayTot(d).p >= 110 - 1e-6, 'белок ≥ 110');
      });
    }
  }
  assert.ok(p3Weeks > total * 0.7, `3-дневные партии в ${p3Weeks}/${total} недель`);
});

test('все 4 экрана рендерятся без ошибок', () => {
  const { w, T } = boot();
  for (const t of ['today', 'cook', 'shop', 'week']) {
    T.setTab(t);
    assert.ok(w.document.querySelector('#view').textContent.length > 50, `экран ${t} не пустой`);
  }
  T.setWeekSub('dishes'); T.render();
  assert.ok(w.document.querySelectorAll('.dish-card').length >= 38, 'библиотека блюд отображена');
  T.setWeekSub('settings'); T.render();
  assert.ok(w.document.querySelector('#tare'), 'есть настройка веса тары');
});

test('синхронизация: правки без связи переживают перезагрузку', async () => {
  const offline = boot({
    url: 'https://idaniil24.github.io/menu-2000/',
    syncUrl: 'https://sync.example',
    storage: { 'menu.room.v1': JSON.stringify({ code: 'abcdefgh2345', rev: 3, dirty: false, last: '' }) },
    fetch: () => Promise.reject(new Error('offline'))
  });
  offline.T.S.kcal = 1950; offline.T.save();
  await offline.T.push();
  assert.equal(offline.T.room.dirty, true);
});

const DUMP = (w) => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
const V8 = () => ({
  v: 8, cur: 1, her: 0.85, kcal: 2000, split: { b: 1, e: 0 }, two: { b: 1, l: 1, s: 1, d: 1, e: 1 },
  prod: { freshVeg: 4, bread: 1 }, where: {}, busy: [0, 0, 0, 0, 0, 0, 0], ban: {},
  weeks: [
    { id: 'w0', name: 'Неделя 1', start: '2026-12-14', days: Array.from({ length: 7 }, () => ({ b: ['b_bowl'], l: ['m_chicken', 'buck'], s: ['s_apple'], d: ['m_bolo', 'pasta'], e: ['e_zef'] })), cheat: [0, 0, 0, 0, 0, 0, 0], g: null, stock: {} },
    { id: 'w1', name: 'Неделя 2', start: '2026-12-21', days: Array.from({ length: 7 }, () => ({ b: ['b_bowl'], l: ['m_bolo', 'pasta'], s: ['s_apple'], d: ['m_chili', 'buck'], e: ['e_zef'], her: { b: ['b_eggs'] } })), cheat: [0, 0, 0, 0, 0, 1, 1], g: ['0l1l', '0d1d'], stock: { beef: 668 } }
  ]
});

test('миграция v8 → v9: добавляется Неделя 3, старый выбор черри и хлеба не съезжает', () => {
  const { T } = boot({ storage: { 'menu.state.v1': JSON.stringify(V8()) } });
  assert.equal(T.S.weeks.length, 3, 'Неделя 3 добавлена');
  assert.equal(T.S.weeks[2].start, '2026-12-28');
  assert.equal(T.S.weeks[1].stock.beef, 668, 'Неделя 2 не тронута');
  assert.match(T.C.prodOf('freshVeg').t, /черри/i, 'черри осталась черри');
  assert.match(T.C.prodOf('bread').t, /Каравай/i, 'старый Каравай остался Караваем');
  const again = boot({ storage: { 'menu.state.v1': JSON.stringify(T.S) } });
  assert.equal(again.T.S.weeks.length, 3, 'повторно не добавляется');
  assert.match(again.T.C.prodOf('freshVeg').t, /черри/i);
});

test('после 27.12 «Сегодня» открывает Неделю 3', () => {
  const { T } = boot({ today: '2026-12-29' });
  assert.equal(T.S.cur, 2);
  const old = boot({ today: '2026-12-22' });
  assert.equal(old.T.S.cur, 1);
});

test('Vici и пиццу не ставим в обед: план не меняется, в ужин можно', () => {
  const { T } = boot();
  const w = T.S.weeks[2], before = JSON.stringify(w.days[0]);
  for (const id of ['m_vici', 'm_pizza']) {
    assert.equal(T.replaceMain(w, 0, 'l', id), null, id + ' в обед отклонён');
    assert.equal(JSON.stringify(w.days[0]), before, 'план не изменился');
  }
  const w2 = T.S.weeks[1];
  assert.equal(T.replaceMain(w2, 4, 'l', 'm_vici'), null, 'обед из партии обед+ужин тоже отклонён');
  assert.notEqual(T.replaceMain(w, 1, 'd', 'm_vici'), null, 'в ужин можно');
  // каждый не-чит обед/ужин покрыт событием готовки
  for (const wk of T.S.weeks) {
    const ev = T.mainEvents(wk);
    wk.days.forEach((d, di) => {
      if (wk.cheat[di]) return;
      for (const k of ['l', 'd']) assert.ok(ev.some((e) => e.occ.some((o) => o.di === di && o.k === k)) || T.carryIn(wk).has(di + k), `${wk.name} ${di}${k} без готовки`);
    });
  }
});

test('«Собрать заново» не трогает завтраки, перекусы, десерты и её завтрак', () => {
  const { T } = boot();
  const w = T.S.weeks[2];
  const ids = (t) => T.D.DISHES.filter((d) => d.t === t).map((d) => d.id);
  const b = ids('b').find((x) => x !== 'b_bowl' && x !== 'b_eggs'), s = ids('s').find((x) => x !== 's_apple'), e = ids('e').find((x) => x !== w.days[0].e[0]);
  w.days[0].b = [b]; w.days[0].s = [s]; w.days[0].e = [e]; w.days[1].her = { b: [b] };
  const days = T.genWeek(T.rng(7), w.cheat, { prev: T.S.weeks[1], days: w.days });
  assert.equal(days[0].b[0], b); assert.equal(days[0].s[0], s); assert.equal(days[0].e[0], e);
  assert.equal(days[1].her.b[0], b);
});

test('галочки, «Есть дома» и Лента у вариантов рыбы и макарон переживают перезагрузку', () => {
  assert.equal(JSON.stringify(boot().T.validChecked({ 'w1:fish_8': 1, 'w1:beef': 1, 'w1:fish_99': 1 })), JSON.stringify({ 'w1:fish_8': 1, 'w1:beef': 1 }));
  const { w, T } = boot();
  T.S.weeks[2].stock = { fish_8: 500 }; T.S.where.pasta_1 = 'l'; T.save();
  T.checked = { [T.S.weeks[2].id + ':fish_8']: 1 }; T.ST.saveChecked();
  const re = boot({ storage: DUMP(w) });
  assert.equal(re.T.S.weeks[2].stock.fish_8, 500);
  assert.equal(re.T.S.where.pasta_1, 'l');
  assert.equal(re.T.checked[T.S.weeks[2].id + ':fish_8'], 1);
});

test('вес кастрюли гарнира считается по своим приёмам', () => {
  const { T } = boot();
  const her = T.S.her;
  // Неделя 3: котлеты Пн–Ср (гречка, гречка, картошка) — гречка варится на 2 дня, картошка на 3-й день отдельно
  const e = T.mainEvents(T.S.weeks[2]).find((x) => x.id === 'm_cutlets');
  const pd = T.plateRows(e, true, {});
  const buck = pd.find((x) => x.isSide && !x.day3), pot3 = pd.find((x) => x.day3);
  assert.ok(Math.abs(buck.expectedTotalG - buck.expectedMeG * (1 + her) * 2) < 2, `гречка на 2 дня: ${Math.round(buck.expectedTotalG)} г`);
  assert.ok(pot3, 'гарнир 3-го дня есть в таблице');
  const pd2 = T.plateRows(e, true, { [buck.n]: Math.round(buck.expectedTotalG) });
  const b2 = pd2.find((x) => x.n === buck.n && !x.day3);
  assert.ok(Math.abs(b2.meG - buck.meG) < 1.5, `ввод планового веса не меняет граммы: ${b2.meG} vs ${buck.meG}`);
  assert.ok(Math.abs(b2.kcal100 - buck.kcal100) <= 1, 'и ккал/100 г');
  // Неделя 2: индейка обед + ужин с разными гарнирами — оба гарнира в таблице, каждый на свой приём
  const e2 = T.mainEvents(T.S.weeks[1]).find((x) => x.id === 'm_turkey');
  const sides2 = T.plateRows(e2, true, {}).filter((x) => x.isSide);
  assert.equal(sides2.length, 2, 'гречка и макароны');
  sides2.forEach((x) => assert.ok(Math.abs(x.expectedTotalG - x.expectedMeG * (1 + her)) < 2, `${x.n}: только свой приём`));
});

test('синхронизация: план от новой версии сайта не затирается и после перезагрузки', async () => {
  const srv = { rev: 7, data: null, puts: 0 };
  const fetch = async (url, o) => {
    if (o.method === 'PUT') { srv.puts++; const b = JSON.parse(o.body); srv.rev++; srv.data = b.data; return { status: 200, json: async () => ({ rev: srv.rev }) }; }
    return { status: 200, json: async () => ({ rev: srv.rev, data: srv.data }) };
  };
  const base = boot();
  srv.data = { state: { ...JSON.parse(JSON.stringify(base.T.S)), v: 10, kcal: 1800 }, checked: {} };
  const opt = { url: 'https://idaniil24.github.io/menu-2000/', syncUrl: 'https://sync.example', fetch };
  const a = boot({ ...opt, storage: { 'menu.room.v1': JSON.stringify({ code: 'abcdefgh2345', rev: 3, dirty: false, last: '' }) } });
  await a.T.pull();
  assert.equal(a.T.stale, true, 'баннер «новая версия»');
  // перезагрузка страницы со старым кодом
  const { dump } = require('./harness.js');
  const b = boot({ ...opt, storage: dump(a.w) });
  await b.T.pull();
  assert.equal(b.T.stale, true, 'после перезагрузки защита снова включена');
  b.T.S.kcal = 1850; b.T.save();
  await b.T.push();
  assert.equal(srv.puts, 0, 'старый сайт ничего не отправил');
  assert.equal(srv.data.state.kcal, 1800);
});

test('готовка не ставится на чит/зал, если есть свободный вечер раньше', () => {
  const { T } = boot();
  const base = JSON.parse(JSON.stringify(T.S.weeks[2]));
  const cases = [{ cheat: [0, 0, 1, 1, 0, 0, 0] }, { busy: 5 }, { cheat: [0, 0, 0, 0, 0, 1, 0] }];
  for (const cs of cases) {
    const w = JSON.parse(JSON.stringify(base));
    if (cs.cheat) w.cheat = cs.cheat;
    T.S.busy = [0, 0, 0, 0, 0, 0, 0]; if (cs.busy != null) T.S.busy[cs.busy] = 1;
    T.S.weeks[2] = w; T.relayout(w);
    // вечер воскресенья перед неделей (Вс 27.12) — чит Недели 2, это заложено в ритм, его не считаем
    const bad = T.cookPlan(w).filter((e) => e.cook >= 0 && (e.off || T.busyEv(e)));
    assert.equal(bad.length, 0, JSON.stringify(cs) + ': ' + bad.map((e) => e.id + '@' + e.cook).join(', '));
  }
  T.S.busy = [0, 0, 0, 0, 0, 0, 0];
});

test('замена обеда: текст про объединение правдивый', () => {
  const { T } = boot();
  const w = T.S.weeks[2];
  const msg = T.replaceMain(w, 2, 'l', 'm_fish');
  const ev = T.mainEvents(w);
  const mon = ev.find((e) => e.occ.some((o) => o.di === 0 && o.k === 'l'));
  if (/Пн обед объединил/.test(msg)) assert.ok(mon.occ.length > 1, 'Пн обед действительно в партии: ' + msg);
  assert.ok(!/Вт обед объединил.*Пн обед объединил|Пн обед объединил.*Вт обед объединил/.test(msg), 'нет двух взаимоисключающих объединений: ' + msg);
});

test('генератор: в воскресенье рыба, потолок от 1700 ккал держится', () => {
  const { T } = boot();
  for (let i = 0; i < 30; i++) {
    const d = T.genWeek(T.rng(3000 + i), [0, 0, 0, 0, 0, 0, 0], { prev: T.S.weeks[1] });
    assert.equal(T.DISH[d[6].l[0]].tag, 'fish', 'seed ' + (3000 + i));
  }
  T.S.kcal = 1700;
  for (let i = 0; i < 15; i++) {
    const d = T.genWeek(T.rng(100 + i), [0, 0, 0, 0, 0, 0, 0], { prev: T.S.weeks[1] });
    d.forEach((day) => assert.ok(T.dayTot(day).k <= 1700 + 0.5, 'потолок 1700'));
  }
  assert.equal(T.valid({ ...JSON.parse(JSON.stringify(T.S)), kcal: 1300 }).kcal, 1700, 'сохранённый потолок ниже 1700 поднимается');
});

test('субботняя партия на 2 обеда не переписывает ужин понедельника следующей недели', () => {
  const { T } = boot();
  const mk = (start, seed) => { const d = T.genWeek(T.rng(seed), [0, 0, 0, 0, 0, 0, 0], { prev: T.S.weeks[T.S.weeks.length - 1] }); const w = { id: 'x' + seed, name: 'N' + seed, start, days: d, cheat: [0, 0, 0, 0, 0, 0, 0], g: d.g, stock: {} }; T.S.weeks.push(w); return w; };
  const A = mk('2027-01-04', 11), B = mk('2027-01-11', 12);
  const monD = JSON.stringify(B.days[0].d);
  assert.ok(T.reshape(A, { di: 6, k: 'l' }, 'll'));
  assert.equal(JSON.stringify(B.days[0].d), monD, 'ужин Пн не тронут');
  assert.ok(T.carryIn(B).has('0l'), 'обед Пн — из субботней партии');
});

test('мелочи: «both» = тебе + ей, «Нет в наличии» не предлагает тот же товар', () => {
  const { T } = boot();
  const me = T.macros('m_vici', 'buck', 'l', 'me').k, her = T.macrosHer('m_vici', 'buck', 'l').k;
  assert.ok(Math.abs(T.macros('m_vici', 'buck', 'l', 'both').k - (me + her)) < 0.5);
  const info = T.P_MOD.suggestOutOfStock(T.S.weeks[2], 'fish_8');
  assert.ok(!info.prAlts.some((x) => x.idx === 8), 'горбуши нет в заменах горбуши');
});

test('воскресенье 27.12: на «Сегодня» видна готовка и заказ на Неделю 3', () => {
  const { w, T } = boot({ today: '2026-12-27' });
  T.setTab('today');
  const txt = w.document.querySelector('#view').textContent;
  assert.match(txt, /Вечером — готовка на «Неделя 3»/);
  assert.match(txt, /Котлеты из индейки/);
  w.document.querySelector('[data-gonext="shop"]').click();
  assert.equal(T.S.cur, 2, 'кнопка открывает Неделю 3');
  const after = boot({ today: '2027-01-04' });
  assert.equal(after.T.S.cur, 2, 'после последней недели открыта последняя, а не Неделя 2');
  after.T.setTab('today');
  assert.match(after.w.document.querySelector('#view').textContent, /неделя уже закончилась/i);
});

test('зал/чит не переписывает гарниры и прошлые недели', () => {
  const { w, T } = boot({ today: '2026-12-27' });
  const snap = () => T.S.weeks.map((wk) => JSON.stringify(wk.days));
  const b = snap();
  T.relayout(T.S.weeks[2]);
  assert.equal(snap()[2], b[2], 'relayout без изменений ничего не меняет (картошка 3-го дня на месте)');
  T.S.cur = 2; T.setTab('week'); T.setWeekSub('plan'); T.render();
  w.document.querySelector('[data-busyday="3"]').click();
  const a = snap();
  assert.equal(a[0], b[0], 'Неделя 1 не тронута');
  // зал в среду (штатный вечер готовки) — не больше 4 вечеров у плиты
  T.S.busy = [0, 0, 1, 0, 0, 0, 0];
  const w3 = JSON.parse(b[2]);
  T.S.weeks[2].days = w3; T.relayout(T.S.weeks[2]);
  assert.ok(T.P_MOD.evenings(T.cookPlan(T.S.weeks[2])) <= 4, 'вечеров у плиты: ' + T.P_MOD.evenings(T.cookPlan(T.S.weeks[2])));
  T.S.busy = [0, 0, 0, 0, 0, 0, 0];
});

test('«Нет в наличии» у рыбы, выбранной по умолчанию, меняет товар в закупке', () => {
  const { w, T } = boot({ today: '2026-12-27' });
  const wk = T.S.weeks[2];
  T.S.cur = 2;
  wk.days[3].d = ['m_fish', 'mash'];
  const from = T.C.varIdx('fish');
  T.openModal({ kind: 'oos', ing: 'fish_' + from });
  const btn = [...w.document.querySelectorAll('[data-oosprod]')].find((x) => x.dataset.oosprod === 'fish:2' && from !== 2) || w.document.querySelector('[data-oosprod]');
  const to = +btn.dataset.oosprod.split(':')[1];
  btn.click();
  const P = T.purchase(wk);
  assert.ok(P['fish_' + to], 'новая рыба в закупке');
  assert.equal(wk.days[3].d[2], to);
});

test('синхронизация: правки с двух телефонов сохраняются в любом порядке, выбранная неделя своя', async () => {
  for (const order of ['AB', 'BA']) {
    const srv = { rev: 1, data: null };
    const fetch = async (url, o) => {
      if (o.method === 'PUT') {
        const b = JSON.parse(o.body);
        if (b.rev !== srv.rev) return { status: 409, json: async () => ({ rev: srv.rev, data: srv.data }) };
        srv.rev++; srv.data = b.data; return { status: 200, json: async () => ({ rev: srv.rev }) };
      }
      return { status: 200, json: async () => ({ rev: srv.rev, data: srv.data }) };
    };
    const seed = boot();
    srv.data = { state: JSON.parse(JSON.stringify(seed.T.S)), checked: {} };
    const opt = { url: 'https://idaniil24.github.io/menu-2000/', syncUrl: 'https://sync.example', fetch, storage: { 'menu.room.v1': JSON.stringify({ code: 'abcdefgh2345', rev: 0, dirty: false, last: '' }) } };
    const A = boot(opt), B = boot(opt);
    await A.T.pull(); await B.T.pull();
    const wid = A.T.S.weeks[2].id;
    A.T.checked = { [wid + ':fish_8']: 1 }; A.T.ST.saveChecked();
    B.T.S.weeks[2].cheat[4] = 1; B.T.relayout(B.T.S.weeks[2]); B.T.S.cur = 0; B.T.save();
    const first = order === 'AB' ? A : B, second = order === 'AB' ? B : A;
    await first.T.push(); await second.T.push();
    if (second.T.room.dirty) await second.T.push();
    assert.equal(srv.data.state.weeks[2].cheat[4], 1, order + ': чит сохранился');
    assert.equal(srv.data.checked[wid + ':fish_8'], 1, order + ': галочка сохранилась');
    A.T.S.cur = 2; await A.T.pull();
    assert.equal(A.T.S.cur, 2, order + ': чужое листание недель не перекидывает');
  }
});

test('субботняя партия на 2 обеда при готовой следующей неделе меняет у неё только обед понедельника', () => {
  const { T } = boot({ today: '2026-12-27' });
  const d = T.genWeek(T.rng(5), [0, 0, 0, 0, 0, 0, 0], { prev: T.S.weeks[2] });
  T.S.weeks.push({ id: 'w4', name: 'Неделя 4', start: '2027-01-04', days: d, cheat: [0, 0, 0, 0, 0, 0, 0], g: d.g, stock: {} });
  const W3 = T.S.weeks[2], W4 = T.S.weeks[3];
  const b3 = W3.days[6].d[0], b4 = JSON.stringify(W4.days.map((x, i) => (i ? [x.l[0], x.d[0]] : [x.d[0]])));
  assert.ok(T.reshape(W3, { di: 6, k: 'l' }, 'll'));
  assert.equal(W3.days[6].d[0], b3, 'ужин субботы остался тем же блюдом');
  assert.equal(JSON.stringify(W4.days.map((x, i) => (i ? [x.l[0], x.d[0]] : [x.d[0]]))), b4, 'остальные дни Недели 4 не тронуты');
  assert.ok(!T.cookPlan(W4).some((e) => e.cook === 0 && e.occ.some((o) => o.di <= 2 && o.k === 'l')), 'котлеты Пн–Ср по-прежнему готовятся в Вс');
});
