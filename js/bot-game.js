// Ván Trouble Brewing với bot: engine luật + popup lựa chọn + nối với bàn ghi chú.
(() => {
  'use strict';

  const A = window.GrimoireApp;
  const D = window.BOTC_DATA;
  const BOT = window.BOTC_BOT;
  if (!A || !D || !BOT) return;
  const Br = BOT.brain;
  const Sp = BOT.speech;
  const { TB, ARCHETYPES, TRAITS, NAMES } = BOT;
  const { TEAM_OF, isEvilRole, INFO_ROLES } = Br;
  const esc = A.esc;
  const CH = new Map(D.characters.map((c) => [c.id, c]));
  const roleTxt = (r) => `${Sp.ricon(r)} ${Sp.rname(r)}`;
  const rnd = Math.random;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const LS_KEY = 'botcnotes.botgame.v1';
  const GOOD_ROLES = [...TB.townsfolk, ...TB.outsider.filter((r) => r !== 'drunk')];

  // ---------------------------------------------------------------- state
  let g = load();
  let loopId = null;
  let paused = false;
  let fast = false;
  let speed = 1;
  let modal = null; // { spec, resolve, reject, picked: [], min }
  let ui = { roleOpen: true, openSeat: null };

  class Abort extends Error {}

  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!v || v.v !== 1) return null;
      attach(v);
      return v;
    } catch { return null; }
  }
  function attach(game) {
    Object.defineProperty(game, 'name', { value: (i) => (i === game.userSeat ? 'Bạn' : game.seats[i]?.name ?? '?'), enumerable: false, configurable: true });
  }
  function checkpoint() { try { localStorage.setItem(LS_KEY, JSON.stringify(g)); } catch { /* đầy bộ nhớ */ } }
  function drop() { try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ } }

  const S = (i) => g.seats[i];
  const U = () => g.seats[g.userSeat];
  const nm = (i) => g.name(i);
  const nmTo = (i) => (i === g.userSeat ? 'chính bạn' : nm(i)); // khi bot nói riêng với bạn
  const aliveIds = () => g.seats.map((_, i) => i).filter((i) => g.seats[i].alive);
  const impaired = (s) => s.role === 'drunk' || s.poisoned;
  const regEvil = (s) => (s.role === 'recluse' ? rnd() < 0.35 : s.role === 'spy' ? rnd() < 0.5 : isEvilRole(s.role));
  const regDemon = (s) => s.role === 'imp' || (s.role === 'recluse' && rnd() < 0.3);
  const needVotes = () => Math.ceil(aliveIds().length / 2);

  // ---------------------------------------------------------------- log & pacing
  function log(k, text, who) {
    g.log.push({ k, text, who, d: g.day, nt: g.night });
    if (g.log.length > 600) g.log.splice(0, g.log.length - 600);
    refresh();
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function guard(id) { if (!g || g.id !== id) throw new Abort(); }
  async function pace(ms = 900) {
    const id = g.id;
    if (fast) { await sleep(0); guard(id); return; }
    while (paused) { await sleep(200); guard(id); }
    await sleep(ms / speed);
    guard(id);
  }

  // ---------------------------------------------------------------- board sync
  function tokenSync(i, fn) {
    const st = A.getState();
    const t = st.tokens.find((x) => x.id === g.seats[i].tokenId);
    if (!t) return;
    fn(t);
    A.render();
    A.save();
  }
  function autofillClaim(i, role) {
    if (!g.opts.autofill || i === g.userSeat) return;
    const c = CH.get(role);
    if (!c) return;
    tokenSync(i, (t) => {
      if (t.kind === 'blank' || (t.kind === 'char' && t.mark === 'yellow' && t.auto)) {
        t.kind = 'char'; t.charId = role; t.snap = A.snapOf(c); t.mark = 'yellow'; t.auto = true;
      }
    });
  }
  const flashSeat = (i) => A.flash(g.seats[i].tokenId);

  // ---------------------------------------------------------------- new game
  function newGame(o) {
    const n = clamp(o.n, 7, 15);
    const counts = D.SETUP[n].slice();
    const minions = shuffle(TB.minion).slice(0, counts[2]);
    if (minions.includes('baron')) { counts[0] -= 2; counts[1] += 2; }
    const outs = shuffle(TB.outsider).slice(0, counts[1]);
    const towns = shuffle(TB.townsfolk).slice(0, counts[0]);
    const roles = shuffle([...towns, ...outs, ...minions, 'imp']);
    const userSeat = Math.floor(rnd() * n);
    const wantEvil = o.side === 'evil' || (o.side === 'random' && rnd() < (counts[2] + 1) / n);
    const okForUser = (r) => (wantEvil ? isEvilRole(r) : !isEvilRole(r));
    if (!okForUser(roles[userSeat])) {
      const j = roles.findIndex(okForUser);
      [roles[userSeat], roles[j]] = [roles[j], roles[userSeat]];
    }
    const inPlay = new Set(roles);
    const drunkFake = pick(TB.townsfolk.filter((r) => !inPlay.has(r)));
    const bluffPool = shuffle(TB.townsfolk.filter((r) => !inPlay.has(r) && r !== drunkFake));
    const bluffs = bluffPool.slice(0, 3);
    const names = shuffle(NAMES);
    const archKeys = Object.keys(ARCHETYPES);

    const seats = roles.map((role, i) => {
      const arch = i === userSeat ? null : (o.arch === 'random' ? pick(archKeys) : o.arch);
      const traits = {};
      if (arch) for (const tr of TRAITS) traits[tr.key] = clamp((ARCHETYPES[arch].traits[tr.key] ?? 50) + Math.round((rnd() - 0.5) * 16), 0, 100);
      return {
        name: i === userSeat ? 'Bạn' : names[i], arch, traits, role,
        believed: role === 'drunk' ? drunkFake : role,
        alive: true, ghost: true, poisoned: false, killedAtNight: false, killedTonight: false,
        slayerUsed: false, virginUsed: false, master: null, info: [], isUser: i === userSeat, tokenId: null, brain: null,
      };
    });
    const goodSeats = seats.map((_, i) => i).filter((i) => !isEvilRole(seats[i].role));

    g = {
      v: 1, id: A.uid(), n, userSeat, day: 0, night: 0, phase: 'night', seats, bluffs,
      redHerring: pick(goodSeats), protected: null, nightDeaths: [], lastExec: null, block: null, dayEnded: false,
      pub: { claims: {}, accusations: [], defenses: [], spoke: {}, votes: [] },
      log: [], winner: null, reason: '',
      opts: { rounds: clamp(o.rounds, 1, 3), autofill: o.autofill },
    };
    attach(g);
    g.seats.forEach((_, i) => Br.init(g, i));
    // Bluff cho phe ác: Quỷ lấy trước, Minion lấy phần còn lại
    const evilIds = shuffle(seats.map((_, i) => i).filter((i) => isEvilRole(seats[i].role))).sort((a, b) => (seats[b].role === 'imp') - (seats[a].role === 'imp'));
    const pool = [...bluffs];
    for (const i of evilIds) g.seats[i].brain.bluff = pool.shift() || pick(TB.townsfolk.filter((r) => r !== 'washerwoman'));

    // Bàn token: người dùng ngồi ở dưới cùng
    const st = A.getState();
    A.snap();
    const spots = A.circleSpots(n);
    st.tokens = seats.map((s, i) => {
      const spot = spots[(i - userSeat + Math.floor(n / 2) + n) % n];
      const id = A.uid();
      s.tokenId = id;
      const tok = { id, kind: 'blank', label: s.name, note: '', mark: 'none', z: ++st.z, ...spot };
      const showRole = s.isUser ? s.believed : (isEvilRole(U().role) && isEvilRole(s.role) ? s.role : null);
      if (showRole) Object.assign(tok, { kind: 'char', charId: showRole, snap: A.snapOf(CH.get(showRole)), mark: 'green' });
      return tok;
    });
    st.nightChecks = { first: [], other: [] };
    A.render();
    A.save();
    log('head', `🎲 Ván mới: ${n} người, Trouble Brewing. Bạn ngồi ở dưới cùng bàn.`);
    checkpoint();
    startLoop();
  }

  // ---------------------------------------------------------------- main loop
  async function startLoop() {
    if (!g || g.phase === 'over' || loopId === g.id) return;
    const id = g.id;
    loopId = id;
    refresh();
    try {
      while (g && g.id === id && g.phase !== 'over') {
        if (g.phase === 'night') await runNight(id);
        else await runDay(id);
      }
    } catch (e) {
      if (!(e instanceof Abort)) { console.error(e); A.toast(`⚠️ Lỗi ván chơi: ${e.message}`); }
    } finally {
      if (loopId === id) loopId = null;
      refresh();
    }
  }
  const emit = (ev) => g.seats.forEach((_, j) => Br.observe(g, j, ev));

  // ---------------------------------------------------------------- night
  async function runNight(id) {
    g.phase = 'night';
    checkpoint();
    g.night++;
    g.nightDeaths = [];
    g.protected = null;
    g.seats.forEach((s) => { s.killedTonight = false; });
    log('head', `🌙 Đêm ${g.night}`);
    const first = g.night === 1;
    const steps = first
      ? ['_evil', 'poisoner', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'spy']
      : ['poisoner', 'monk', 'imp', 'ravenkeeper', 'empath', 'fortuneteller', 'undertaker', 'butler', 'spy'];
    for (const step of steps) {
      await nightStep(step);
      guard(id);
      if (g.phase === 'over') return;
    }
    await pace(600);
    g.phase = 'day';
  }

  function priv(text) { log('priv', `🔒 ${text}`); }

  async function nightStep(role) {
    if (role === '_evil') {
      const u = U();
      if (isEvilRole(u.role)) {
        const mates = g.seats.map((s, i) => i).filter((i) => i !== g.userSeat && isEvilRole(S(i).role));
        priv(`Phe ác: ${mates.map((i) => `${nm(i)} (${roleTxt(S(i).role)})`).join(', ')}.`);
        if (u.role === 'imp') priv(`3 vai không có trong ván (để bluff): ${g.bluffs.map(roleTxt).join(', ')}.`);
      }
      return;
    }
    if (role === 'poisoner') g.seats.forEach((s) => { s.poisoned = false; });
    if (role === 'undertaker' && !(g.lastExec && g.lastExec.day === g.night - 1)) return;
    const actors = g.seats.map((_, i) => i).filter((i) => {
      const s = S(i);
      if (s.believed !== role) return false;
      return role === 'ravenkeeper' ? s.killedTonight : s.alive;
    });
    for (const i of actors) {
      const s = S(i);
      const real = s.role === role && !impaired(s);
      const isU = s.isUser;
      const ability = CH.get(role)?.ability || '';
      const askSeat = (title, filter, need = 1) => ask({
        title, sub: `${roleTxt(role)} · ${ability}`, seatPick: true, need,
        options: seatOptions(filter),
      });
      switch (role) {
        case 'poisoner': {
          const t = isU ? await askSeat('🧪 Đầu độc ai đêm nay?', (j) => S(j).alive && j !== i) : Br.choosePoison(g, i);
          if (t != null && real) S(t).poisoned = true;
          if (isU) priv(`Bạn đầu độc ${nm(t)}.`);
          break;
        }
        case 'monk': {
          const t = isU ? await askSeat('🙏 Bảo vệ ai khỏi Quỷ đêm nay?', (j) => S(j).alive && j !== i) : Br.chooseProtect(g, i);
          if (t != null && real) g.protected = t;
          if (isU) priv(`Bạn bảo vệ ${nm(t)}.`);
          break;
        }
        case 'imp': {
          const t = isU ? await askSeat('😈 Giết ai đêm nay? (chọn chính mình để truyền ngôi cho Minion)', (j) => S(j).alive) : Br.chooseKill(g, i);
          if (isU) priv(`Bạn chọn giết ${nm(t)}.`);
          resolveKill(i, t);
          break;
        }
        case 'ravenkeeper': {
          const t = isU ? await askSeat('🪶 Bạn đã chết đêm nay. Chọn 1 người để biết vai:', (j) => j !== i) : Br.chooseRaven(g, i);
          if (t == null) break;
          giveInfo(i, { type: 'reveal', how: 'ravenkeeper', a: t, role: S(t).role }, real);
          break;
        }
        case 'fortuneteller': {
          const pair = isU ? await askSeat('🔮 Soi 2 người:', () => true, 2) : Br.chooseFT(g, i);
          if (!pair || pair.length < 2) break;
          const [a, b] = pair;
          const yes = regDemon(S(a)) || regDemon(S(b)) || a === g.redHerring || b === g.redHerring;
          giveInfo(i, { type: 'ft', a, b, yes }, real);
          break;
        }
        case 'undertaker':
          giveInfo(i, { type: 'reveal', how: 'undertaker', a: g.lastExec.seat, role: S(g.lastExec.seat).role }, real);
          break;
        case 'butler': {
          const t = isU ? await askSeat('🤵 Chọn chủ của bạn (ngày mai chỉ giơ tay khi chủ giơ tay):', (j) => j !== i) : Br.chooseMaster(g, i);
          s.master = t;
          if (isU) priv(`Chủ của bạn: ${nm(t)}.`);
          break;
        }
        case 'spy':
          if (isU) giveInfo(i, { type: 'grimoire', list: g.seats.map((x, j) => [j, x.role]) }, true);
          break;
        default: {
          const info = trueInfo(role, i);
          if (info) giveInfo(i, info, real);
        }
      }
      if (!isU) await pace(120);
    }
  }

  function trueInfo(role, i) {
    const others = g.seats.map((_, j) => j).filter((j) => j !== i);
    const pairWith = (x) => { const y = pick(others.filter((j) => j !== x)); return rnd() < 0.5 ? { a: x, b: y } : { a: y, b: x }; };
    switch (role) {
      case 'washerwoman': {
        const x = pick(others.filter((j) => TEAM_OF[S(j).role] === 'townsfolk'));
        return x == null ? null : { type: 'pair', ...pairWith(x), role: S(x).role };
      }
      case 'librarian': {
        const x = pick(others.filter((j) => TEAM_OF[S(j).role] === 'outsider'));
        return x == null ? { type: 'none' } : { type: 'pair', ...pairWith(x), role: S(x).role };
      }
      case 'investigator': {
        const c = others.filter((j) => TEAM_OF[S(j).role] === 'minion' || (S(j).role === 'recluse' && rnd() < 0.3));
        const x = pick(c);
        if (x == null) return null;
        return { type: 'pair', ...pairWith(x), role: S(x).role === 'recluse' ? pick(TB.minion) : S(x).role };
      }
      case 'chef': {
        let cnt = 0;
        for (let j = 0; j < g.n; j++) if (regEvil(S(j)) && regEvil(S((j + 1) % g.n))) cnt++;
        return { type: 'chef', n: cnt };
      }
      case 'empath': {
        const [a, b] = Br.neighbors(g, i);
        if (a == null) return null;
        return { type: 'empath', a, b, n: [a, b].filter((x) => regEvil(S(x))).length };
      }
      default: return null;
    }
  }

  /** Thông tin sai khi người nhận say/bị độc (họ không biết). */
  function falsify(info, i) {
    const others = g.seats.map((_, j) => j).filter((j) => j !== i);
    const two = shuffle(others).slice(0, 2);
    switch (info.type) {
      case 'pair': return { ...info, a: two[0], b: two[1], role: pick(TB[TEAM_OF[info.role]] || TB.townsfolk) };
      case 'none': return { type: 'pair', a: two[0], b: two[1], role: pick(['saint', 'recluse', 'butler']) };
      case 'chef': return { ...info, n: pick([0, 1, 2].filter((x) => x !== info.n)) };
      case 'empath': return { ...info, n: pick([0, 1, 2].filter((x) => x !== info.n)) };
      case 'ft': return { ...info, yes: !info.yes };
      case 'reveal': return { ...info, role: pick([...TB.townsfolk, ...TB.outsider, ...TB.minion].filter((r) => r !== info.role)) };
      default: return info;
    }
  }

  function giveInfo(i, info, real) {
    const got = real ? info : falsify(info, i);
    const rec = { ...got, night: g.night, shared: false };
    S(i).info.push(rec);
    if (S(i).isUser) priv(`${roleTxt(S(i).believed)}: ${Sp.infoText(got, nm)}`);
  }

  function resolveKill(imp, t) {
    if (t == null) return;
    if (t === imp) {
      kill(t, 'starpass');
      const mins = aliveIds().filter((j) => TEAM_OF[S(j).role] === 'minion');
      const heir = mins.find((j) => S(j).role === 'scarletwoman') ?? pick(mins);
      if (heir != null) {
        S(heir).role = 'imp'; S(heir).believed = 'imp';
        if (S(heir).isUser) priv('Imp đã tự sát — BẠN trở thành Imp mới!');
      }
      g.nightDeaths.push(t);
      checkWin();
      return;
    }
    const v = S(t);
    const miss = () => { const b = S(imp).brain; b.failed = b.failed || {}; b.failed[t] = (b.failed[t] || 0) + 1; };
    if (!v.alive) return;
    if (g.protected === t || (v.role === 'soldier' && !impaired(v))) { miss(); return; }
    if (v.role === 'mayor' && !impaired(v) && rnd() < 0.5) {
      const alt = pick(aliveIds().filter((j) => j !== t && j !== imp && !isEvilRole(S(j).role)));
      if (alt == null || g.protected === alt) return;
      t = alt;
    }
    kill(t, 'night');
  }

  function kill(i, how) {
    const s = S(i);
    if (!s.alive) return;
    const before = aliveIds().length;
    s.alive = false;
    if (how === 'night' || how === 'starpass') { s.killedTonight = true; s.killedAtNight = true; }
    if (how === 'night') g.nightDeaths.push(i);
    tokenSync(i, (t) => { t.dead = true; });
    if (how === 'starpass') return;
    if (s.role === 'imp') {
      const sw = aliveIds().find((j) => S(j).role === 'scarletwoman' && !impaired(S(j)));
      if (sw != null && before >= 5) {
        S(sw).role = 'imp'; S(sw).believed = 'imp';
        if (S(sw).isUser) priv('Quỷ đã chết — bạn (Scarlet Woman) trở thành Imp!');
      }
    }
    checkWin();
  }

  function checkWin() {
    if (g.phase === 'over') return true;
    const alive = aliveIds();
    if (!alive.some((i) => S(i).role === 'imp')) return endGame('good', 'Quỷ đã chết.');
    if (alive.length <= 2) return endGame('evil', 'Chỉ còn 2 người sống.');
    if (alive.every((i) => isEvilRole(S(i).role))) return endGame('evil', 'Chỉ còn phe ác sống sót.');
    return false;
  }

  function endGame(w, reason) {
    g.winner = w; g.reason = reason; g.phase = 'over';
    const youWin = (w === 'evil') === isEvilRole(U().role);
    log('head', `${w === 'good' ? '😇 PHE TỐT' : '😈 PHE ÁC'} THẮNG — ${reason} ${youWin ? '🎉 Bạn thắng!' : '💀 Bạn thua.'}`);
    log('sys', `Vai thật: ${g.seats.map((s, i) => `${nm(i)} = ${roleTxt(s.role)}${s.role === 'drunk' ? ` (tưởng là ${Sp.rname(s.believed)})` : ''}`).join(' · ')}`);
    if (modal) closeModal(new Abort());
    checkpoint();
    openGameSheet();
    return true;
  }

  // ---------------------------------------------------------------- day
  async function runDay(id) {
    g.phase = 'day';
    checkpoint();
    g.day++;
    g.block = null;
    g.dayEnded = false;
    g.pub.spoke[g.day] = {};
    log('head', `☀️ Ngày ${g.day}`);
    if (g.day > 1) {
      log('death', g.nightDeaths.length ? `Đêm qua ${g.nightDeaths.map(nm).join(', ')} đã chết.` : 'Đêm qua không ai chết.');
      for (const d of g.nightDeaths) emit({ type: 'death', seat: d, cause: 'night' });
      if (g.nightDeaths.includes(g.userSeat)) A.toast('💀 Bạn đã chết — vẫn được nói và còn 1 phiếu ma.');
    }
    await pace(500);
    for (let r = 0; r < g.opts.rounds; r++) {
      log('sys', `💬 Thảo luận — vòng ${r + 1}/${g.opts.rounds}`);
      const order = shuffle(g.seats.map((_, i) => i));
      for (const i of order) {
        if (i === g.userSeat) await userTurn(r, false);
        else await botTurn(i, r, false);
        guard(id);
        if (g.phase === 'over') return;
      }
      if (r >= 1) {
        const quiet = aliveIds().filter((i) => !g.pub.spoke[g.day][i]);
        if (quiet.length) emit({ type: 'quiet', ids: quiet });
      }
    }
    await nominationPhase(id);
    guard(id);
    if (g.phase === 'over') return;
    endOfDay();
    if (g.phase !== 'over') { await pace(700); g.phase = 'night'; }
  }

  async function botTurn(i, round, forced) {
    const s = S(i);
    if (!s.alive && !forced && rnd() < 0.5) return;
    const acts = Br.dayTurn(g, i, { round, forced });
    if (!acts) return;
    for (const a of acts) await doAct(i, a, round);
  }

  /** Thực hiện một hành động công khai (bot hoặc bạn). */
  async function doAct(i, act, round) {
    const isU = i === g.userSeat;
    const tone = isU ? 'normal' : Br.tone(g, i);
    const { kind, target } = act;
    g.pub.spoke[g.day] = g.pub.spoke[g.day] || {};
    g.pub.spoke[g.day][i] = true;
    if (kind === 'whisper') return isU ? userWhisper(target) : botWhisper(i, target);
    if (kind === 'slay') return slayerShot(i, target);
    if (kind === 'claim' || kind === 'counterclaim') {
      g.pub.claims[i] = act.role;
      S(i).brain.claimed = act.role;
      autofillClaim(i, act.role);
    }
    if (kind === 'accuse' || kind === 'agree' || kind === 'deduce' || kind === 'nominate') g.pub.accusations.push({ by: i, target, day: g.day });
    if (kind === 'defend') g.pub.defenses.push({ by: i, target, day: g.day });
    log('say', Sp.line(kind, { ...act, n: nm, tone }), i);
    if (!isU) flashSeat(i);
    emit({ type: 'speech', by: i, kind: kind === 'nominate' ? 'accuse' : kind, target, role: act.role, info: act.info });
    await pace(isU ? 300 : 900);
    if (kind === 'question' && target != null && target !== i) {
      if (target === g.userSeat) await userTurn(round, true);
      else await botTurn(target, round, true);
    }
  }

  async function slayerShot(i, t) {
    const s = S(i);
    s.slayerUsed = true;
    log('say', Sp.line('slay', { target: t, n: nm, tone: i === g.userSeat ? 'normal' : Br.tone(g, i) }), i);
    await pace(1000);
    if (s.role === 'slayer' && !impaired(s) && regDemon(S(t)) && S(t).alive) {
      log('death', `💥 ${nm(t)} gục xuống chết!`);
      kill(t, 'slayer');
      emit({ type: 'death', seat: t, cause: 'slayer' });
    } else {
      log('sys', 'Không có gì xảy ra.');
      emit({ type: 'slaymiss', by: i, target: t });
    }
  }

  // ---------------------------------------------------------------- whispers
  async function botWhisper(i, t) {
    log('whisper', `🤫 ${nm(i)} kéo ${nm(t)} ra nói chuyện riêng.`);
    flashSeat(i);
    if (t === g.userSeat) return botWhisperUser(i);
    const ri = Br.revealRoleTo(g, i, t);
    const rt = Br.revealRoleTo(g, t, i);
    if (ri) Br.hearPrivateClaim(g, t, i, ri);
    if (rt) Br.hearPrivateClaim(g, i, t, rt);
    await pace(700);
  }

  async function botWhisperUser(i) {
    const s = S(i);
    const uEvil = isEvilRole(U().role);
    const mate = uEvil && isEvilRole(s.role);
    const sus = Br.topSuspect(g, i);
    let opener;
    if (mate) {
      opener = `Đồng đội! Mình là ${roleTxt(s.role)}, đang bluff ${roleTxt(s.brain.bluff)}. Ta dồn ${nm(sus)} nhé.`;
    } else {
      const r = Br.revealRoleTo(g, i, g.userSeat);
      const ev = Br.bestEvidence(g, i);
      opener = `${r ? `Mình là ${roleTxt(r)}. ` : 'Mình chưa muốn lộ vai. '}${sus != null ? `Mình đang nghi ${nmTo(sus)}${ev && ev.target === sus ? ` (${ev.reason})` : ''}. ` : ''}Bạn là vai gì?`;
    }
    priv(`${nm(i)} (riêng): “${opener}”`);
    flashSeat(i);
    const options = mate
      ? [{ icon: '👍', label: 'Đồng ý', value: 'ok' }, { icon: '🤐', label: 'Không trả lời', value: 'no' }]
      : [
        { icon: '🎭', label: `Nói thật: tôi là ${Sp.rname(U().believed)}`, desc: isEvilRole(U().role) ? 'Lộ vai phe ác — rủi ro!' : 'Vai bạn đang giữ', value: 'true' },
        { icon: '🃏', label: 'Nói một vai khác…', desc: 'Bluff — họ sẽ nghi nếu sau này bạn claim khác', value: 'fake' },
        { icon: '🤐', label: 'Không nói', desc: 'Họ có thể nghi bạn hơn một chút', value: 'no' },
      ];
    const c = await ask({ title: `🤫 ${nm(i)} nói riêng với bạn`, sub: `“${opener}”`, options });
    if (c === 'true' || c === 'fake') {
      let role = U().believed;
      if (c === 'fake') {
        role = await ask({ title: 'Bạn muốn nói mình là vai gì?', options: roleOptions() });
        if (role === '__back') role = null;
      }
      if (role) {
        Br.hearPrivateClaim(g, i, g.userSeat, role);
        priv(`Bạn (riêng với ${nm(i)}): “Tôi là ${roleTxt(role)}.”`);
        const reply = S(i).brain.s[g.userSeat] > S(i).brain.prior + 1 ? 'Hừm… để mình xem lại.' : 'Ok, mình nhớ rồi. Cảm ơn!';
        priv(`${nm(i)} (riêng): “${reply}”`);
      }
    } else if (c === 'no' && !mate) {
      Br.bump(g, i, g.userSeat, 0.2 + 0.2 * (S(i).traits.caution / 100));
      priv(`${nm(i)} (riêng): “Ờ… vậy thôi.”`);
    }
    await pace(300);
  }

  async function userWhisper(t) {
    log('whisper', `🤫 Bạn kéo ${nm(t)} ra nói chuyện riêng.`);
    const bot = S(t);
    const arch = ARCHETYPES[bot.arch];
    for (let turn = 0; turn < 5; turn++) {
      const hasInfo = U().info.length > 0 && !isEvilRole(U().role);
      const c = await ask({
        title: `🤫 Nói riêng với ${nm(t)}`,
        sub: `${arch.icon} ${arch.vi} — ${arch.desc}${bot.brain.claimed ? ` · đã claim ${roleTxt(bot.brain.claimed)}` : ''}`,
        options: [
          { icon: '❓', label: 'Hỏi vai của họ', value: 'askRole' },
          { icon: '🎭', label: 'Nói vai của tôi…', desc: 'Thật hay bluff tuỳ bạn', value: 'tellRole' },
          { icon: '🔍', label: 'Hỏi họ đang nghi ai', value: 'askSus' },
          { icon: '🎯', label: 'Nói tôi nghi một người…', value: 'tellSus' },
          ...(hasInfo ? [{ icon: '📜', label: 'Chia sẻ thông tin đêm của tôi', value: 'share' }] : []),
          { icon: '👋', label: 'Kết thúc nói chuyện', value: 'end' },
        ],
      });
      if (c === 'end') break;
      if (c === 'askRole') {
        const r = Br.revealRoleTo(g, t, g.userSeat);
        let msg = r ? `Mình là ${roleTxt(r)}.` : 'Mình chưa muốn nói vai lúc này.';
        if (r && !isEvilRole(bot.role) && r === bot.believed && bot.info.length) msg += ` Thông tin của mình: ${bot.info.map((x) => Sp.infoText(x, nm)).join(' ')}`;
        if (r && isEvilRole(bot.role) && bot.brain.fakeReports.length) msg += ` Mình biết: ${Sp.infoText(bot.brain.fakeReports[bot.brain.fakeReports.length - 1], nm)}`;
        priv(`${nm(t)} (riêng): “${msg}”`);
      } else if (c === 'tellRole') {
        const role = await ask({ title: 'Nói với họ bạn là vai gì?', options: roleOptions() });
        if (role === '__back') continue;
        Br.hearPrivateClaim(g, t, g.userSeat, role);
        priv(`Bạn (riêng): “Tôi là ${roleTxt(role)}.”`);
        const doubt = Br.belief(g, t, g.userSeat) > 0.55;
        priv(`${nm(t)} (riêng): “${doubt ? 'Thật không đấy…?' : 'Ok, mình tin bạn.'}”`);
      } else if (c === 'askSus') {
        const x = Br.topSuspect(g, t);
        const ev = Br.bestEvidence(g, t);
        priv(`${nm(t)} (riêng): “${x == null ? 'Chưa nghi ai.' : `Mình nghi ${nmTo(x)}${ev && ev.target === x ? ` — ${ev.reason}` : ''}.`}”`);
      } else if (c === 'tellSus') {
        const x = await ask({ title: 'Bạn nghi ai?', seatPick: true, options: [...seatOptions((j) => j !== t && j !== g.userSeat), backOpt()] });
        if (x === '__back') continue;
        const G = bot.traits.gullibility / 100;
        Br.bump(g, t, x, 0.5 * (0.3 + G) * Br.cred(g, t, g.userSeat));
        priv(`Bạn (riêng): “Tôi nghi ${nm(x)}.”`);
        priv(`${nm(t)} (riêng): “${Br.appear(g, t, x) > 0.5 ? 'Mình cũng thấy vậy.' : 'Mình chưa thấy vậy lắm.'}”`);
      } else if (c === 'share') {
        for (const info of U().info) Br.onReport(g, t, g.userSeat, info, Br.cred(g, t, g.userSeat) * 1.15);
        priv(`Bạn (riêng): “${U().info.map((x) => Sp.infoText(x, nm)).join(' ')}”`);
        priv(`${nm(t)} (riêng): “Cảm ơn, có ích đấy.”`);
      }
      await pace(200);
    }
  }

  // ---------------------------------------------------------------- your turn
  const backOpt = () => ({ icon: '←', label: 'Quay lại', value: '__back' });
  function roleOptions() {
    return [...GOOD_ROLES.map((r) => ({
      icon: Sp.ricon(r), label: Sp.rname(r), value: r,
      desc: r === U().believed ? '⭐ vai của bạn' : (g.pub.claims && Object.values(g.pub.claims).includes(r) ? 'đã có người claim' : ''),
    })), backOpt()];
  }

  function seatOptions(filter, extra) {
    const uEvil = isEvilRole(U().role);
    return g.seats.map((s, i) => {
      if (!filter(i)) return null;
      const notes = [];
      if (i !== g.userSeat && s.arch) notes.push(`${ARCHETYPES[s.arch].icon} ${ARCHETYPES[s.arch].vi}`);
      if (g.pub.claims[i]) notes.push(`nhận ${Sp.rname(g.pub.claims[i])}`);
      if (uEvil && i !== g.userSeat && isEvilRole(s.role)) notes.push('😈 đồng đội');
      if (!s.alive) notes.push(s.ghost ? '💀 còn phiếu ma' : '💀');
      if (extra) notes.push(extra(i));
      return { icon: i === g.userSeat ? '🙂' : '👤', label: nm(i), desc: notes.filter(Boolean).join(' · '), value: i };
    }).filter(Boolean);
  }

  async function userTurn(round, forced) {
    const u = U();
    for (;;) {
      const accOnMe = g.pub.accusations.filter((a) => a.day === g.day && a.target === g.userSeat);
      const lastAcc = [...g.pub.accusations].reverse().find((a) => a.day === g.day && a.by !== g.userSeat && a.target !== g.userSeat && S(a.target).alive);
      const myClaim = g.pub.claims[g.userSeat];
      const unshared = myClaim && myClaim === u.believed && !isEvilRole(u.role) ? u.info.filter((x) => !x.shared) : [];
      const lines = [];
      if (forced) lines.push('❓ Bạn vừa bị chất vấn — hãy trả lời!');
      if (accOnMe.length) lines.push(`🎯 Đang bị nghi bởi: ${[...new Set(accOnMe.map((a) => a.by))].map(nm).join(', ')}`);
      lines.push(myClaim ? `🎭 Bạn đã claim ${roleTxt(myClaim)}` : '🎭 Bạn chưa claim vai');
      const opts = [
        { icon: '🎭', label: myClaim ? 'Claim lại vai' : 'Claim vai', desc: 'Công khai vai — thật hay bluff', value: 'claim' },
        ...(unshared.length ? [{ icon: '📢', label: 'Công bố thông tin', desc: `${unshared.length} thông tin chưa nói`, value: 'report' }] : []),
        ...(myClaim && INFO_ROLES.has(myClaim) && (isEvilRole(u.role) || myClaim !== u.believed) ? [{ icon: '🃏', label: 'Bịa thông tin', desc: `Theo vai ${Sp.rname(myClaim)} đã claim`, value: 'fake' }] : []),
        ...(!forced ? [{ icon: '🤫', label: 'Nói chuyện riêng', desc: 'Hỏi vai, trao đổi nghi ngờ', value: 'whisper' }] : []),
        { icon: '🎯', label: 'Buộc tội', value: 'accuse' },
        ...(lastAcc ? [{ icon: '👍', label: 'Đồng tình', desc: `${nm(lastAcc.by)} nghi ${nm(lastAcc.target)}`, value: 'agree' }] : []),
        { icon: '🤝', label: 'Bênh vực', value: 'defend' },
        ...(!forced ? [{ icon: '❓', label: 'Chất vấn', desc: 'Bắt họ trả lời ngay', value: 'question' }] : []),
        ...(accOnMe.length ? [{ icon: '🙅', label: 'Tự bào chữa', value: 'selfdefend' }] : []),
        ...(u.believed === 'slayer' && !u.slayerUsed && u.alive ? [{ icon: '🏹', label: 'Dùng Slayer', desc: 'Bắn 1 người, chỉ 1 lần', value: 'slay' }] : []),
        { icon: '🤐', label: 'Im lặng', value: 'pass' },
      ];
      const c = await ask({ title: `💬 Lượt của bạn — Ngày ${g.day}, vòng ${round + 1}`, sub: lines.join('<br>'), html: true, options: opts });
      if (c === 'pass') return;
      if (c === 'claim') {
        const role = await ask({ title: '🎭 Bạn claim vai gì?', sub: `Vai bạn đang giữ: ${roleTxt(u.believed)}. Claim khác là bluff.`, options: roleOptions() });
        if (role === '__back') continue;
        const rivals = Object.entries(g.pub.claims).filter(([k, v]) => v === role && +k !== g.userSeat).map(([k]) => +k);
        await doAct(g.userSeat, rivals.length ? { kind: 'counterclaim', role, target: rivals[0] } : { kind: 'claim', role }, round);
        if (role === u.believed && !isEvilRole(u.role)) for (const info of u.info.filter((x) => !x.shared)) { info.shared = true; await doAct(g.userSeat, { kind: 'report', info }, round); }
        return;
      }
      if (c === 'report') {
        for (const info of unshared) { info.shared = true; await doAct(g.userSeat, { kind: 'report', info }, round); }
        return;
      }
      if (c === 'fake') {
        const x = await ask({ title: '🃏 Đổ tội cho ai?', sub: 'Thông tin bịa sẽ chỉ về người này.', seatPick: true, options: [...seatOptions((j) => j !== g.userSeat && S(j).alive), backOpt()] });
        if (x === '__back') continue;
        const info = Br.fakeInfo(g, g.userSeat, myClaim, x);
        if (!info) { A.toast('Vai này hiện chưa có thông tin để bịa'); continue; }
        await doAct(g.userSeat, { kind: 'report', info }, round);
        return;
      }
      if (c === 'agree') { await doAct(g.userSeat, { kind: 'agree', target: lastAcc.target }, round); return; }
      if (c === 'selfdefend') { await doAct(g.userSeat, { kind: 'selfdefend', target: accOnMe[accOnMe.length - 1].by }, round); return; }
      const titles = { whisper: '🤫 Nói chuyện riêng với ai?', accuse: '🎯 Buộc tội ai?', defend: '🤝 Bênh vực ai?', question: '❓ Chất vấn ai?', slay: '🏹 Bắn ai?' };
      const filter = c === 'slay' ? (j) => j !== g.userSeat && S(j).alive : (j) => j !== g.userSeat;
      const x = await ask({ title: titles[c], seatPick: true, options: [...seatOptions(filter), backOpt()] });
      if (x === '__back') continue;
      await doAct(g.userSeat, { kind: c, target: x }, round);
      return;
    }
  }

  // ---------------------------------------------------------------- nominations
  async function nominationPhase(id) {
    log('head', `⚖️ Đề cử & bỏ phiếu — cần ${needVotes()} phiếu để lên giàn`);
    const nominated = new Set();
    const order = Array.from({ length: g.n }, (_, k) => (g.userSeat + 1 + k) % g.n);
    for (const i of order) {
      if (!S(i).alive || g.phase === 'over' || g.dayEnded) continue;
      let t;
      if (i === g.userSeat) {
        t = await ask({
          title: '⚖️ Bạn muốn đề cử ai?',
          sub: g.block?.seat != null ? `Đang trên giàn: ${nm(g.block.seat)} (${g.block.votes} phiếu)` : 'Chưa ai lên giàn.',
          seatPick: true,
          options: [...seatOptions((j) => S(j).alive && !nominated.has(j) && j !== g.userSeat), { icon: '🙅', label: 'Không đề cử', value: '__none' }],
        });
        if (t === '__none') t = null;
      } else {
        t = Br.nominateChoice(g, i, nominated);
        await pace(250);
      }
      guard(id);
      if (t == null) continue;
      nominated.add(t);
      await nominate(i, t);
      guard(id);
    }
  }

  async function nominate(a, b) {
    await doAct(a, { kind: 'nominate', target: b }, 0);
    const v = S(b);
    if (v.role === 'virgin' && !v.virginUsed) {
      v.virginUsed = true;
      if (!impaired(v) && TEAM_OF[S(a).role] === 'townsfolk') {
        log('death', `⚡ ${nm(b)} là Virgin! ${nm(a)} bị xử tử ngay lập tức.`);
        emit({ type: 'virgin', virgin: b, nominator: a });
        execute(a);
        g.dayEnded = true;
        return;
      }
    }
    await runVote(b);
  }

  async function runVote(b) {
    const need = needVotes();
    const yes = [];
    const order = Array.from({ length: g.n }, (_, k) => (b + 1 + k) % g.n);
    for (const v of order) {
      const s = S(v);
      if (!s.alive && !s.ghost) continue;
      let y;
      if (v === g.userSeat) {
        const lines = [`Đã giơ tay: ${yes.length ? yes.map(nm).join(', ') : 'chưa ai'} (${yes.length}/${need}).`];
        if (g.block?.seat != null) lines.push(`Đang trên giàn: ${nm(g.block.seat)} với ${g.block.votes} phiếu — cần nhiều hơn để thay.`);
        if (!s.alive) lines.push('Bạn đã chết: giơ tay sẽ dùng mất phiếu ma.');
        if (s.believed === 'butler' && s.master != null) lines.push(`Bạn là Butler: chỉ được giơ tay nếu chủ (${nm(s.master)}) đã giơ.`);
        y = await ask({ title: `🗳 Xử tử ${nm(b)}?`, sub: lines.join('<br>'), html: true, options: [{ icon: '✋', label: 'Giơ tay', value: true }, { icon: '🙅', label: 'Không', value: false }] });
      } else {
        y = Br.voteYes(g, v, b, yes, need);
        if (y) flashSeat(v);
        await pace(180);
      }
      if (y) {
        yes.push(v);
        if (!s.alive) { s.ghost = false; tokenSync(v, (t) => { t.voteUsed = true; }); }
      }
    }
    g.pub.votes.push({ day: g.day, nominee: b, yes });
    log('vote', `🗳 ${nm(b)}: ${yes.length}/${need} phiếu — ${yes.length ? yes.map(nm).join(', ') : 'không ai giơ tay'}`);
    if (yes.length >= need) {
      if (!g.block || yes.length > g.block.votes) { g.block = { seat: b, votes: yes.length }; log('sys', `🪢 ${nm(b)} lên giàn treo cổ.`); }
      else if (yes.length === g.block.votes) { g.block = { seat: null, votes: yes.length }; log('sys', '⚖️ Hoà phiếu — không ai trên giàn.'); }
      else log('sys', 'Không vượt được người đang trên giàn.');
    } else log('sys', 'Không đủ phiếu.');
    await pace(600);
  }

  function execute(i) {
    log('death', `🪢 ${nm(i)} bị xử tử.`);
    g.lastExec = { seat: i, day: g.day };
    const saint = S(i).role === 'saint' && !impaired(S(i));
    kill(i, 'exec');
    emit({ type: 'death', seat: i, cause: 'exec' });
    if (saint && g.phase !== 'over') endGame('evil', 'Saint bị xử tử.');
  }

  function endOfDay() {
    if (g.dayEnded) return;
    if (g.block?.seat != null) { execute(g.block.seat); return; }
    log('sys', 'Hôm nay không ai bị xử tử.');
    const alive = aliveIds();
    const mayor = alive.find((i) => S(i).role === 'mayor' && !impaired(S(i)));
    if (alive.length === 3 && mayor != null) endGame('good', 'Còn 3 người, không ai bị xử tử và Mayor còn sống.');
  }

  // ---------------------------------------------------------------- popup (modal)
  const modalEl = document.getElementById('gmodal');

  function ask(spec) {
    return new Promise((resolve, reject) => {
      modal = { spec, resolve, reject, picked: [], min: false };
      renderModal();
      refresh();
    });
  }
  function closeModal(err) {
    const m = modal;
    modal = null;
    modalEl.hidden = true;
    modalEl.innerHTML = '';
    if (m && err) m.reject(err);
    refresh();
  }
  function choose(idx) {
    const m = modal;
    if (!m) return;
    const o = m.spec.options[idx];
    if (!o || o.disabled) return;
    const need = m.spec.need || 1;
    if (need > 1 && o.value !== '__back') {
      const k = m.picked.indexOf(o.value);
      if (k >= 0) m.picked.splice(k, 1); else m.picked.push(o.value);
      if (m.picked.length < need) { renderModal(); return; }
      modal = null; modalEl.hidden = true; m.resolve([...m.picked]);
      refresh();
      return;
    }
    modal = null;
    modalEl.hidden = true;
    m.resolve(o.value);
    refresh();
  }
  function renderModal() {
    if (!modal) { modalEl.hidden = true; return; }
    const { spec, picked, min } = modal;
    const need = spec.need || 1;
    const opts = spec.options.map((o, i) => `<button class="gm-opt ${picked.includes(o.value) ? 'on' : ''}" data-gm="${i}" ${o.disabled ? 'disabled' : ''}>
        <span class="gm-ico">${esc(o.icon || '•')}</span><span class="gm-txt"><b>${esc(o.label)}</b>${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</span></button>`).join('');
    modalEl.innerHTML = `<div class="gm-card ${min ? 'min' : ''}">
        <div class="gm-head" data-gm="toggle">
          <div><div class="gm-title">${esc(spec.title)}${need > 1 ? ` <small>(${picked.length}/${need})</small>` : ''}</div>
          ${spec.sub && !min ? `<div class="gm-sub">${spec.html ? spec.sub : esc(spec.sub)}</div>` : ''}</div>
          <button class="icon-btn sm" data-gm="toggle" title="Thu nhỏ / mở rộng">${min ? '▴' : '▾'}</button>
        </div>
        ${min ? '' : `<div class="gm-body ${spec.seatPick ? 'seats' : ''}">${opts}</div>${spec.seatPick ? '<div class="gm-foot">Có thể chạm thẳng vào token trên bàn.</div>' : ''}`}
      </div>`;
    modalEl.hidden = false;
  }
  modalEl.addEventListener('click', (e) => {
    const el = e.target.closest('[data-gm]');
    if (!el || !modal) return;
    if (el.dataset.gm === 'toggle') { modal.min = !modal.min; renderModal(); return; }
    choose(+el.dataset.gm);
  });
  A.onTokenTap = (tokenId) => {
    if (!g || !modal || !modal.spec.seatPick) return false;
    const seat = g.seats.findIndex((s) => s.tokenId === tokenId);
    const idx = modal.spec.options.findIndex((o) => o.value === seat && !o.disabled);
    if (idx < 0) return false;
    choose(idx);
    return true;
  };

  // ---------------------------------------------------------------- game sheet
  function openGameSheet() {
    if (A.currentSheet()?.type !== 'game') A.openSheet({ type: 'game' });
  }
  function refresh() {
    if (A.currentSheet()?.type === 'game') A.renderSheet();
  }

  const traitBars = (s) => TRAITS.map((t) => `<div class="tb-row" title="${esc(t.desc)}"><span>${esc(t.vi)}</span><i style="--v:${s.traits[t.key]}%"></i><b>${s.traits[t.key]}</b></div>`).join('');

  A.SHEETS.game = () => {
    if (!g) return { title: '🎲 Chơi với bot', html: setupHtml() };
    const u = U();
    const over = g.phase === 'over';
    const running = loopId === g.id;
    const phase = over ? '🏁 Kết thúc' : g.phase === 'night' ? `🌙 Đêm ${g.night || 1}` : `☀️ Ngày ${g.day}`;
    const uEvil = isEvilRole(u.role);
    let h = `<div class="g-status">${phase} · Sống ${aliveIds().length}/${g.n} · Cần ${needVotes()} phiếu${g.block?.seat != null ? ` · Trên giàn: <b>${esc(nm(g.block.seat))}</b>` : ''}</div>`;
    if (!over) {
      h += `<div class="g-ctrl">
          ${running ? `<button class="btn" data-act="gPause">${paused ? '▶ Tiếp' : '⏸ Dừng'}</button>
          <button class="btn ${fast ? 'on' : ''}" data-act="gFast">⏩ ${fast ? 'Đang tua' : 'Tua nhanh'}</button>
          <button class="btn" data-act="gSpeed">🐢 ${speed}×</button>` : '<button class="btn primary" data-act="gResume">▶ Tiếp tục ván</button>'}
          ${modal?.min ? '<button class="btn primary" data-act="gShowModal">📋 Mở bảng lựa chọn</button>' : ''}
        </div>`;
    }
    // Vai của bạn
    h += `<button class="g-rolehead" data-act="gRole"><span>${esc(Sp.ricon(u.believed))}</span><b>Vai của bạn: ${esc(Sp.rname(u.believed))}</b><i>${ui.roleOpen ? '▾' : '▸'}</i></button>`;
    if (ui.roleOpen) {
      h += `<div class="g-role">
          <p class="ability team-${esc(TEAM_OF[u.believed])}">${esc(CH.get(u.believed)?.ability || '')}</p>`;
      if (uEvil) {
        const mates = g.seats.map((_, i) => i).filter((i) => i !== g.userSeat && isEvilRole(S(i).role));
        h += `<p class="muted">😈 Đồng đội: ${mates.map((i) => `${esc(nm(i))} (${esc(Sp.rname(S(i).role))})`).join(', ')}</p>`;
        if (u.role === 'imp') h += `<p class="muted">🃏 Bluff gợi ý: ${g.bluffs.map((r) => esc(roleTxt(r))).join(', ')}</p>`;
      }
      if (u.info.length) h += `<ul class="g-info">${u.info.map((x) => `<li><small>Đêm ${x.night}</small> ${esc(Sp.infoText(x, nm))}</li>`).join('')}</ul>`;
      h += '</div>';
    }
    // Người chơi
    h += `<div class="g-seats">${g.seats.map((s, i) => {
      if (i === g.userSeat) return '';
      const ar = ARCHETYPES[s.arch];
      const open = ui.openSeat === i;
      const claim = g.pub.claims[i];
      const showRole = over || (uEvil && isEvilRole(s.role));
      return `<div class="g-seat ${s.alive ? '' : 'dead'}">
          <button class="g-seathead" data-act="gSeat" data-i="${i}">
            <span>${ar.icon}</span><b>${esc(s.name)}</b>
            <small>${claim ? esc(roleTxt(claim)) : 'chưa claim'}${showRole ? ` · thật: ${esc(Sp.rname(s.role))}` : ''}${s.alive ? '' : s.ghost ? ' · 💀 còn phiếu ma' : ' · 💀'}</small>
          </button>
          ${open ? `<div class="g-seatbody"><p class="muted">${ar.icon} <b>${esc(ar.vi)}</b> — ${esc(ar.desc)}</p>${traitBars(s)}</div>` : ''}
        </div>`;
    }).join('')}</div>`;
    // Nhật ký
    h += `<div class="g-log" id="g-log">${g.log.slice(-250).map((e) => {
      const who = e.who != null ? `<b>${esc(nm(e.who))}:</b> ` : '';
      return `<div class="gl gl-${e.k}">${who}${esc(e.text)}</div>`;
    }).join('')}</div>`;
    h += `<div class="grid2">
        <button class="btn" data-act="gCopyLog">📝 Chép nhật ký vào ghi chú</button>
        ${over ? '<button class="btn" data-act="gReveal">👁 Hiện vai thật lên bàn</button>' : '<button class="btn danger" data-act="gQuit">🏳 Bỏ ván</button>'}
        ${over ? '<button class="btn primary" data-act="gNew">🆕 Ván mới</button>' : ''}
      </div>`;
    return {
      title: '🎲 Ván với bot',
      html: h,
      after: () => { const l = document.getElementById('g-log'); if (l) l.scrollTop = l.scrollHeight; },
    };
  };

  function setupHtml() {
    const arch = Object.entries(ARCHETYPES);
    return `<p class="muted">Bạn là 1 người chơi, các bot giữ những ghế còn lại; app làm Storyteller. Script: <b>Trouble Brewing</b>. Đến lượt bạn sẽ có bảng lựa chọn (claim, nói chuyện riêng, đề cử, bỏ phiếu…). Bàn token được dùng để bạn ghi chú như bình thường.</p>
      <form class="stack" data-form="gameSetup">
        <div class="grid2">
          <label class="field">Số người chơi <input type="number" name="n" min="7" max="15" value="8" inputmode="numeric"></label>
          <label class="field">Phe của bạn
            <select name="side"><option value="good">Phe tốt</option><option value="random">Ngẫu nhiên</option><option value="evil">Phe ác</option></select></label>
          <label class="field">Vòng thảo luận / ngày
            <select name="rounds"><option value="1">1</option><option value="2" selected>2</option><option value="3">3</option></select></label>
          <label class="field">Tính cách bot
            <select name="arch"><option value="random">Ngẫu nhiên (trộn)</option>${arch.map(([k, a]) => `<option value="${k}">Tất cả: ${a.icon} ${esc(a.vi)}</option>`).join('')}</select></label>
        </div>
        <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" name="autofill" checked> Tự điền vai bot tự nhận lên bàn (màu vàng)</label>
        <button class="btn primary" type="submit">🎲 Bắt đầu</button>
      </form>
      <h3>Tính cách bot</h3>
      <div class="g-arch">${arch.map(([, a]) => `<div><b>${a.icon} ${esc(a.vi)}</b><small>${esc(a.desc)}</small></div>`).join('')}</div>
      <h3>Chỉ số</h3>
      <ul class="help">${TRAITS.map((t) => `<li><b>${esc(t.vi)}</b>: ${esc(t.desc)}</li>`).join('')}</ul>`;
  }

  A.FORMS.gameSetup = (fd) => {
    if (A.getState().tokens.length && !confirm('Bắt đầu ván với bot sẽ thay toàn bộ token trên bàn. Tiếp tục?')) return;
    newGame({
      n: parseInt(fd.get('n'), 10) || 8,
      side: String(fd.get('side')),
      rounds: parseInt(fd.get('rounds'), 10) || 2,
      arch: String(fd.get('arch')),
      autofill: !!fd.get('autofill'),
    });
  };

  Object.assign(A.ACT, {
    openGame: () => { openGameSheet(); if (g && g.phase !== 'over' && loopId !== g.id) startLoop(); if (modal) renderModal(); },
    gPause: () => { paused = !paused; refresh(); },
    gFast: () => { fast = !fast; refresh(); },
    gSpeed: () => { speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1; refresh(); },
    gResume: () => startLoop(),
    gShowModal: () => { if (modal) { modal.min = false; renderModal(); refresh(); } },
    gRole: () => { ui.roleOpen = !ui.roleOpen; refresh(); },
    gSeat: (el) => { const i = +el.dataset.i; ui.openSeat = ui.openSeat === i ? null : i; refresh(); },
    gCopyLog: () => {
      const text = g.log.map((e) => `${e.who != null ? `${nm(e.who)}: ` : ''}${e.text}`).join('\n');
      A.appendNotes(`🎲 NHẬT KÝ VÁN VỚI BOT\n${text}`);
      A.toast('Đã chép nhật ký vào Ghi chú');
    },
    gReveal: () => {
      A.snap();
      g.seats.forEach((s, i) => tokenSync(i, (t) => {
        Object.assign(t, { kind: 'char', charId: s.role, snap: A.snapOf(CH.get(s.role)), auto: false });
      }));
      A.toast('Đã hiện vai thật lên bàn');
    },
    gQuit: () => {
      if (!confirm('Bỏ ván đang chơi? (Bàn token và ghi chú vẫn giữ nguyên)')) return;
      g = null;
      drop();
      if (modal) closeModal(new Abort());
      refresh();
    },
    gNew: () => { g = null; drop(); refresh(); },
  });

  // Hook cho test tự động (không dùng trong UI).
  BOT.debug = { game: () => g, modal: () => modal, choose, setFast: (v) => { fast = v; } };

  // Ván đang dở từ lần trước: hiện nút "Tiếp tục" khi mở bảng.
  if (g && g.phase !== 'over') setTimeout(() => A.toast('🎲 Có ván với bot đang dở — bấm “Chơi bot” để tiếp tục'), 600);
})();
