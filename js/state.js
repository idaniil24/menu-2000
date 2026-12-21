/* Состояние, миграции v1–v9 (бережно сохраняем Неделю 2 21–27.12 и отметки) и синхронизация с server/sync.py. */
window.MENU_STATE = (function () {
  const LS_KEY = 'menu.state.v1', LS_CHECK = 'menu.checked.v1', LS_ROOM = 'menu.room.v1';
  const CODE_RE = /^[a-z2-9]{12}$/, ID_RE = /^[a-z0-9]{1,12}$/;
  const CK_RE = /^([a-z0-9]{1,12}):([A-Za-z][A-Za-z0-9_]{0,23})$/;
  const HER0 = 0.85, MY_VERSION = 9;
  const ALIAS = { e_apple: 'e_zef' };

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* без хранилища тоже работаем */ } }
  };
  const newId = () => (Math.random().toString(36).slice(2) + '00000000').slice(0, 8);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function create(D, onRemoteApply, onStale) {
    const { SLOTS, TYPE, SPLIT_K, VAR_ING } = window.MENU_CALC;
    // Ключ продукта: обычный (beef) или конкретный вариант рыбы/макарон (fish_8, pasta_1)
    const VAR_RE = /^([a-z]+)_(\d{1,2})$/;
    const ingOk = (k) => {
      if (Object.hasOwn(D.ING, k)) return true;
      const m = VAR_RE.exec(k);
      return !!m && VAR_ING.includes(m[1]) && Object.hasOwn(D.ING, m[1]) && +m[2] < D.ING[m[1]].pr.length;
    };
    const { addDays, mondayOf, okISO, parseGrp, grpSlots } = window.MENU_PLAN;
    const DISH = Object.fromEntries(D.DISHES.map((d) => [d.id, d]));
    const BAN_GROUPS = [
      ['b', (d) => d.t === 'b', 2, 'завтрака'],
      ['s', (d) => d.t === 's', 2, 'перекуса'],
      ['e', (d) => d.t === 'e', 1, 'десерт'],
      ['m', (d) => d.tag === 'batch', 2, 'блюда для партии']
    ];
    const banBlock = (ban, id) => {
      const d = DISH[id];
      for (const [, f, min, n] of BAN_GROUPS) {
        if (f(d) && D.DISHES.filter((x) => f(x) && !ban[x.id] && x.id !== id).length < min) return `Нужно оставить хотя бы ${min} ${n}`;
      }
      return '';
    };

    function varIngOf(id, side) {
      const d = DISH[id]; if (!d) return null;
      const ings = d.ing.map((x) => x[0]).concat(d.sides && side && D.SIDES[side] ? D.SIDES[side].ing.map((x) => x[0]) : []);
      return ['fish', 'pasta'].find((b) => ings.includes(b)) || null;
    }

    function slotVal(v, k, fallback) {
      const arr = Array.isArray(v) ? v.slice() : [];
      if (ALIAS[arr[0]]) arr[0] = ALIAS[arr[0]];
      const id = typeof arr[0] === 'string' && DISH[arr[0]] && DISH[arr[0]].t === TYPE[k] ? arr[0] : fallback[0];
      const d = DISH[id];
      if (!d.sides) return [id];
      const side = d.sides.includes(arr[1]) ? arr[1] : d.sides[0], vi = varIngOf(id, side);
      return vi && Number.isInteger(arr[2]) && arr[2] >= 0 && arr[2] < D.ING[vi].pr.length ? [id, side, arr[2]] : [id, side];
    }

    function validStock(o) {
      const out = {};
      if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
      for (const k of Object.keys(o).slice(0, 200)) {
        const v = o[k];
        if (ingOk(k) && typeof v === 'number' && isFinite(v) && v > 0) out[k] = Math.min(100000, Math.round(v * 100) / 100);
      }
      return out;
    }

    function validChecked(c) {
      const out = {};
      if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
      const keys = Object.keys(c);
      if (keys.length > 2000) return out;
      for (const key of keys) {
        const k2 = /^\d{1,2}:/.test(key) ? 'w' + key : key;
        const m = CK_RE.exec(k2);
        if (m && ingOk(m[2]) && c[key] === 1) out[k2] = 1;
      }
      return out;
    }

    function shapeOkSimple(sl) {
      if (!sl || !sl.length) return false;
      if (sl.length === 1) return sl[0].di <= 6;
      if (sl.length === 2) {
        const [a, b] = sl;
        return a.di <= 6 && ((a.di === b.di && a.k === 'l' && b.k === 'd') || (a.k === b.k && b.di === a.di + 1));
      }
      if (sl.length === 3) {
        const [a, b, c] = sl;
        return a.di <= 6 && a.k === b.k && b.k === c.k && b.di === a.di + 1 && c.di === b.di + 1;
      }
      return false;
    }

    function defaults() {
      return {
        v: MY_VERSION,
        weeks: D.WEEKS.map((w, i) => ({
          id: 'w' + i, name: w.name, start: addDays(D.START, 7 * i),
          days: clone(w.days),
          cheat: w.cheat ? w.cheat.slice() : [0, 0, 0, 0, 0, 0, 0],
          g: w.g ? w.g.slice() : null,
          stock: w.stock ? { ...w.stock } : {}
        })),
        cur: 1,
        her: HER0,
        two: { b: 1, l: 1, s: 1, d: 1, e: 1 },
        split: { b: 1, e: 0 }, // по умолчанию у неё свой постоянный завтрак (яйца + хлеб)
        kcal: 2000,
        tare: 520,
        prod: { ...(D.DEFAULT_PROD || {}) },
        where: {},
        busy: [0, 0, 0, 0, 0, 0, 0],
        ban: {}
      };
    }

    function valid(st) {
      if (!st || typeof st !== 'object' || !Array.isArray(st.weeks) || !st.weeks.length) return null;
      const out = defaults(), seen = new Set();
      out.weeks = st.weeks.slice(0, 30).map((w, i) => {
        let id = w && typeof w.id === 'string' && ID_RE.test(w.id) ? w.id : 'w' + i;
        while (seen.has(id)) id = newId();
        seen.add(id);
        return {
          id,
          name: w && typeof w.name === 'string' && w.name.trim() ? w.name.trim().replace(/^Неделя 3 \(3 дня\)$/, 'Неделя 3').slice(0, 40) : 'Неделя ' + (i + 1),
          days: Array.from({ length: 7 }, (_, di) => {
            const d = (w && Array.isArray(w.days) && w.days[di]) || {};
            const o = {};
            for (const [k] of SLOTS) o[k] = slotVal(d[k], k, D.WEEKS[0].days[di][k]);
            if (d.her && typeof d.her === 'object') {
              for (const k of SPLIT_K) {
                if (Array.isArray(d.her[k]) && DISH[d.her[k][0]] && DISH[d.her[k][0]].t === TYPE[k]) {
                  (o.her = o.her || {})[k] = slotVal(d.her[k], k, o[k]);
                }
              }
            }
            return o;
          }),
          cheat: Array.from({ length: 7 }, (_, di) => (w && Array.isArray(w.cheat) && w.cheat[di] ? 1 : 0)),
          g: w && Array.isArray(w.g) ? [...new Set(w.g.filter((g) => parseGrp(g) && shapeOkSimple(grpSlots(g))))].slice(0, 16) : null,
          start: w && okISO(w.start) ? mondayOf(w.start) : addDays(D.START, 7 * i),
          stock: validStock(w && w.stock)
        };
      });

      const oldV = st.v | 0;
      let mig = false;
      // v < 8: старая миграция Недели 2 под остатки 20.12 (если ещё не было)
      if (oldV < 8 && out.weeks[1] && D.WEEKS[1]) {
        const n = D.WEEKS[1], x = out.weeks[1];
        x.days = clone(n.days); x.g = n.g.slice(); x.cheat = (n.cheat || [0, 0, 0, 0, 0, 0, 0]).slice(); x.stock = { ...n.stock }; x.start = addDays(D.START, 7);
        mig = true;
      }
      // v8 → v9: бережно сохраняем все существующие недели и остатки, добавляем Неделю 3 (если недели с этим понедельником ещё нет) и включаем её завтрак
      const start3 = addDays(D.START, 14);
      const curW = out.weeks[Math.min(Math.max(0, st.cur | 0), out.weeks.length - 1)];
      if (oldV < 9 && D.WEEKS[2] && out.weeks.length < 30 && !out.weeks.some((w) => w.start === start3)) {
        const n = D.WEEKS[2], ids = new Set(out.weeks.map((w) => w.id));
        let id = 'w2'; while (ids.has(id)) id = newId();
        const names = new Set(out.weeks.map((w) => w.name));
        out.weeks.push({
          id, name: names.has(n.name) ? n.name + ' (новая)' : n.name, start: start3,
          days: clone(n.days), cheat: n.cheat ? n.cheat.slice() : [0, 0, 0, 0, 0, 0, 0],
          g: n.g ? n.g.slice() : null, stock: n.stock ? { ...n.stock } : {}
        });
        out.weeks.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
      }
      out.cur = mig ? 1 : Math.max(0, out.weeks.indexOf(curW));
      if (typeof st.her === 'number' && isFinite(st.her)) out.her = Math.min(1, Math.max(0.5, Math.round(st.her * 100) / 100));
      if (oldV < 2 && out.her === 0.8) out.her = HER0;
      if (st.two && typeof st.two === 'object') for (const [k] of SLOTS) out.two[k] = st.two[k] ? 1 : 0;
      if (st.split && typeof st.split === 'object') {
        for (const k of SPLIT_K) out.split[k] = st.split[k] ? 1 : 0;
      }
      if (oldV < 9 && out.weeks.some((w) => w.days.some((d) => d.her && d.her.b))) {
        out.split.b = 1; // чтобы её завтрак «Яйца с хлебом» перестал скрываться!
      }
      if (typeof st.kcal === 'number' && st.kcal >= 1200 && st.kcal <= 4000) out.kcal = Math.max(1700, Math.round(st.kcal)); // ниже 1700 генератор не укладывается в потолок с белком от 110 г
      if (typeof st.tare === 'number' && isFinite(st.tare) && st.tare >= 0 && st.tare <= 5000) out.tare = Math.round(st.tare);
      out.prod = { ...(D.DEFAULT_PROD || {}) };
      if (st.prod && typeof st.prod === 'object') {
        // В v9 поменялся порядок товаров у свежих овощей и хлеба: переводим старый выбор на тот же товар
        const REMAP_V8 = { freshVeg: [4, 3, 2, 1, 0], bread: [1, 2] };
        for (const k in st.prod) {
          let i = st.prod[k];
          if (oldV < 9 && REMAP_V8[k] && Number.isInteger(i)) i = REMAP_V8[k][i];
          if (Object.hasOwn(D.ING, k) && Number.isInteger(i) && i >= 0 && i < D.ING[k].pr.length) out.prod[k] = i;
        }
      }
      if (st.where && typeof st.where === 'object') {
        for (const k in st.where) if (ingOk(k) && (st.where[k] === 'l' || st.where[k] === 'k')) out.where[k] = st.where[k];
      }
      if (Array.isArray(st.busy)) out.busy = Array.from({ length: 7 }, (_, i) => (st.busy[i] ? 1 : 0));
      if (st.ban && typeof st.ban === 'object') {
        for (const k in st.ban) if (Object.hasOwn(DISH, k) && st.ban[k] && !banBlock(out.ban, k)) out.ban[k] = 1;
      }
      out.v = Math.max(MY_VERSION, oldV);
      return out;
    }

    let S = null, rawV = 0;
    try { const raw = JSON.parse(ls.get(LS_KEY) || 'null'); rawV = raw && Number(raw.v) || 0; S = valid(raw); } catch (e) { S = null; }
    if (!S) S = defaults();
    let checked = {};
    try { checked = validChecked(JSON.parse(ls.get(LS_CHECK) || '{}')); } catch (e) { checked = {}; }
    const pruneChecked = () => {
      const ids = new Set(S.weeks.map((w) => w.id));
      for (const key in checked) if (!ids.has(key.split(':')[0])) delete checked[key];
    };
    pruneChecked();

    // Синхронизация с server/sync.py
    const API = String(window.MENU_SYNC_URL || '').replace(/\/+$/, '');
    const serverOn = () => !!API && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
    const room = { code: '', rev: -1, busy: false, dirty: false, err: '', last: '' };
    let stale = false, pushTimer = 0, retry = false;
    // Сохранённый план записан более новой версией сайта: на сервер ничего не отправляем, пока страница не обновится
    if (rawV > MY_VERSION) stale = true;

    function loadRoom() {
      const raw = ls.get(LS_ROOM) || '';
      if (CODE_RE.test(raw)) { room.code = raw; return; }
      try {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object' && CODE_RE.test(o.code || '')) {
          room.code = o.code;
          room.rev = Number.isInteger(o.rev) && o.rev >= -1 ? o.rev : -1;
          room.dirty = o.dirty === true;
          room.last = typeof o.last === 'string' ? o.last : '';
        }
      } catch (e) { /* нет сохранённого плана */ }
    }
    function saveRoom() {
      ls.set(LS_ROOM, room.code ? JSON.stringify({ code: room.code, rev: room.rev, dirty: room.dirty, last: room.last }) : '');
    }
    if (serverOn()) loadRoom();

    const inviteCode = (() => {
      try { const c = new URLSearchParams(location.search).get('room') || ''; return CODE_RE.test(c) ? c : ''; } catch (e) { return ''; }
    })();
    const payload = () => ({ state: S, checked });
    const shareLink = () => location.origin + location.pathname + '?room=' + room.code;
    const syncText = () => room.code
      ? (room.err || `Общий план ${room.code}: изменения синхронизируются между двумя телефонами.`)
      : 'План сохраняется в этом браузере.';

    function staleCheck(st) {
      if (st && typeof st === 'object' && Number(st.v) > MY_VERSION) {
        if (!stale) { stale = true; if (onStale) onStale(); }
        return true;
      }
      return false;
    }

    async function api(method, path, body) {
      const r = await fetch(API + path, {
        method, cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined
      });
      let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
      return { status: r.status, j: j && typeof j === 'object' ? j : {} };
    }

    function applyRemote(data) {
      if (staleCheck(data && data.state)) return true;
      const st = valid(data && data.state);
      if (!st) return false;
      // Выбранная неделя у каждого телефона своя: чужое листание недель не перекидывает «Сегодня»
      const curId = S && S.weeks[S.cur] ? S.weeks[S.cur].id : null, ci = curId ? st.weeks.findIndex((w) => w.id === curId) : -1;
      if (ci > -1) st.cur = ci;
      S = st; checked = validChecked(data.checked); pruneChecked();
      ls.set(LS_KEY, JSON.stringify(S)); ls.set(LS_CHECK, JSON.stringify(checked));
      room.last = JSON.stringify(payload()); saveRoom();
      if (onRemoteApply) onRemoteApply();
      return true;
    }

    async function pull() {
      if (!room.code || room.busy || room.dirty) return;
      room.busy = true;
      try {
        const { status, j } = await api('GET', '/api/rooms/' + room.code);
        if (status === 404) room.err = 'Общий план с этим кодом не найден на сервере.';
        else if (status !== 200) throw new Error(status);
        else {
          room.err = '';
          // План на сервере от более новой версии: rev не запоминаем, чтобы после перезагрузки защита сработала снова
          if (!room.dirty && j.rev !== room.rev && !staleCheck(j.data && j.data.state)) {
            room.rev = j.rev;
            if (!applyRemote(j.data)) room.dirty = true;
            saveRoom();
          }
        }
      } catch (e) {
        room.err = 'Нет связи с сервером: правки сохранены на этом телефоне.';
      }
      room.busy = false;
    }

    function mergeState(b, m, r) {
      const J = (x) => JSON.stringify(x), out = clone(r);
      for (const k of Object.keys(m)) if (k !== 'weeks' && k !== 'cur' && J(m[k]) !== J(b[k])) out[k] = clone(m[k]);
      const bW = new Map((b.weeks || []).map((w) => [w.id, w])), mW = new Map(m.weeks.map((w) => [w.id, w]));
      let weeks = out.weeks.filter((w) => !(bW.has(w.id) && !mW.has(w.id) && J(bW.get(w.id)) === J(w))); // мы удалили, там не меняли
      for (const w of m.weeks) {
        const bw = bW.get(w.id);
        if (bw && J(bw) === J(w)) continue; // у нас без изменений — берём серверную
        const i = weeks.findIndex((x) => x.id === w.id);
        if (i > -1) weeks[i] = clone(w); else weeks.push(clone(w));
      }
      weeks.sort((a, c) => (a.start < c.start ? -1 : a.start > c.start ? 1 : 0));
      out.weeks = weeks.length ? weeks : out.weeks;
      return out;
    }

    async function push() {
      if (!room.code || stale) return;
      if (room.busy) { schedulePush(); return; }
      const body = payload(), now = JSON.stringify(body);
      if (now === room.last) { room.dirty = false; saveRoom(); return; }
      room.busy = true;
      try {
        const { status, j } = await api('PUT', '/api/rooms/' + room.code, { rev: room.rev, data: body });
        if (status === 200) {
          room.rev = j.rev; room.last = now; room.err = '';
          if (JSON.stringify(payload()) === now) room.dirty = false;
        } else if (status === 409) {
          if (staleCheck(j.data && j.data.state)) { room.busy = false; return; }
          room.rev = j.rev;
          let base = null;
          try { base = room.last ? JSON.parse(room.last) : null; } catch (e) { base = null; }
          const remote = j.data && !staleCheck(j.data.state) ? valid(j.data.state) : null;
          if (base && base.state && remote) {
            // Три стороны: что было у нас при прошлой синхронизации (base), что у нас сейчас (S) и что на сервере (remote).
            // Наши изменения накладываем поверх серверных: по настройкам — по ключу, по неделям — по неделе, по галочкам — по галочке.
            const ck = validChecked(j.data.checked), was = base.checked || {}, mine = { ...checked };
            for (const key of new Set([...Object.keys(was), ...Object.keys(mine)])) {
              if (!!was[key] === !!mine[key]) continue;
              if (mine[key]) ck[key] = 1; else delete ck[key];
            }
            const merged = mergeState(base.state, S, remote);
            room.busy = false;
            applyRemote({ state: merged, checked: ck });
            room.last = JSON.stringify({ state: remote, checked: validChecked(j.data.checked) });
            room.dirty = true; saveRoom();
            retry = true;
          } else {
            room.dirty = false; room.busy = false; applyRemote(j.data);
          }
        } else if (status === 404) {
          room.err = 'Общий план с этим кодом не найден.';
        } else throw new Error(status);
      } catch (e) {
        room.err = 'Нет связи с сервером: правки сохранены на этом телефоне.';
      }
      room.busy = false; saveRoom();
      if (retry) { retry = false; await push(); }
    }

    function schedulePush() {
      if (stale) return;
      room.dirty = true; saveRoom();
      clearTimeout(pushTimer);
      pushTimer = setTimeout(push, 500);
    }
    function save() { ls.set(LS_KEY, JSON.stringify(S)); if (room.code) schedulePush(); }
    function saveChecked() { ls.set(LS_CHECK, JSON.stringify(checked)); if (room.code) schedulePush(); }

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

    return {
      get S() { return S; }, set S(v) { S = v; },
      get checked() { return checked; }, set checked(v) { checked = v; },
      get stale() { return stale; },
      MY_VERSION, CODE_RE, room, inviteCode, serverOn, shareLink, syncText,
      defaults, valid, validChecked, banBlock, newId, pruneChecked,
      save, saveChecked, loadRoom, saveRoom, pull, push, createRoom, joinRoom, applyRemote, ls
    };
  }

  return { LS_KEY, LS_CHECK, LS_ROOM, MY_VERSION, create };
})();
