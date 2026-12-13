// Проверка логики меню: node --test tests/ (нужен jsdom, см. tests/README.md)
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, dump } = require('./harness.js');

const WEEKS = +(process.env.MENU_WEEKS || 1000);
const CONFIGS = [];
for (const kcal of [2000, 1800]) for (const busy of [[0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 1, 0, 0, 0], [1, 0, 1, 0, 1, 0, 0]]) CONFIGS.push({ kcal, busy });
// объекты из jsdom живут в другом realm: сравниваем через JSON
const same = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, msg);
const ALL = (T) => T.SLOTS.map(([k]) => k);

// Проверки одной недели; возвращает клетчатку по дням
function checkWeek(T, days, tag) {
  const lim = T.limits(), w = { days };
  const fb = [];
  days.forEach((d, di) => {
    const t = T.dayTot(d);
    assert.ok(t.k <= lim.cap + 1e-6, `${tag} день ${di}: ${t.k.toFixed(0)} ккал выше потолка ${lim.cap}`);
    assert.ok(t.k >= lim.low - 1e-6, `${tag} день ${di}: ${t.k.toFixed(0)} ккал ниже ${lim.low}`);
    assert.ok(t.p >= 110 - 1e-6, `${tag} день ${di}: белка ${t.p.toFixed(0)} г`);
    if (di) assert.notEqual(d.s[0], days[di - 1].s[0], `${tag} день ${di}: перекус повторяет вчерашний`);
    fb.push(t.fb);
  });
  for (const e of T.cookPlan(w)) {
    const d = T.DISH[e.id], last = Math.max(...e.occ.map((o) => o.di));
    assert.ok(e.occ.length <= T.capOf(d), `${tag}: партия ${e.id} на ${e.occ.length} приёма`);
    if (d.t === 'm') assert.ok(e.occ.length <= 2, `${tag}: ${e.id} больше 2 приёмов`);
    assert.ok(last - e.cook <= Math.max(d.keeps, 0), `${tag}: ${e.id} хранится дольше ${d.keeps} дн.`);
    assert.ok(!T.busyEv(e), `${tag}: готовка ${e.id} в занятый вечер (день ${e.cook})`);
    if (T.S.busy[(e.cook + 7) % 7] && e.when !== 'утром') assert.ok(d.lazy, `${tag}: в занятый вечер ${e.id}`);
    assert.ok(!(e.when === 'утром' && e.occ[0].k === 'l'), `${tag}: обед готовится утром (${e.id})`);
  }
  return fb;
}

test('стартовые недели проходят все проверки', () => {
  const { T } = boot();
  T.S.weeks.forEach((wk, i) => {
    const fb = checkWeek(T, wk.days, 'неделя ' + (i + 1));
    const avg = fb.reduce((a, b) => a + b, 0) / 7;
    assert.ok(avg >= 24, `клетчатка в среднем ${avg.toFixed(1)} г`);
    assert.ok(Math.min(...fb) >= 15, `день с клетчаткой ${Math.min(...fb).toFixed(1)} г`);
  });
});

