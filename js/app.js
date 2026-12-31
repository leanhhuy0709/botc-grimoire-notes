(() => {
  'use strict';

  const D = window.BOTC_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

  // ---------------------------------------------------------------- storage
  const LS = { state: 'botcnotes.state.v1', custom: 'botcnotes.custom.v1' };
  const lsGet = (k) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  const freshState = () => ({ v: 1, tokens: [], notes: '', night: 0, day: 0, scale: 1, script: 'tb', imported: null, z: 1, nightChecks: { first: [], other: [] } });
  let state = Object.assign(freshState(), lsGet(LS.state) || {});
  let custom = Object.assign({ chars: [], reminders: [] }, lsGet(LS.custom) || {});

  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 250);
  }
  function flushSave() {
    clearTimeout(saveTimer);
    if (!lsSet(LS.state, state)) toast('⚠️ Không lưu được (bộ nhớ trình duyệt đầy?)');
  }
  const saveCustom = () => lsSet(LS.custom, custom);
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

  // ---------------------------------------------------------------- undo
  const history = [];
  function snap() {
    history.push(JSON.stringify(state));
    if (history.length > 80) history.shift();
    undoBtn.disabled = false;
  }
  function undo() {
    const s = history.pop();
    undoBtn.disabled = !history.length;
    if (!s) return;
    state = JSON.parse(s);
    render();
    if (sheet && sheet.type === 'editor' && !getTok(sheet.id)) closeSheet();
    else renderSheet();
    save();
    toast('↶ Đã hoàn tác');
  }

  // ---------------------------------------------------------------- lookups
  const BUILTIN = new Map(D.characters.map((c) => [c.id, c]));
  const MARKS = [
    { id: 'none', label: 'Chưa rõ' },
    { id: 'green', label: 'Chắc chắn' },
    { id: 'white', label: 'Đoán' },
    { id: 'yellow', label: 'Tự nhận' },
    { id: 'red', label: 'Nghi ngờ' },
  ];
  const isMain = (t) => t.kind === 'char' || t.kind === 'blank';
  const getTok = (id) => state.tokens.find((t) => t.id === id);
  const allChars = () => [...D.characters, ...custom.chars];
  const getChar = (id) => custom.chars.find((c) => c.id === id) || BUILTIN.get(id) || null;
  const tokChar = (t) => getChar(t.charId) || t.snap || null;
  const snapOf = (c) => ({ name: c.name, team: c.team, icon: c.icon, ability: c.ability, r: c.r || [] });
  const tokBase = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tok-base')) || 60;
  function tokName(t) {
    if (t.kind === 'char') return tokChar(t)?.name || '?';
    if (t.kind === 'blank') return 'Token trống';
    return t.text || 'Nhắc nhở';
  }
  function playerName(t) {
    if (!t) return '';
    return t.label || tokName(t);
  }

  // ---------------------------------------------------------------- night order
  const NIGHT_POS = {
    first: new Map(D.FIRST_NIGHT.map((id, i) => [id, i + 1])),
    other: new Map(D.OTHER_NIGHT.map((id, i) => [id, i + 1])),
  };
  // Vị trí thức dậy của nhân vật (0 = không thức). Nhân vật tự tạo có thể tự đặt số.
  function nightPos(c, which) {
    const own = which === 'first' ? c.firstNight : c.otherNight;
    if (own !== undefined && own !== null && own !== '') return Number(own) || 0;
    const m = NIGHT_POS[which];
    return m.get(c.id) || m.get(D.norm(c.name)) || 0;
  }
  function nightText(c, which) {
    return (which === 'first' ? c.firstNightReminder : c.otherNightReminder) || c.ability || '';
  }

  function charsForScript(sid) {
    if (sid === 'all') return allChars();
    if (sid === 'custom') return custom.chars;
    if (sid === 'imported') return (state.imported?.ids || []).map(getChar).filter(Boolean);
    if (sid === 'travellers') return allChars().filter((c) => c.team === 'traveller');
    if (sid === 'fabled') return allChars().filter((c) => c.team === 'fabled');
    const preset = D.SCRIPTS.find((s) => s.id === sid);
    if (preset?.ids) return preset.ids.map(getChar).filter(Boolean);
    return D.characters.filter((c) => c.edition === sid);
  }

  // ---------------------------------------------------------------- DOM refs
  const board = $('#board');
  const layer = $('#layer');
  const emptyEl = $('#empty');
  const undoBtn = $('#undo');
  const sheetEl = $('#sheet');
  const sheetTitle = $('#sheet-title');
  const sheetBody = $('#sheet-body');
  const sheetBack = $('#sheet-back');
  const toastEl = $('#toast');

  // ---------------------------------------------------------------- render tokens
  const els = new Map();
  let selectedId = null;

  function render() {
    board.style.setProperty('--scale', state.scale);
    const seen = new Set();
    for (const t of state.tokens) {
      let el = els.get(t.id);
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = t.id;
        layer.appendChild(el);
        els.set(t.id, el);
      }
      paint(el, t);
      seen.add(t.id);
    }
    for (const [id, el] of els) if (!seen.has(id)) { el.remove(); els.delete(id); }
    emptyEl.hidden = state.tokens.length > 0;
  }

  function paint(el, t) {
    if (!el) el = els.get(t.id);
    if (!el) return;
    const c = t.kind === 'char' ? tokChar(t) : null;
    let cls = `tok tok--${t.kind} mk-${t.mark || 'none'}`;
    if (c) cls += ` team-${c.team}`;
    if (t.dead) cls += ' is-dead';
    if (t.id === selectedId) cls += ' is-sel';
    if (el.classList.contains('is-dragging')) cls += ' is-dragging';
    el.className = cls;
    place(el, t);
    el.style.zIndex = tokZ(t);

    let face;
    if (t.kind === 'char') face = `<span class="tok__icon">${esc(c?.icon || '❔')}</span><span class="tok__name">${esc(c?.name || '?')}</span>`;
    else if (t.kind === 'blank') face = `<span class="tok__q">?</span>`;
    else face = `${t.icon ? `<span class="tok__icon">${esc(t.icon)}</span>` : ''}<span class="tok__name">${esc(t.text)}</span>`;
    let extra = '';
    if (isMain(t) && t.label) extra += `<span class="tok__label">${esc(t.label)}</span>`;
    if (t.note) extra += `<span class="tok__note">✎</span>`;
    if (t.dead && !t.voteUsed) extra += `<span class="tok__vote"></span>`;
    const html = `<div class="tok__face">${face}</div>${extra}`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
    el.title = [playerName(t), c?.ability, t.note].filter(Boolean).join('\n');
  }

  // Nhắc nhở luôn nằm trên token nhân vật/người chơi; trong từng nhóm, token chạm sau nằm trên.
  const REMINDER_LAYER = 1e6;
  const tokZ = (t) => (t.kind === 'reminder' ? REMINDER_LAYER : 0) + (t.z || 1);

  function setSelected(id) {
    const prev = selectedId;
    selectedId = id;
    if (prev && els.get(prev)) els.get(prev).classList.remove('is-sel');
    if (id && els.get(id)) els.get(id).classList.add('is-sel');
  }

  function flash(id) {
    const el = els.get(id);
    if (!el) return;
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    setTimeout(() => el.classList.remove('is-flash'), 650);
  }

  // Giữ token luôn nằm trong bàn kể cả khi đổi kích thước màn hình (PC ↔ mobile).
  function place(el, t) {
    el.style.left = `clamp(var(--half), ${t.x * 100}%, calc(100% - var(--half)))`;
    el.style.top = `clamp(var(--half), ${t.y * 100}%, calc(100% - var(--half)))`;
  }

  // ---------------------------------------------------------------- placement
  const boardRect = () => board.getBoundingClientRect();

  function visibleArea() {
    const r = boardRect();
    let vw = r.width;
    let vh = r.height;
    if (sheet) {
      const s = sheetEl.getBoundingClientRect();
      if (s.left > r.left + 40) vw = Math.max(140, s.left - r.left);
      else vh = Math.max(110, s.top - r.top);
    }
    return { r, vw, vh };
  }

  function freeSpot() {
    const { r, vw, vh } = visibleArea();
    const base = tokBase() * state.scale;
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 24; i++) {
      const spread = Math.min(1, 0.4 + i * 0.03); // nới dần nếu chỗ giữa đã kín
      const px = vw / 2 + (Math.random() - 0.5) * Math.min(vw, 360) * spread;
      const py = vh / 2 + (Math.random() - 0.5) * Math.min(vh, 300) * spread;
      let d = Infinity;
      for (const t of state.tokens) d = Math.min(d, Math.hypot(t.x * r.width - px, t.y * r.height - py));
      if (d > bestD) { bestD = d; best = { px, py }; }
      if (d > base * 1.3) break;
    }
    return { x: clamp(best.px / r.width, 0.03, 0.97), y: clamp(best.py / r.height, 0.03, 0.97) };
  }

  function spotNear(target) {
    const r = boardRect();
    const px = target.x * r.width;
    const py = target.y * r.height;
    let dx = r.width / 2 - px;
    let dy = r.height / 2 - py;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const base = tokBase() * state.scale;
    const rem = base * 0.64;
    const n = state.tokens.filter((t) => t.kind === 'reminder' && t.near === target.id).length;
    const dist = base / 2 + rem / 2 + 24 + n * (rem + 4); // chừa chỗ cho nhãn tên
    return { x: clamp((px + dx * dist) / r.width, 0.02, 0.98), y: clamp((py + dy * dist) / r.height, 0.02, 0.98) };
  }

  function nearestMain(t) {
    const r = boardRect();
    const lim = tokBase() * state.scale * 1.8;
    let best = null;
    let bd = Infinity;
    for (const o of state.tokens) {
      if (!isMain(o)) continue;
      const d = Math.hypot((o.x - t.x) * r.width, (o.y - t.y) * r.height);
      if (d < bd) { bd = d; best = o; }
    }
    return bd <= lim ? best : null;
  }

  function circleSpots(n) {
    const r = boardRect();
    const base = tokBase() * state.scale;
    const rx = 0.5 - (base * 0.62 + 10) / r.width;
    const ry = 0.5 - (base * 0.62 + 26) / r.height;
    return Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return { x: 0.5 + rx * Math.cos(a), y: 0.5 + ry * Math.sin(a) };
    });
  }

  // ---------------------------------------------------------------- token ops
  function addToken(props) {
    snap();
    const t = Object.assign({ id: uid(), mark: 'none', z: ++state.z }, props);
    state.tokens.push(t);
    render();
    flash(t.id);
    save();
    return t;
  }

  function addChar(c, spot = freeSpot()) {
    return addToken({ kind: 'char', charId: c.id, snap: snapOf(c), label: '', note: '', ...spot });
  }
  function addBlank() {
    const n = state.tokens.filter(isMain).length + 1;
    const t = addToken({ kind: 'blank', label: `${n}`, note: '', ...freeSpot() });
    toast('Đã thêm token trống — chạm để đặt tên');
    return t;
  }
  function addReminder(text, icon, target) {
    const spot = target ? spotNear(target) : freeSpot();
    return addToken({ kind: 'reminder', text, icon: icon || '', near: target?.id || null, ...spot });
  }

  function delToken(id) {
    const t = getTok(id);
    if (!t) return;
    snap();
    state.tokens = state.tokens.filter((x) => x.id !== id);
    for (const x of state.tokens) if (x.near === id) x.near = null;
    if (selectedId === id) selectedId = null;
    render();
    save();
    if (sheet?.type === 'editor' && sheet.id === id) closeSheet();
    toast(`Đã xoá “${tokName(t)}”`, true);
  }

  function arrangeCircle() {
    const mains = state.tokens.filter(isMain);
    if (!mains.length) return toast('Chưa có người chơi nào');
    snap();
    const ang = (t) => (Math.atan2(t.y - 0.5, t.x - 0.5) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    mains.sort((a, b) => ang(a) - ang(b));
    const spots = circleSpots(mains.length);
    mains.forEach((t, i) => {
      const dx = spots[i].x - t.x;
      const dy = spots[i].y - t.y;
      t.x = spots[i].x; t.y = spots[i].y;
      for (const r of state.tokens) {
        if (r.kind === 'reminder' && r.near === t.id) { r.x = clamp(r.x + dx, 0.02, 0.98); r.y = clamp(r.y + dy, 0.02, 0.98); }
      }
    });
    render();
    save();
    toast('Đã xếp vòng tròn');
  }

  function createPlayers(n) {
    if (state.tokens.length && !confirm(`Xoá toàn bộ token hiện tại và tạo bàn ${n} người chơi?`)) return;
    snap();
    state.tokens = circleSpots(n).map((p, i) => ({ id: uid(), kind: 'blank', label: `${i + 1}`, note: '', mark: 'none', z: ++state.z, ...p }));
    render();
    save();
    closeSheet();
    toast(`Đã tạo ${n} người chơi — chạm vào token để đặt tên / gán vai`);
  }

  // ---------------------------------------------------------------- drag & tap
  let drag = null;

  board.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const el = e.target.closest('.tok');
    if (!el) { drag = { empty: true, sx: e.clientX, sy: e.clientY }; return; }
    const t = getTok(el.dataset.id);
    if (!t) return;
    e.preventDefault();
    const r = boardRect();
    drag = {
      t, el, r, pid: e.pointerId, moved: false,
      sx: e.clientX, sy: e.clientY,
      ox: t.x * r.width - (e.clientX - r.left),
      oy: t.y * r.height - (e.clientY - r.top),
    };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });

  board.addEventListener('pointermove', (e) => {
    if (!drag || drag.empty || e.pointerId !== drag.pid) return;
    const { t, el, r } = drag;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      snap();
      t.z = ++state.z;
      el.style.zIndex = tokZ(t);
      el.classList.add('is-dragging');
      drag.followers = isMain(t)
        ? state.tokens.filter((x) => x.kind === 'reminder' && x.near === t.id).map((x) => ({ x, dx: x.x - t.x, dy: x.y - t.y }))
        : [];
    }
    t.x = clamp((e.clientX - r.left + drag.ox) / r.width, 0.01, 0.99);
    t.y = clamp((e.clientY - r.top + drag.oy) / r.height, 0.01, 0.99);
    place(el, t);
    for (const f of drag.followers) {
      f.x.x = clamp(t.x + f.dx, 0.01, 0.99);
      f.x.y = clamp(t.y + f.dy, 0.01, 0.99);
      const fe = els.get(f.x.id);
      if (fe) place(fe, f.x);
    }
  });

  function endDrag(e, cancelled) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.empty) {
      if (!cancelled && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 8 && sheet) closeSheet();
      return;
    }
    d.el.classList.remove('is-dragging');
    if (d.moved) {
      if (d.t.kind === 'reminder') d.t.near = nearestMain(d.t)?.id || null;
      save();
    } else if (!cancelled) {
      if (window.GrimoireApp?.onTokenTap?.(d.t.id)) return; // game đang chờ chọn người
      openEditor(d.t.id);
    }
  }
  board.addEventListener('pointerup', (e) => endDrag(e, false));
  board.addEventListener('pointercancel', (e) => endDrag(e, true));
  board.addEventListener('contextmenu', (e) => { if (e.target.closest('.tok')) e.preventDefault(); });

  // ---------------------------------------------------------------- sheets
  let sheet = null;

  function openSheet(o) {
    if (o.type !== 'editor' && !(o.targetId)) setSelected(null);
    sheet = o;
    renderSheet(false);
    sheetEl.classList.add('open');
    sheetEl.setAttribute('aria-hidden', 'false');
  }
  function closeSheet() {
    sheet = null;
    setSelected(null);
    sheetEl.classList.remove('open');
    sheetEl.setAttribute('aria-hidden', 'true');
    if (document.activeElement && sheetEl.contains(document.activeElement)) document.activeElement.blur();
  }
  function goBack() {
    if (sheet?.back) openSheet(sheet.back);
    else closeSheet();
  }
  function openEditor(id) {
    setSelected(id);
    openSheet({ type: 'editor', id });
  }

  function renderSheet(keepScroll = true) {
    if (!sheet) return;
    const st = sheetBody.scrollTop;
    const out = SHEETS[sheet.type](sheet);
    if (!out) return;
    sheetEl.dataset.type = sheet.type;
    sheetTitle.textContent = out.title;
    sheetBack.hidden = !sheet.back;
    sheetBody.innerHTML = out.html;
    sheetBody.scrollTop = keepScroll ? st : 0;
    out.after?.();
  }

  const markButtons = (cur) => `<div class="marks">${MARKS.map((m) =>
    `<button data-act="mark" data-mark="${m.id}" class="${(cur || 'none') === m.id ? 'on' : ''}"><i class="dot mk-${m.id}"></i>${m.label}</button>`).join('')}</div>`;

  const pickBtn = (c, on, tools = '') =>
    `<div class="pick ${on ? 'is-on' : ''} team-${c.team}" data-act="pickChar" data-id="${esc(c.id)}" role="button" tabindex="0">
      <span class="pick__ico">${esc(c.icon || D.TEAMS[c.team]?.icon || '❔')}</span>
      <span class="pick__txt"><b style="color:var(--team)">${esc(c.name)}</b>${c.ability ? `<small>${esc(c.ability)}</small>` : ''}</span>
      ${tools}
    </div>`;

  function groupedChars(list, onBoard, toolsFn) {
    if (!list.length) return '<p class="muted">Không có nhân vật nào.</p>';
    return D.TEAM_ORDER.map((team) => {
      const items = list.filter((c) => c.team === team);
      if (!items.length) return '';
      const tm = D.TEAMS[team];
      return `<h3 class="grp team-${team}">${tm.label} <small>${tm.vi} · ${items.length}</small></h3>
        <div class="picks">${items.map((c) => pickBtn(c, onBoard.has(c.id), toolsFn ? toolsFn(c) : '')).join('')}</div>`;
    }).join('');
  }

  function pickListHtml() {
    const q = fold(sheet.q || '').trim();
    const list = q
      ? allChars().filter((c) => fold(c.name).includes(q) || fold(c.ability).includes(q))
      : charsForScript(state.script);
    const onBoard = new Set(state.tokens.filter((t) => t.kind === 'char').map((t) => t.charId));
    return groupedChars(list, onBoard);
  }

  function scriptOptions() {
    const opts = [...D.SCRIPTS];
    if (state.imported) opts.unshift({ id: 'imported', name: `📜 ${state.imported.name}` });
    return opts.map((s) => `<option value="${s.id}" ${state.script === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  }

  const SHEETS = {
    // ---------- picker (add / assign / attach)
    picker(o) {
      const target = o.targetId ? getTok(o.targetId) : null;
      const tabs = o.mode === 'assign' ? [['chars', '🎭 Nhân vật'], ['custom', '✍️ Tự tạo']]
        : o.mode === 'attach' ? [['reminders', '🔖 Nhắc nhở']]
          : [['chars', '🎭 Nhân vật'], ['reminders', '🔖 Nhắc nhở'], ['custom', '✍️ Tự tạo']];
      if (!tabs.some(([k]) => k === o.tab)) o.tab = tabs[0][0];
      const title = o.mode === 'assign' ? `Gán vai cho ${playerName(target)}`
        : o.mode === 'attach' ? `Nhắc nhở cạnh ${playerName(target)}` : 'Thêm token';
      let body = '';
      if (tabs.length > 1) body += `<div class="tabs">${tabs.map(([k, l]) => `<button data-act="tab" data-tab="${k}" class="${o.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;

      if (o.tab === 'chars') {
        body += `<div class="row">
            <select data-bind="script" aria-label="Script">${scriptOptions()}</select>
            <input type="search" data-bind="q" placeholder="Tìm tên / năng lực…" value="${esc(o.q || '')}" aria-label="Tìm">
          </div>
          <div id="pick-list" class="stack">${pickListHtml()}</div>`;
      } else if (o.tab === 'reminders') {
        const onBoard = [];
        const seen = new Set();
        for (const t of state.tokens) {
          if (t.kind !== 'char') continue;
          const c = tokChar(t);
          if (!c || !c.r?.length || seen.has(t.charId)) continue;
          seen.add(t.charId);
          onBoard.push(c);
        }
        const chip = (text, icon) => `<button class="chip" data-act="pickRem" data-text="${esc(text)}" data-icon="${esc(icon || '')}">${icon ? `<span>${esc(icon)}</span>` : ''}${esc(text)}</button>`;
        body += `<form class="row" data-form="customRem">
            <input type="text" name="text" placeholder="Viết nhắc nhở riêng…" maxlength="28" autocomplete="off">
            <button class="btn primary" type="submit">Thêm</button>
          </form>`;
        if (custom.reminders.length) {
          body += `<h3>Đã lưu</h3><div class="chips">${custom.reminders.map((r) =>
            `<span class="chip-wrap">${chip(r)}<button class="chip" data-act="delRem" data-text="${esc(r)}" title="Xoá khỏi danh sách">✕</button></span>`).join('')}</div>`;
        }
        if (onBoard.length) {
          body += `<h3>Của nhân vật trên bàn</h3>${onBoard.map((c) => `<div class="chips">${c.r.map((r) => chip(r, c.icon)).join('')}</div>`).join('')}`;
        }
        body += `<h3>Chung</h3><div class="chips">${D.REMINDERS.map((r) => chip(r.text, r.icon)).join('')}</div>`;
      } else {
        const onBoard = new Set(state.tokens.filter((t) => t.kind === 'char').map((t) => t.charId));
        body += `<div class="grid2">
            <button class="btn primary" data-act="newCustom">＋ Tạo nhân vật</button>
            <button class="btn" data-act="openImportScript">📜 Nhập script JSON</button>
          </div>`;
        body += custom.chars.length
          ? groupedChars(custom.chars, onBoard, (c) => `<span class="pick__tools">
              <button class="icon-btn" data-act="editCustom" data-id="${esc(c.id)}" title="Sửa">✏️</button>
              <button class="icon-btn" data-act="delCustom" data-id="${esc(c.id)}" title="Xoá">🗑</button></span>`)
          : '<p class="muted">Chưa có nhân vật tự tạo. Nhân vật tự tạo được lưu trong trình duyệt này.</p>';
      }
      return { title, html: body };
    },

    // ---------- token editor
    editor(o) {
      const t = getTok(o.id);
      if (!t) { closeSheet(); return null; }
      const c = t.kind === 'char' ? tokChar(t) : null;
      const title = c ? `${c.icon || ''} ${c.name}` : t.kind === 'blank' ? '⚪ Token trống' : `🔖 ${t.text || 'Nhắc nhở'}`;
      let h = '';
      if (isMain(t)) {
        h += `<label class="field">Tên người chơi
          <input type="text" data-bind="label" value="${esc(t.label || '')}" placeholder="VD: Huy, ghế 3…" maxlength="24" autocomplete="off"></label>`;
      } else {
        h += `<label class="field">Nội dung nhắc nhở
          <input type="text" data-bind="text" value="${esc(t.text || '')}" maxlength="28" autocomplete="off"></label>`;
      }
      h += `<div class="field" style="font-size:13px;color:var(--muted)">Đánh dấu</div>${markButtons(t.mark)}`;
      if (c?.ability) h += `<p class="ability team-${c.team}"><b style="color:var(--team)">${esc(D.TEAMS[c.team]?.label || '')}</b> · ${esc(c.ability)}</p>`;
      if (isMain(t)) {
        h += `<div class="grid2">
          <button class="btn" data-act="assign">🎭 ${c ? 'Đổi vai' : 'Gán vai'}</button>
          ${c ? '<button class="btn" data-act="unassign">⚪ Về token trống</button>' : ''}
          <button class="btn ${t.dead ? 'on' : ''}" data-act="toggleDead">${t.dead ? '💀 Đã chết' : '❤️ Còn sống'}</button>
          ${t.dead ? `<button class="btn ${t.voteUsed ? 'on' : ''}" data-act="toggleVote">${t.voteUsed ? '🗳 Đã dùng phiếu ma' : '🗳 Còn phiếu ma'}</button>` : ''}
          <button class="btn" data-act="attach">🔖 Thêm nhắc nhở</button>
          <button class="btn" data-act="dup">⧉ Nhân bản</button>
        </div>
        <label class="field">Ghi chú về người này
          <textarea data-bind="note" rows="4" placeholder="Claim gì, nói gì, đề cử ai, bỏ phiếu ra sao…">${esc(t.note || '')}</textarea></label>`;
      } else {
        const host = t.near ? getTok(t.near) : null;
        if (host) h += `<p class="muted">Đang gắn với: <b>${esc(playerName(host))}</b> (di chuyển cùng người này)</p>`;
        h += `<div class="grid2"><button class="btn" data-act="dup">⧉ Nhân bản</button></div>`;
      }
      h += `<button class="btn danger" data-act="del">🗑 Xoá token này</button>`;
      return { title, html: h };
    },

    // ---------- notes
    notes() {
      const withNotes = state.tokens.filter((t) => isMain(t) && t.note);
      let h = `<div class="grid2">
          <button class="btn" data-act="addNight">🌙 + Đêm ${state.night + 1}</button>
          <button class="btn" data-act="addDay">☀️ + Ngày ${state.day + 1}</button>
        </div>
        <textarea class="notes-area" id="notes-area" data-bind="notes" placeholder="Ghi chú cho Storyteller / diễn biến ván: ai claim gì, thông tin đêm, đề cử, bỏ phiếu…">${esc(state.notes)}</textarea>`;
      if (withNotes.length) {
        h += `<h3>Ghi chú theo người chơi</h3><div class="pnotes">${withNotes.map((t) =>
          `<button class="pnote" data-act="openTok" data-id="${t.id}"><b>${esc(playerName(t))}${t.kind === 'char' ? ` · ${esc(tokName(t))}` : ''}</b><span>${esc(t.note)}</span></button>`).join('')}</div>`;
      }
      return { title: '📝 Ghi chú Storyteller', html: h };
    },

    // ---------- players
    players(o) {
      const n = o.n;
      return {
        title: '👥 Người chơi',
        html: `<label class="field">Số người chơi
            <input type="number" min="3" max="20" inputmode="numeric" data-bind="pcount" value="${n}"></label>
          <div id="setup-box">${setupHtml(n)}</div>
          <button class="btn primary" data-act="makePlayers">Tạo bàn mới với <span id="pc-label">${n}</span> người</button>
          <hr>
          <div class="grid2">
            <button class="btn" data-act="addBlank">⚪ + 1 người</button>
            <button class="btn" data-act="arrange">⭕ Xếp vòng tròn</button>
          </div>
          <p class="muted">“Xếp vòng tròn” giữ thứ tự chỗ ngồi hiện tại (theo chiều kim đồng hồ từ trên cùng) và kéo theo các nhắc nhở đang gắn với từng người.</p>`,
      };
    },

    // ---------- clear
    clear() {
      const cnt = (f) => state.tokens.filter(f).length;
      return {
        title: '🧹 Xoá token',
        html: `<button class="btn" data-act="clearReminders">🔖 Xoá tất cả nhắc nhở (${cnt((t) => t.kind === 'reminder')})</button>
          <button class="btn" data-act="clearMarks">🎨 Bỏ hết màu đánh dấu</button>
          <button class="btn" data-act="clearDead">❤️ Hồi sinh tất cả</button>
          <button class="btn" data-act="clearRoles">⚪ Đưa mọi người về token trống (giữ tên)</button>
          <hr>
          <button class="btn danger" data-act="newGame">🔄 Ván mới — giữ người chơi, xoá vai, nhắc nhở & ghi chú</button>
          <button class="btn danger" data-act="clearAll">🗑 Xoá toàn bộ token (${state.tokens.length})</button>
          <p class="muted">Lỡ tay? Bấm ↶ Hoàn tác ở góc trên.</p>`,
      };
    },

    // ---------- custom character form
    customForm(o) {
      const c = o.editId ? custom.chars.find((x) => x.id === o.editId) : null;
      const teamOpts = D.TEAM_ORDER.map((k) => `<option value="${k}" ${(c?.team || 'townsfolk') === k ? 'selected' : ''}>${D.TEAMS[k].label} — ${D.TEAMS[k].vi}</option>`).join('');
      return {
        title: c ? `✏️ Sửa ${c.name}` : '✍️ Tạo nhân vật',
        html: `<form class="stack" data-form="customChar">
            <div class="row" style="align-items:flex-end">
              <label class="field" style="width:84px;flex:none">Icon
                <input type="text" name="icon" value="${esc(c?.icon || '')}" placeholder="🦊" maxlength="4" style="text-align:center"></label>
              <label class="field" style="flex:1">Tên nhân vật
                <input type="text" name="name" value="${esc(c?.name || '')}" required maxlength="30" autocomplete="off"></label>
            </div>
            <label class="field">Phe
              <select name="team">${teamOpts}</select></label>
            <label class="field">Năng lực
              <textarea name="ability" rows="3" maxlength="400">${esc(c?.ability || '')}</textarea></label>
            <label class="field">Nhắc nhở đi kèm (cách nhau bằng dấu phẩy)
              <input type="text" name="r" value="${esc((c?.r || []).join(', '))}" placeholder="VD: Bị độc, Mất năng lực" autocomplete="off"></label>
            <label class="field">🌙 Đêm đầu thức dậy
              <select name="firstNight">${nightOptions('first', c)}</select></label>
            <label class="field">🌘 Các đêm sau thức dậy
              <select name="otherNight">${nightOptions('other', c)}</select></label>
            <button class="btn primary" type="submit">💾 Lưu nhân vật</button>
          </form>`,
        after: () => { if (!c) sheetBody.querySelector('input[name="name"]')?.focus({ preventScroll: true }); },
      };
    },

    // ---------- import script
    importScript() {
      return {
        title: '📜 Nhập script',
        html: `<p class="muted">Dán JSON xuất từ Script Tool (mảng id nhân vật, có thể kèm <code>_meta</code> và nhân vật homebrew). Nhân vật homebrew sẽ được lưu vào mục “Tự tạo”.</p>
          <form class="stack" data-form="script">
            <textarea name="json" rows="8" placeholder='[{"id":"_meta","name":"Script của tôi"},"washerwoman","imp"]'></textarea>
            <div class="grid2">
              <button class="btn" type="button" data-act="pickScriptFile">📂 Chọn file…</button>
              <button class="btn primary" type="submit">Nhập</button>
            </div>
          </form>
          ${state.imported ? `<hr><p class="muted">Đang dùng: <b>${esc(state.imported.name)}</b> (${state.imported.ids.length} nhân vật)</p><button class="btn danger" data-act="dropScript">Bỏ script đã nhập</button>` : ''}`,
      };
    },

    // ---------- night order
    night(o) {
      const which = o.tab === 'other' ? 'other' : 'first';
      const done = new Set(state.nightChecks?.[which] || []);
      const mains = state.tokens.filter(isMain);
      const rows = [];
      const silent = [];

      // Gom người chơi theo nhân vật đang có trên bàn
      const holders = new Map();
      for (const t of state.tokens) {
        if (t.kind !== 'char') continue;
        const c = tokChar(t);
        if (!c) continue;
        if (!holders.has(t.charId)) holders.set(t.charId, { c, toks: [] });
        holders.get(t.charId).toks.push(t);
      }
      const byTeam = (teams) => mains.filter((t) => t.kind === 'char' && teams.includes(tokChar(t)?.team));

      let pool;
      if (o.src === 'script') {
        pool = charsForScript(state.script).filter((c) => c.team !== 'fabled')
          .map((c) => ({ c, toks: holders.get(c.id)?.toks || [] }));
      } else {
        pool = [...holders.values()];
      }
      for (const h of pool) {
        const pos = nightPos(h.c, which);
        if (pos > 0) rows.push({ key: h.c.id, pos, icon: h.c.icon, name: h.c.name, team: h.c.team, text: nightText(h.c, which), toks: h.toks });
        else silent.push(h.c.name);
      }
      // Các bước cố định của Storyteller
      const specials = which === 'first' ? ['dusk', '_minion', '_demon', 'dawn'] : ['dusk', 'dawn'];
      for (const id of specials) {
        const s = D.NIGHT_SPECIAL[id];
        const toks = id === '_minion' ? byTeam(['minion']) : id === '_demon' ? byTeam(['demon']) : [];
        rows.push({ key: id, pos: NIGHT_POS[which].get(id), icon: s.icon, name: s.name, text: s.text, toks, special: true });
      }
      rows.sort((a, b) => a.pos - b.pos);

      const who = (toks) => toks.map((t) =>
        `<button class="chip sm ${t.dead ? 'is-dead' : ''}" data-act="nightOpen" data-id="${t.id}">${t.dead ? '💀 ' : ''}${esc(t.label || '?')}</button>`).join('');
      const list = rows.map((r) => {
        const allDead = !r.special && r.toks.length > 0 && r.toks.every((t) => t.dead);
        const isDone = done.has(r.key);
        return `<div class="nrow ${isDone ? 'is-done' : ''} ${allDead ? 'is-dead' : ''} ${r.special ? 'is-special' : ''} ${r.team ? `team-${r.team}` : ''}">
            <button class="nchk" data-act="nightCheck" data-key="${esc(r.key)}" aria-pressed="${isDone}" title="Đánh dấu đã gọi">${isDone ? '✓' : ''}</button>
            <span class="pick__ico">${esc(r.icon || '❔')}</span>
            <div class="nrow__txt">
              <b style="color:var(--team, inherit)">${esc(r.name)}${allDead ? ' <small>(đã chết)</small>' : ''}</b>
              ${r.toks.length ? `<span class="chips">${who(r.toks)}</span>` : ''}
              <small>${esc(r.text)}</small>
            </div>
          </div>`;
      }).join('');

      const total = rows.length;
      const doneCount = rows.filter((r) => done.has(r.key)).length;
      let h = `<div class="tabs">
          <button data-act="tab" data-tab="first" class="${which === 'first' ? 'on' : ''}">🌙 Đêm đầu</button>
          <button data-act="tab" data-tab="other" class="${which === 'other' ? 'on' : ''}">🌘 Các đêm sau</button>
        </div>
        <div class="row">
          <div class="tabs" style="flex:1">
            <button data-act="nightSrc" data-src="board" class="${o.src !== 'script' ? 'on' : ''}">Trên bàn</button>
            <button data-act="nightSrc" data-src="script" class="${o.src === 'script' ? 'on' : ''}">Cả script</button>
          </div>
          <button class="btn" data-act="nightReset" title="Bỏ hết dấu ✓" ${doneCount ? '' : 'disabled'}>↺ ${doneCount}/${total}</button>
        </div>`;
      if (o.src !== 'script' && !holders.size) h += '<p class="muted">Chưa có token nhân vật nào trên bàn. Gán vai cho người chơi, hoặc chọn “Cả script” để xem thứ tự của cả script.</p>';
      h += `<div class="nlist">${list}</div>`;
      if (silent.length) h += `<p class="muted">Không thức dậy ${which === 'first' ? 'đêm đầu' : 'các đêm sau'}: ${esc(silent.join(', '))}</p>`;
      h += '<p class="muted">Chạm ô vuông để đánh dấu đã gọi. Chạm tên người chơi để mở token của họ.</p>';
      return { title: '🌙 Thứ tự đêm', html: h };
    },

    // ---------- menu
    menu() {
      return {
        title: '⚙️ Cài đặt',
        html: `<label class="field">Kích thước token: <b id="scale-val">${Math.round(state.scale * 100)}%</b>
            <input type="range" min="0.6" max="1.8" step="0.05" value="${state.scale}" data-bind="scale"></label>
          <hr>
          <div class="grid2">
            <button class="btn" data-act="exportJson">⬇️ Xuất ván (JSON)</button>
            <button class="btn" data-act="importJson">⬆️ Nhập ván</button>
          </div>
          <button class="btn" data-act="openImportScript">📜 Nhập script JSON</button>
          <hr>
          <h3>Cách dùng</h3>
          <ul class="help">
            <li><b>Chạm</b> token để sửa: tên, màu, vai, chết, ghi chú.</li>
            <li><b>Kéo</b> để di chuyển. Nhắc nhở đặt sát một người sẽ đi theo người đó.</li>
            <li>Màu viền: <b style="color:var(--mk-green)">xanh lá</b> = chắc chắn, <b>trắng</b> = đoán, <b style="color:var(--mk-yellow)">vàng</b> = tự nhận, <b style="color:var(--mk-red)">đỏ</b> = nghi ngờ.</li>
            <li>Chạm chỗ trống trên bàn để đóng bảng. Esc để đóng, Ctrl/⌘+Z để hoàn tác, Delete để xoá token đang chọn.</li>
            <li>Mọi thứ tự lưu trong trình duyệt (localStorage) — không gửi đi đâu cả.</li>
          </ul>`,
      };
    },
  };

  // Lựa chọn vị trí trong thứ tự đêm cho nhân vật tự tạo: "Sau <nhân vật>" = vị trí + 0.5
  function nightOptions(which, c) {
    const cur = c ? nightPos(c, which) : 0;
    const list = which === 'first' ? D.FIRST_NIGHT : D.OTHER_NIGHT;
    let found = cur === 0;
    const opts = [`<option value="0" ${cur === 0 ? 'selected' : ''}>Không thức dậy</option>`];
    list.forEach((id, i) => {
      if (id === 'dawn') return;
      const ref = D.NIGHT_SPECIAL[id] || BUILTIN.get(id);
      if (!ref) return;
      const v = i + 1.5;
      if (v === cur) found = true;
      opts.push(`<option value="${v}" ${v === cur ? 'selected' : ''}>Sau ${esc(ref.name)}</option>`);
    });
    if (!found) opts.splice(1, 0, `<option value="${cur}" selected>Giữ vị trí hiện tại (#${cur})</option>`);
    return opts.join('');
  }

  function setupHtml(n) {
    const s = D.SETUP[clamp(n, 5, 15)];
    if (!s || n < 5) return '<p class="muted">Cần ít nhất 5 người chơi cho bảng phân vai chuẩn.</p>';
    const extra = n > 15 ? `<p class="muted">+${n - 15} người nên chơi Traveller.</p>` : '';
    return `<div class="setup">
        <div class="g"><b>${s[0]}</b>Townsfolk</div><div class="g"><b>${s[1]}</b>Outsider</div>
        <div class="e"><b>${s[2]}</b>Minion</div><div class="e"><b>${s[3]}</b>Demon</div>
      </div>${extra}`;
  }

  // ---------------------------------------------------------------- input bindings
  let pendingSnap = false;
  sheetBody.addEventListener('focusin', (e) => { if (e.target.dataset?.bind) pendingSnap = true; });
  const snapOnce = () => { if (pendingSnap) { snap(); pendingSnap = false; } };

  const BIND = {
    label(v) { const t = getTok(sheet.id); if (!t) return; snapOnce(); t.label = v; paint(null, t); save(); },
    text(v) { const t = getTok(sheet.id); if (!t) return; snapOnce(); t.text = v; paint(null, t); save(); sheetTitle.textContent = `🔖 ${v || 'Nhắc nhở'}`; },
    note(v) { const t = getTok(sheet.id); if (!t) return; snapOnce(); t.note = v; paint(null, t); save(); },
    notes(v) { snapOnce(); state.notes = v; save(); },
    q(v) { sheet.q = v; const l = $('#pick-list'); if (l) l.innerHTML = pickListHtml(); },
    script(v) { state.script = v; sheet.q = ''; save(); renderSheet(false); },
    scale(v) { state.scale = +v; board.style.setProperty('--scale', state.scale); $('#scale-val').textContent = `${Math.round(state.scale * 100)}%`; save(); },
    pcount(v) {
      const n = clamp(parseInt(v, 10) || 0, 0, 20);
      sheet.n = n;
      $('#setup-box').innerHTML = setupHtml(n);
      $('#pc-label').textContent = n;
    },
  };
  sheetBody.addEventListener('input', (e) => {
    const b = e.target.dataset?.bind;
    if (b && BIND[b] && sheet) BIND[b](e.target.value, e.target);
  });

  // ---------------------------------------------------------------- forms
  const FORMS = {
    customRem(fd, form) {
      const text = String(fd.get('text') || '').trim();
      if (!text) return;
      if (!custom.reminders.includes(text)) { custom.reminders.unshift(text); saveCustom(); }
      form.reset();
      placeReminder(text, '');
    },
    customChar(fd) {
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const team = String(fd.get('team') || 'townsfolk');
      const data = {
        name, team,
        icon: String(fd.get('icon') || '').trim() || D.TEAMS[team]?.icon || '❔',
        ability: String(fd.get('ability') || '').trim(),
        r: String(fd.get('r') || '').split(',').map((s) => s.trim()).filter(Boolean),
        firstNight: Number(fd.get('firstNight')) || 0,
        otherNight: Number(fd.get('otherNight')) || 0,
        edition: 'custom',
      };
      const editId = sheet.editId;
      if (editId) {
        const c = custom.chars.find((x) => x.id === editId);
        Object.assign(c, data);
        for (const t of state.tokens) if (t.charId === editId) { t.snap = snapOf(c); paint(null, t); }
        save();
        toast(`Đã lưu “${name}”`);
      } else {
        custom.chars.push({ id: `c_${uid()}`, ...data });
        toast(`Đã tạo “${name}”`);
      }
      saveCustom();
      goBack();
    },
    script(fd) {
      const text = String(fd.get('json') || '').trim();
      if (!text) return toast('Hãy dán JSON hoặc chọn file');
      importScript(text);
    },
  };
  sheetBody.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    FORMS[f.dataset.form]?.(new FormData(f), f);
  });

  function placeReminder(text, icon) {
    const target = sheet?.mode === 'attach' ? getTok(sheet.targetId) : null;
    addReminder(text, icon, target);
    if (target) { toast(`Đã gắn “${text}” cho ${playerName(target)}`); openEditor(target.id); }
    else toast(`Đã thêm “${text}”`);
  }

  function importScript(text) {
    let arr;
    try { arr = JSON.parse(text); } catch { return toast('JSON không hợp lệ'); }
    if (!Array.isArray(arr)) return toast('Script phải là một mảng JSON');
    let name = 'Script đã nhập';
    const ids = [];
    let added = 0;
    for (const e of arr) {
      if (typeof e === 'string') { const b = BUILTIN.get(D.norm(e)); if (b) ids.push(b.id); continue; }
      if (!e || typeof e !== 'object') continue;
      if (e.id === '_meta') { name = e.name || name; continue; }
      const b = BUILTIN.get(D.norm(e.id));
      if (b && !e.ability) { ids.push(b.id); continue; }
      if (e.name && e.team) {
        let team = String(e.team).toLowerCase();
        if (team === 'traveler') team = 'traveller';
        if (!D.TEAMS[team]) team = 'townsfolk';
        const id = `x_${D.norm(e.id || e.name)}`;
        const data = {
          id, name: e.name, team, icon: D.TEAMS[team].icon, ability: e.ability || '',
          r: Array.isArray(e.reminders) ? e.reminders : [], edition: 'custom',
          // Script tool dùng thang số riêng; chỉ gần đúng với thứ tự ở đây.
          firstNight: Number(e.firstNight) || 0, otherNight: Number(e.otherNight) || 0,
          firstNightReminder: e.firstNightReminder || '', otherNightReminder: e.otherNightReminder || '',
        };
        const i = custom.chars.findIndex((c) => c.id === id);
        if (i >= 0) custom.chars[i] = { ...data, icon: custom.chars[i].icon || data.icon };
        else { custom.chars.push(data); added++; }
        ids.push(id);
      } else if (b) ids.push(b.id);
    }
    if (!ids.length) return toast('Không nhận ra nhân vật nào trong script');
    state.imported = { name, ids };
    state.script = 'imported';
    saveCustom();
    save();
    toast(`Đã nhập “${name}”: ${ids.length} nhân vật${added ? `, ${added} homebrew` : ''}`);
    openSheet({ type: 'picker', mode: 'add', tab: 'chars' });
  }

  // ---------------------------------------------------------------- actions
  function withTok(fn) {
    return () => {
      const t = getTok(sheet?.id);
      if (t) fn(t);
    };
  }
  function bulk(fn, msg) {
    snap();
    fn();
    render();
    save();
    renderSheet();
    toast(msg, true);
  }

  const ACT = {
    close: closeSheet,
    back: goBack,
    undo,
    openMenu: () => openSheet({ type: 'menu' }),
    openPlayers: () => openSheet({ type: 'players', n: Math.max(5, state.tokens.filter(isMain).length || 8) }),
    openPicker: () => openSheet({ type: 'picker', mode: 'add', tab: 'chars' }),
    openReminders: () => openSheet({ type: 'picker', mode: 'add', tab: 'reminders' }),
    openNotes: () => openSheet({ type: 'notes' }),
    openClear: () => openSheet({ type: 'clear' }),
    openNight: () => openSheet({ type: 'night', tab: state.night >= 2 ? 'other' : 'first', src: 'board' }),
    nightSrc: (el) => { sheet.src = el.dataset.src; renderSheet(false); },
    nightCheck: (el) => {
      const which = sheet.tab === 'other' ? 'other' : 'first';
      const list = state.nightChecks[which];
      const i = list.indexOf(el.dataset.key);
      if (i >= 0) list.splice(i, 1); else list.push(el.dataset.key);
      save();
      renderSheet();
    },
    nightReset: () => { state.nightChecks[sheet.tab === 'other' ? 'other' : 'first'] = []; save(); renderSheet(); },
    nightOpen: (el) => { const back = sheet; setSelected(el.dataset.id); openSheet({ type: 'editor', id: el.dataset.id, back }); },
    openImportScript: () => openSheet({ type: 'importScript', back: sheet && sheet.type !== 'importScript' ? sheet : null }),
    addBlank: () => { const t = addBlank(); if (sheet?.type === 'players') renderSheet(); return t; },
    tab: (el) => { sheet.tab = el.dataset.tab; renderSheet(false); },

    pickChar: (el) => {
      const c = getChar(el.dataset.id);
      if (!c) return;
      if (sheet.mode === 'assign') {
        const t = getTok(sheet.targetId);
        if (!t) return closeSheet();
        snap();
        t.kind = 'char'; t.charId = c.id; t.snap = snapOf(c);
        render(); flash(t.id); save();
        openEditor(t.id);
      } else {
        addChar(c);
        toast(`Đã thêm ${c.icon || ''} ${c.name}`);
        const l = $('#pick-list');
        if (l) l.innerHTML = pickListHtml();
        else renderSheet();
      }
    },
    pickRem: (el) => placeReminder(el.dataset.text, el.dataset.icon),
    delRem: (el) => { custom.reminders = custom.reminders.filter((r) => r !== el.dataset.text); saveCustom(); renderSheet(); },

    newCustom: () => openSheet({ type: 'customForm', back: sheet }),
    editCustom: (el) => openSheet({ type: 'customForm', editId: el.dataset.id, back: sheet }),
    delCustom: (el) => {
      const c = custom.chars.find((x) => x.id === el.dataset.id);
      if (!c || !confirm(`Xoá nhân vật tự tạo “${c.name}”? Token đang có trên bàn vẫn được giữ lại.`)) return;
      custom.chars = custom.chars.filter((x) => x.id !== c.id);
      saveCustom();
      renderSheet();
    },
    pickScriptFile: () => $('#file-script').click(),
    dropScript: () => { state.imported = null; if (state.script === 'imported') state.script = 'tb'; save(); renderSheet(); toast('Đã bỏ script đã nhập'); },

    // editor
    mark: (el) => withTok((t) => { snap(); t.mark = el.dataset.mark; paint(null, t); save(); renderSheet(); })(),
    assign: withTok((t) => openSheet({ type: 'picker', mode: 'assign', tab: 'chars', targetId: t.id, back: { type: 'editor', id: t.id } })),
    unassign: withTok((t) => { snap(); t.kind = 'blank'; delete t.charId; delete t.snap; render(); save(); renderSheet(); }),
    toggleDead: withTok((t) => { snap(); t.dead = !t.dead; if (!t.dead) t.voteUsed = false; paint(null, t); save(); renderSheet(); }),
    toggleVote: withTok((t) => { snap(); t.voteUsed = !t.voteUsed; paint(null, t); save(); renderSheet(); }),
    attach: withTok((t) => openSheet({ type: 'picker', mode: 'attach', tab: 'reminders', targetId: t.id, back: { type: 'editor', id: t.id } })),
    dup: withTok((t) => {
      const r = boardRect();
      const copy = JSON.parse(JSON.stringify(t));
      delete copy.id;
      copy.x = clamp(t.x + 24 / r.width, 0.02, 0.98);
      copy.y = clamp(t.y + 24 / r.height, 0.02, 0.98);
      if (copy.kind === 'blank' || copy.kind === 'char') copy.label = copy.label ? `${copy.label} (2)` : '';
      const n = addToken(copy);
      openEditor(n.id);
    }),
    del: withTok((t) => delToken(t.id)),
    openTok: (el) => openEditor(el.dataset.id),

    // notes
    addNight: () => { state.nightChecks[state.night >= 1 ? 'other' : 'first'] = []; insertPhase(`🌙 ĐÊM ${++state.night}`); },
    addDay: () => insertPhase(`☀️ NGÀY ${++state.day}`),

    // players
    makePlayers: () => {
      const n = sheet.n;
      if (n < 1 || n > 20) return toast('Số người chơi từ 1 đến 20');
      createPlayers(n);
    },
    arrange: arrangeCircle,

    // clear
    clearReminders: () => bulk(() => { state.tokens = state.tokens.filter((t) => t.kind !== 'reminder'); }, 'Đã xoá nhắc nhở'),
    clearMarks: () => bulk(() => { for (const t of state.tokens) t.mark = 'none'; }, 'Đã bỏ màu đánh dấu'),
    clearDead: () => bulk(() => { for (const t of state.tokens) { t.dead = false; t.voteUsed = false; } }, 'Đã hồi sinh tất cả'),
    clearRoles: () => bulk(() => {
      for (const t of state.tokens) if (t.kind === 'char') { t.kind = 'blank'; delete t.charId; delete t.snap; }
    }, 'Đã đưa về token trống'),
    newGame: () => {
      if (!confirm('Bắt đầu ván mới? Giữ người chơi (tên, chỗ ngồi), xoá vai, màu, nhắc nhở và ghi chú.')) return;
      bulk(() => {
        state.tokens = state.tokens.filter(isMain).map((t) => ({
          id: t.id, kind: 'blank', label: t.label, note: '', mark: 'none', x: t.x, y: t.y, z: t.z,
        }));
        state.notes = ''; state.night = 0; state.day = 0; state.nightChecks = { first: [], other: [] };
      }, 'Ván mới đã sẵn sàng');
      closeSheet();
    },
    clearAll: () => {
      if (!state.tokens.length) return;
      if (!confirm(`Xoá toàn bộ ${state.tokens.length} token trên bàn?`)) return;
      bulk(() => { state.tokens = []; }, 'Đã xoá toàn bộ token');
    },

    // menu
    exportJson: () => {
      flushSave();
      const blob = new Blob([JSON.stringify({ app: 'grimoire-notes', v: 1, state, custom }, null, 2)], { type: 'application/json' });
      const d = new Date();
      const p = (x) => String(x).padStart(2, '0');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `botc-van-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    importJson: () => $('#file-game').click(),
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    fn(el);
  });
  sheetBody.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pick[data-act]')) { e.preventDefault(); e.target.click(); }
  });

  function insertPhase(header) {
    snap();
    const cur = state.notes.replace(/\s+$/, '');
    state.notes = `${cur}${cur ? '\n\n' : ''}${header}\n`;
    save();
    renderSheet();
    const ta = $('#notes-area');
    if (ta) {
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.scrollTop = ta.scrollHeight;
    }
  }

  // ---------------------------------------------------------------- files
  function readFile(input, cb) {
    input.addEventListener('change', () => {
      const f = input.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { cb(String(rd.result)); input.value = ''; };
      rd.readAsText(f);
    });
  }
  readFile($('#file-script'), (text) => {
    const ta = sheetBody.querySelector('textarea[name="json"]');
    if (ta) ta.value = text;
    importScript(text);
  });
  readFile($('#file-game'), (text) => {
    let obj;
    try { obj = JSON.parse(text); } catch { return toast('File không hợp lệ'); }
    if (!obj || !obj.state || !Array.isArray(obj.state.tokens)) return toast('Không phải file ván Grimoire Notes');
    if (!confirm('Thay ván hiện tại bằng ván trong file?')) return;
    snap();
    state = Object.assign(freshState(), obj.state);
    if (obj.custom?.chars) {
      for (const c of obj.custom.chars) if (!custom.chars.some((x) => x.id === c.id)) custom.chars.push(c);
      for (const r of obj.custom.reminders || []) if (!custom.reminders.includes(r)) custom.reminders.push(r);
      saveCustom();
    }
    render();
    save();
    closeSheet();
    toast('Đã nhập ván');
  });

  // ---------------------------------------------------------------- toast
  let toastTimer = 0;
  function toast(msg, withUndo = false) {
    toastEl.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button data-act="undo">Hoàn tác</button>' : ''}`;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), withUndo ? 4000 : 2200);
  }

  // ---------------------------------------------------------------- keyboard
  document.addEventListener('keydown', (e) => {
    const ae = document.activeElement;
    const inField = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !inField) { e.preventDefault(); undo(); return; }
    if (e.key === 'Escape') { if (inField) ae.blur(); else closeSheet(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !inField && selectedId) { e.preventDefault(); delToken(selectedId); }
  });

  // ---------------------------------------------------------------- API cho js/bot-game.js
  window.GrimoireApp = {
    esc, uid, toast, render, save, snap, flash, circleSpots, snapOf, getChar,
    getState: () => state,
    openSheet, closeSheet, renderSheet,
    currentSheet: () => sheet,
    sheetBody,
    SHEETS, ACT, FORMS,
    appendNotes(text) {
      const cur = state.notes.replace(/\s+$/, '');
      state.notes = `${cur}${cur ? '\n\n' : ''}${text}`;
      save();
    },
    onTokenTap: null,
  };

  // ---------------------------------------------------------------- boot
  // Sửa dữ liệu cũ / hỏng
  state.tokens = (state.tokens || []).filter((t) => t && t.id && t.kind).map((t) => ({
    ...t, x: clamp(+t.x || 0.5, 0, 1), y: clamp(+t.y || 0.5, 0, 1),
  }));
  state.z = Math.max(state.z || 1, ...state.tokens.map((t) => t.z || 1));
  if (state.script === 'imported' && !state.imported) state.script = 'tb';
  if (!state.nightChecks) state.nightChecks = { first: [], other: [] };
  render();
})();
