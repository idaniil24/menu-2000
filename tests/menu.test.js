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