test(`генератор: ${WEEKS} недель, 1800 и 2000 ккал, с занятыми вечерами и без`, () => {
  const { T } = boot();
  const per = Math.ceil(WEEKS / CONFIGS.length);
  const all = [];
  let seed = 1;
  for (const c of CONFIGS) {
    T.S.kcal = c.kcal; T.S.busy = c.busy.slice();
    for (let i = 0; i < per; i++) {
      const days = T.genWeek(T.rng(seed++));
      const fb = checkWeek(T, days, `${c.kcal}/${c.busy.join('')}/#${i}`);
      const avg = fb.reduce((a, b) => a + b, 0) / 7;
      assert.ok(avg >= 20, `неделя ${c.kcal}/${c.busy.join('')}/#${i}: клетчатка ${avg.toFixed(1)} г в среднем`);
      all.push(...fb);
    }
  }
  const avg = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(avg >= 25, `средняя клетчатка ${avg.toFixed(1)} г`);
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
      wk.days.forEach((d) => { for (const k of ALL(T)) for (const l of T.rawLines(d[k][0], d[k][1])) direct[l.ing] = (direct[l.ing] || 0) + T.both(l, !!T.S.two[k]); });
      const shop = T.shopping(wk), ev = {};
      for (const e of T.cookPlan(wk)) { const b = T.batchInfo(e); for (const i in b.need) ev[i] = (ev[i] || 0) + b.need[i]; }
      wk.days.forEach((d) => { for (const k of ALL(T)) if (T.DISH[d[k][0]].quick) for (const l of T.rawLines(d[k][0], d[k][1])) ev[l.ing] = (ev[l.ing] || 0) + T.both(l, !!T.S.two[k]); });
      for (const i in direct) {
        if (direct[i] === 0) continue;
        assert.ok(Math.abs(shop[i] - direct[i]) < 1e-6, `${i}: в покупках ${shop[i]}, в приёмах ${direct[i]}`);
        assert.ok(Math.abs(ev[i] - direct[i]) < 1e-6, `${i}: в партиях ${ev[i]}, в приёмах ${direct[i]}`);
      }
      const P = T.purchase(wk);
      for (const i in P) { const r = P[i], later = r.later.reduce((t, x) => t + x.q, 0); assert.ok(Math.abs(r.now + later - r.need) < 1e-6, `${i}: сейчас + позже ≠ нужно`); }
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
        const head = w.document.querySelector('.ing .ih span:last-child').textContent;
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

test('замена блюда из партии: меняется вся партия, готовка остаётся на 4 порции', () => {
  const { w, T } = boot();
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const wk = T.S.weeks[0];
  const batches = () => T.cookPlan(wk).filter((x) => T.DISH[x.id].t === 'm');
  // случайная замена стрелками — 30 раз подряд, партии не дробятся
  for (let n = 0; n < 30; n++) {
    const e = batches()[n % batches().length], o = e.occ[0];
    click(w.document.querySelector(`[data-swap="${o.di}:${o.k}"]`));
    for (const x of batches()) assert.equal(T.batchInfo(x).n, 4, `после замены ${n}: ${x.id} на ${T.batchInfo(x).n} порции`);
  }
  assert.match(w.document.querySelector('#toast').textContent, /сразу на .* и .*, партия на 4 порции/);
  // замена из окна блюда
  const e = batches()[2], o = e.occ[0], other = e.occ[1];
  const id = T.D.DISHES.find((d) => d.tag === 'batch' && d.id !== e.id && !batches().some((x) => x.id === d.id)).id;
  T.openModal({ di: o.di, k: o.k });
  assert.match(w.document.querySelector('#modal').textContent, /заменю блюдо сразу во всех/);
  click(w.document.querySelector(`[data-pick="${id}"]`));
  assert.equal(wk.days[o.di][o.k][0], id); assert.equal(wk.days[other.di][other.k][0], id);
  T.closeModal();
  // блюдо, которое не хранится (пицца), — только этот приём, и об этом говорится
  const e2 = batches()[0], o2 = e2.occ[0];
  T.openModal({ di: o2.di, k: o2.k });
  click(w.document.querySelector('[data-pick="m_pizza"]'));
  assert.equal(wk.days[o2.di][o2.k][0], 'm_pizza'); assert.equal(wk.days[e2.occ[1].di][e2.occ[1].k][0], e2.id);
  assert.match(w.document.querySelector('#toast').textContent, /не хранится .* заменил только этот приём/);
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

test('готовка: партии по 4 порции на 2 дня, две партии в один вечер', () => {
  const { T } = boot();
  T.S.weeks.forEach((wk, i) => {
    const ev = T.cookPlan(wk);
    for (const e of ev) if (T.DISH[e.id].t === 'm') assert.equal(T.batchInfo(e).n, 4, `неделя ${i + 1}: ${e.id} не на 4 порции`);
    assert.ok(T.evenings(ev) <= 4, `неделя ${i + 1}: ${T.evenings(ev)} вечеров у плиты`);
  });
  // генератор: в среднем не больше 4,3 вечера у плиты, почти без партий на 2 порции
  let eves = 0, single = 0, n = 0;
  for (const busy of [[0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 1, 0, 0, 0]]) {
    T.S.busy = busy;
    for (let s = 1; s <= 60; s++, n++) {
      const ev = T.cookPlan({ days: T.genWeek(T.rng(s)) });
      eves += T.evenings(ev); single += ev.filter((e) => T.DISH[e.id].t === 'm' && !T.DISH[e.id].lazy && e.occ.length < 2).length;
    }
  }
  assert.ok(eves / n <= 4.3, `в среднем ${(eves / n).toFixed(2)} вечера у плиты`);
  assert.ok(single / n <= 0.2, `в среднем ${(single / n).toFixed(2)} партий на 2 порции`);
});

test('чит-мил: день не готовится и не покупается, генератор его обходит', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0], before = T.shopping(wk);
  wk.cheat = [0, 0, 0, 0, 0, 1, 0];
  for (const e of T.cookPlan(wk)) { assert.ok(!e.occ.some((o) => o.di === 5), 'суббота в готовке'); assert.ok(!T.busyEv(e), `готовка в вечер чит-мила: ${e.id}`); }
  const after = T.shopping(wk);
  assert.ok(after.coffee === before.coffee - 2, 'кофе субботы не покупается');
  // чекбокс в «Плане»
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const box = w.document.querySelector('[data-cheat="2"]');
  box.checked = true; box.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(T.S.weeks[0].cheat[2], 1);
  assert.match(w.document.querySelector('.cheatday').textContent, /День без готовки/);
  // сохранение и проверка состояния
  same(T.valid({ weeks: [{ name: 'A', days: [], cheat: [1, 0, 'x', 1] }] }).weeks[0].cheat, [1, 0, 1, 1, 0, 0, 0]);
  // генератор с чит-милом в разные дни
  for (const c of [[0, 0, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 1]]) for (let s = 1; s <= 25; s++) {
    const days = T.genWeek(T.rng(s), c), wc = { days, cheat: c }, lim = T.limits();
    days.forEach((d, di) => { if (c[di]) return; const t = T.dayTot(d); assert.ok(t.k <= lim.cap && t.k >= lim.low && t.p >= 110, `чит ${c} день ${di}`); });
    for (const e of T.cookPlan(wc)) { assert.ok(!T.busyEv(e), `чит ${c}: готовка ${e.id} в день ${e.cook}`); assert.ok(Math.max(...e.occ.map((o) => o.di)) - e.cook <= T.DISH[e.id].keeps || T.DISH[e.id].keeps === 0); }
  }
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
  wk.days.forEach((d) => { for (const k of ALL(T)) for (const x of T.eaters(d, k)) for (const l of T.rawLines(x.id, x.side)) direct[l.ing] = (direct[l.ing] || 0) + T.portion(l, x.who); });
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

test('выбор у партии: 2 порции, обед+ужин, два обеда, два ужина — план и покупки остаются целыми', () => {
  const { w, T } = boot();
  const wk = T.S.weeks[0];
  const check = (tag) => {
    const ev = T.cookPlan(wk), seen = new Map();
    for (const e of ev) {
      const d = T.DISH[e.id];
      for (const o of e.occ) { const key = o.di + o.k + o.who; assert.ok(!seen.has(key), `${tag}: ${key} в двух партиях`); seen.set(key, e.id); assert.equal(wk.days[o.di][o.k][0], e.id, `${tag}: ${key} не то блюдо`); }
      if (d.t === 'm') { assert.ok(e.occ.length <= 2, `${tag}: ${e.id} больше 2 приёмов`); assert.ok(Math.max(...e.occ.map((o) => o.di)) - e.cook <= Math.max(d.keeps, 0), `${tag}: ${e.id} хранится дольше`); }
    }
    wk.days.forEach((d, di) => { if (!T.DISH[d.l[0]].quick) for (const k of ['l', 'd']) assert.ok(seen.has(di + k + 'both'), `${tag}: ${di}${k} без партии`); });
    const direct = {}; wk.days.forEach((d) => { for (const k of ALL(T)) for (const l of T.rawLines(d[k][0], d[k][1])) direct[l.ing] = (direct[l.ing] || 0) + T.both(l, true); });
    const shop = T.shopping(wk); for (const i in direct) if (direct[i]) assert.ok(Math.abs(shop[i] - direct[i]) < 1e-6, `${tag}: ${i}`);
  };
  // понедельник: обеды пн+вт → обед и ужин в понедельник
  wk.g = T.mainGroups(wk);
  const first = T.cookPlan(wk).find((e) => e.occ[0].di === 0 && e.occ[0].k === 'l');
  assert.ok(T.reshape(wk, { di: 0, k: 'l' }, 'ld'));
  let e = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === 0 && o.k === 'l'));
  assert.equal(e.id, first.id); same(e.occ.map((o) => o.di + o.k), ['0l', '0d']); assert.equal(T.batchInfo(e).n, 4);
  check('ld');
  assert.ok(T.reshape(wk, { di: 0, k: 'l' }, 'one'));
  e = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === 0 && o.k === 'l'));
  assert.equal(T.batchInfo(e).n, 2);
  check('one');
  // пицца не хранится — 4 порции ей нельзя
  wk.days[2].d = ['m_pizza', 'none']; T.S.weeks[0].g = wk.g.filter((g) => !g.includes('2d')).concat(['2d']);
  assert.equal(T.shapeOk(wk, { di: 2, k: 'd' }, 'm_pizza', 'dd'), false);
  assert.equal(T.reshape(wk, { di: 2, k: 'd' }, 'dd'), false);
  // 300 случайных перестроек
  const R = T.rng(7);
  for (let n = 0; n < 300; n++) {
    const di = Math.floor(R() * 7), k = R() < 0.5 ? 'l' : 'd', sh = ['one', 'ld', 'll', 'dd'][Math.floor(R() * 4)];
    const ev = T.cookPlan(wk).find((x) => x.occ.some((o) => o.di === di && o.k === k));
    if (!ev || T.DISH[ev.id].t !== 'm') continue;
    T.reshape(wk, ev.occ[0], sh);
    check('#' + n);
  }
  // кнопки в «Готовке» и сохранение
  w.location.hash = 'cook'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  assert.ok(w.document.querySelectorAll('[data-shape]').length >= 4);
  const btn = [...w.document.querySelectorAll('[data-shape]')].find((b) => !b.disabled && b.getAttribute('aria-pressed') === 'false');
  btn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.match(w.document.querySelector('#toast').textContent, /порци/);
  same(T.valid(JSON.parse(JSON.stringify(T.S))).weeks[0].g, JSON.parse(JSON.stringify(T.S.weeks[0].g)));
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

test('чит-мил перекладывает обеды и ужины: каждая готовка на 4 порции, блюда не теряются зря', () => {
  const { w, T } = boot();
  const toggle = (i, on) => { const b = w.document.querySelector(`[data-cheat="${i}"]`); b.checked = on; b.dispatchEvent(new w.Event('change', { bubbles: true })); };
  w.location.hash = 'plan'; w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  const wk = () => T.S.weeks[0];
  // суббота: чт — на пт, пт — на вс, в вс на сам вс не готовим
  toggle(5, true);
  let ev = T.cookPlan(wk());
  for (const e of ev) if (T.DISH[e.id].t === 'm') { assert.equal(T.batchInfo(e).n, 4, `${e.id} на ${T.batchInfo(e).n} порции`); assert.ok(!T.busyEv(e)); }
  const sun = ev.find((e) => e.occ.some((o) => o.di === 6 && o.k === 'l'));
  assert.ok(sun.cook < 5, 'воскресенье готовится до чит-мила');
  assert.equal(T.D.DISHES.length > 0, true);
  // любые чит-милы: партии в срок, никаких готовок в чит-мил и занятые вечера
  const R = T.rng(3);
  for (let n = 0; n < 60; n++) {
    const i = Math.floor(R() * 7); toggle(i, !wk().cheat[i]);
    for (const e of T.cookPlan(wk())) {
      const d = T.DISH[e.id];
      if (T.blockPlans(wk().cheat).length) assert.ok(!T.busyEv(e), `#${n}: готовка ${e.id} в вечер ${e.cook}`);
      assert.ok(!e.occ.some((o) => wk().cheat[o.di]), `#${n}: еда в чит-мил`);
      if (d.t === 'm') assert.ok(Math.max(...e.occ.map((o) => o.di)) - e.cook <= d.keeps || d.keeps === 0, `#${n}: ${e.id} дольше срока`);
    }
  }
  // сняли все — снова по 4 порции
  for (let i = 0; i < 7; i++) if (wk().cheat[i]) toggle(i, false);
  ev = T.cookPlan(wk());
  for (const e of ev) if (T.DISH[e.id].t === 'm') assert.equal(T.batchInfo(e).n, 4);
});
