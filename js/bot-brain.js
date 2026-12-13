// Bộ não bot (mô hình Nightfall/werewolf chuyển sang BotC).
//  • s[j]     : log-odds “j thuộc phe ác”, cập nhật từ sự kiện CÔNG KHAI (phe ác cũng chạy
//               mô hình này để biết dân làng đang nghĩ gì và diễn theo).
//  • known[j] : điều chắc chắn ('evil' | 'good'): đồng đội phe ác, Virgin…
//  • priv[j]  : vai mà j đã nói riêng với mình.
//  • evidence : lý do có thể nói ra bằng hành động Suy luận.
// Mỗi quyết định = danh sách hành động có điểm (utility) theo chỉ số, chọn bằng softmax
// với nhiệt độ = Bốc đồng.
(() => {
  const BOT = window.BOTC_BOT;
  const { TB } = BOT;
  const TEAM_OF = {};
  for (const [t, ids] of Object.entries(TB)) for (const id of ids) TEAM_OF[id] = t;
  const isEvilRole = (r) => TEAM_OF[r] === 'minion' || TEAM_OF[r] === 'demon';
  const INFO_ROLES = new Set(['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'ravenkeeper']);
  const FIRST_ONLY = new Set(['washerwoman', 'librarian', 'investigator', 'chef']);

  const sig = (x) => 1 / (1 + Math.exp(-x));
  const logit = (p) => Math.log(p / (1 - p));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = Math.random;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  function argmax(arr, f) { let b = null; let bv = -Infinity; for (const x of arr) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; }
  function softmaxPick(items, temp) {
    const max = Math.max(...items.map((i) => i.u));
    const w = items.map((i) => Math.exp((i.u - max) / temp));
    const sum = w.reduce((a, b) => a + b, 0);
    let r = rnd() * sum;
    for (let i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  // ---------------------------------------------------------------- helpers
  const S = (g, i) => g.seats[i];
  const Bn = (g, i) => g.seats[i].brain;
  const T = (g, i, k) => (g.seats[i].traits[k] ?? 50) / 100;
  const evil = (g, i) => isEvilRole(g.seats[i].role);
  const alive = (g, i) => g.seats[i].alive;
  const aliveIds = (g) => g.seats.map((_, i) => i).filter((i) => g.seats[i].alive);
  const tone = (g, i) => { const a = T(g, i, 'aggression'); return a > 0.65 ? 'harsh' : a < 0.35 ? 'soft' : 'normal'; };

  function init(g, i) {
    const n = g.seats.length;
    const evilCount = g.seats.filter((s) => isEvilRole(s.role)).length;
    const b = g.seats[i].brain = {
      prior: logit(clamp(evilCount / (n - 1), 0.05, 0.95)),
      s: {}, known: {}, threat: {}, priv: {}, evidence: [], claimed: null, countered: [],
      questionDay: -1, whisperDay: -1, fakeDay: -1, fakeReports: [], bluff: null,
    };
    for (let j = 0; j < n; j++) if (j !== i) b.s[j] = b.prior;
    if (evil(g, i)) for (let j = 0; j < n; j++) if (j !== i) b.known[j] = isEvilRole(g.seats[j].role) ? 'evil' : 'good';
  }

  function belief(g, i, j) {
    if (j === i) return evil(g, i) ? 1 : 0;
    const k = Bn(g, i).known[j];
    if (k === 'evil') return 0.98;
    if (k === 'good') return 0.02;
    return sig(Bn(g, i).s[j] ?? 0);
  }
  const isMate = (g, i, j) => evil(g, i) && Bn(g, i).known[j] === 'evil';

  /** Mức nghi ngờ thể hiện ra ngoài. Phe tốt = niềm tin thật. Phe ác = góc nhìn dân làng, có thiên lệch. */
  function appear(g, i, j) {
    if (!evil(g, i)) return belief(g, i, j);
    const b = Bn(g, i);
    if (isMate(g, i, j)) return Math.min(sig(b.s[j]), 0.3) - 0.3;
    return clamp(sig(b.s[j]) + (b.threat[j] || 0) * 0.06 + 0.05, 0, 1);
  }
  function cred(g, i, a) {
    if (a === i) return 1;
    if (evil(g, i)) return 1 - sig(Bn(g, i).s[a]);
    return 1 - belief(g, i, a);
  }
  function bump(g, i, j, d, reason) {
    if (j == null || j === i || g.seats[i].isUser) return;
    const b = Bn(g, i);
    b.s[j] = clamp((b.s[j] ?? b.prior) + d, -6, 6);
    if (reason && d >= 0.45 && alive(g, j)) b.evidence.push({ target: j, delta: d, reason, day: g.day, shared: false });
  }
  const claimersOf = (g, i, role) => Object.entries(g.pub.claims)
    .filter(([k, v]) => v === role && +k !== i && alive(g, +k)).map(([k]) => +k);
  const myRole = (g, i) => g.seats[i].believed; // Drunk tin mình là vai khác

  // ---------------------------------------------------------------- observation
  function observe(g, i, ev) {
    if (g.seats[i].isUser) return;
    if (ev.type === 'speech' && ev.by !== i) onSpeech(g, i, ev, ev.private ? 1.15 : 1);
    else if (ev.type === 'death') onDeath(g, i, ev);
    else if (ev.type === 'quiet') for (const j of ev.ids) bump(g, i, j, 0.12 + 0.2 * T(g, i, 'logic'));
    else if (ev.type === 'virgin') {
      Bn(g, i).known[ev.nominator] = Bn(g, i).known[ev.nominator] || 'good';
      bump(g, i, ev.virgin, -2.5);
    } else if (ev.type === 'slaymiss') bump(g, i, ev.target, -0.4 * cred(g, i, ev.by));
  }

  function onSpeech(g, i, ev, mult) {
    const { by, target: X, kind } = ev;
    const G = T(g, i, 'gullibility'), L = T(g, i, 'logic');
    const c = cred(g, i, by) * mult;
    const b = Bn(g, i);
    const n = g.name;
    switch (kind) {
      case 'accuse': case 'agree': case 'deduce': {
        if (X === i) {
          if (evil(g, i)) b.threat[by] = (b.threat[by] || 0) + 0.6;
          else bump(g, i, by, 0.3 + 0.4 * L, `${n(by)} buộc tội tôi dù tôi là người tốt`);
          break;
        }
        const w = kind === 'agree' ? 0.16 : kind === 'deduce' ? 0.3 + 0.25 * L : 0.28;
        bump(g, i, X, w * (0.3 + G) * c);
        if (isMate(g, i, X)) b.threat[by] = (b.threat[by] || 0) + 0.5;
        break;
      }
      case 'defend':
        if (X === i) { if (!evil(g, i)) bump(g, i, by, -0.2); break; }
        bump(g, i, X, -0.25 * (0.3 + G) * c);
        break;
      case 'question':
        if (X !== i) bump(g, i, X, 0.08 * (0.3 + G));
        break;
      case 'selfdefend':
        bump(g, i, by, -0.1 * G);
        break;
      case 'claim': case 'counterclaim':
        onClaim(g, i, by, ev.role, c);
        break;
      case 'report':
        onReport(g, i, by, ev.info, c);
        break;
      default: break;
    }
  }

  function onClaim(g, i, by, role, c) {
    const G = T(g, i, 'gullibility'), L = T(g, i, 'logic');
    const b = Bn(g, i);
    const n = g.name;
    const mine = myRole(g, i);
    if (b.priv[by] && b.priv[by] !== role) {
      bump(g, i, by, 1.4 + 1.6 * L, `${n(by)} nói riêng với tôi là ${BOT.speech.rname(b.priv[by])} nhưng công khai nhận ${BOT.speech.rname(role)}`);
    }
    if (!evil(g, i) && role === mine) {
      bump(g, i, by, 3 + 2 * L, `${n(by)} nhận là ${BOT.speech.rname(role)}, nhưng tôi mới là ${BOT.speech.rname(role)} thật`);
      return;
    }
    if (evil(g, i) && !isMate(g, i, by) && INFO_ROLES.has(role)) b.threat[by] = (b.threat[by] || 0) + 0.8;
    const rivals = claimersOf(g, i, role).filter((x) => x !== by);
    if (rivals.length) {
      bump(g, i, by, 0.5 + 0.6 * L);
      rivals.forEach((r) => bump(g, i, r, 0.4 + 0.5 * L));
    } else {
      bump(g, i, by, -(0.15 + 0.45 * G) * (0.5 + c));
    }
  }

  /** Thông tin (Washerwoman, Empath, Fortune Teller…) do `by` công bố hoặc nói riêng. */
  function onReport(g, i, by, info, c) {
    if (!info) return;
    const G = T(g, i, 'gullibility'), L = T(g, i, 'logic');
    const W = c * (0.35 + 1.1 * G);
    const b = Bn(g, i);
    const n = g.name;
    const good = !evil(g, i);
    const claims = g.pub.claims;
    switch (info.type) {
      case 'pair': {
        const { a, b: bb, role } = info;
        if (TEAM_OF[role] === 'minion') {
          if (good && (a === i || bb === i)) {
            const o = a === i ? bb : a;
            bump(g, i, o, (1.8 + 1.5 * L) * c, `${n(by)} nói 1 trong tôi và ${n(o)} là Minion — tôi là người tốt`);
          } else { bump(g, i, a, 0.9 * W); bump(g, i, bb, 0.9 * W); }
          if (evil(g, i) && (isMate(g, i, a) || isMate(g, i, bb))) b.threat[by] = (b.threat[by] || 0) + 3;
        } else {
          for (const x of [a, bb]) if (claims[x] === role) bump(g, i, x, -0.8 * W);
          if (good && (a === i || bb === i) && myRole(g, i) === role) bump(g, i, by, -(0.5 + 0.6 * L));
          for (const [k, v] of Object.entries(claims)) {
            const x = +k;
            if (v === role && x !== a && x !== bb && x !== by) bump(g, i, x, 1.0 * W, `${n(x)} nhận ${BOT.speech.rname(role)}, nhưng ${n(by)} nói ${BOT.speech.rname(role)} là ${n(a)} hoặc ${n(bb)}`);
          }
        }
        break;
      }
      case 'none':
        for (const [k, v] of Object.entries(claims)) if (TEAM_OF[v] === 'outsider' && +k !== by) bump(g, i, +k, 1.2 * W, `${n(+k)} nhận Outsider, nhưng ${n(by)} nói ván không có Outsider`);
        break;
      case 'empath': {
        const { a, b: bb, n: cnt } = info;
        if (good && (a === i || bb === i)) {
          const o = a === i ? bb : a;
          if (cnt === 0) bump(g, i, o, -0.8 * W);
          else if (cnt === 1) bump(g, i, o, (1.5 + L) * c, `${n(by)} (Empath) thấy 1 hàng xóm ác — tôi tốt, vậy là ${n(o)}`);
          else bump(g, i, by, 2 + L, `${n(by)} nói cả hai hàng xóm đều ác, gồm cả tôi — sai`);
        } else {
          const v = cnt === 0 ? -0.6 : cnt === 1 ? 0.7 : 1.8;
          bump(g, i, a, v * W); bump(g, i, bb, v * W);
        }
        if (evil(g, i) && cnt > 0 && (isMate(g, i, a) || isMate(g, i, bb))) b.threat[by] = (b.threat[by] || 0) + 2;
        break;
      }
      case 'ft': {
        const { a, b: bb, yes } = info;
        if (good && (a === i || bb === i)) {
          const o = a === i ? bb : a;
          if (yes) bump(g, i, o, (1.4 + L) * c, `${n(by)} (Fortune Teller) soi tôi và ${n(o)} ra có Quỷ — tôi không phải Quỷ`);
          else bump(g, i, o, -0.6 * W);
        } else {
          const v = yes ? 1.2 : -0.7;
          bump(g, i, a, v * W); bump(g, i, bb, v * W);
        }
        if (evil(g, i) && yes && [a, bb].some((x) => g.seats[x]?.role === 'imp')) b.threat[by] = (b.threat[by] || 0) + 3;
        break;
      }
      case 'reveal': {
        const { a, role } = info;
        if (a === i) {
          if (role !== myRole(g, i) && good) bump(g, i, by, 3 + 2 * L, `${n(by)} nói tôi là ${BOT.speech.rname(role)} — sai`);
          else bump(g, i, by, -(0.6 + 0.6 * L));
        } else if (isEvilRole(role)) bump(g, i, a, 3 * W + 1, `${n(by)} thấy ${n(a)} là ${BOT.speech.rname(role)}`);
        else if (claims[a] && claims[a] !== role) bump(g, i, a, 2 * W, `${n(a)} nhận ${BOT.speech.rname(claims[a])} nhưng ${n(by)} thấy là ${BOT.speech.rname(role)}`);
        else if (claims[a] === role) bump(g, i, a, -0.8 * W);
        break;
      }
      default: break;
    }
  }

  function onDeath(g, i, ev) {
    const X = ev.seat;
    const L = T(g, i, 'logic');
    const n = g.name;
    if (ev.cause === 'night') {
      bump(g, i, X, -(1.5 + 1.5 * L));
      const recent = g.pub.accusations.filter((a) => a.by === X && a.day >= g.day - 2 && alive(g, a.target));
      for (const a of recent) bump(g, i, a.target, 0.25 + 0.35 * L, `${n(X)} từng nghi ${n(a.target)} rồi bị Quỷ giết ngay sau đó`);
      const role = g.pub.claims[X];
      if (role) for (const o of claimersOf(g, i, role)) if (o !== X) bump(g, i, o, 0.8 + L, `${n(X)} nhận ${BOT.speech.rname(role)} và bị Quỷ giết — ${n(o)} cũng nhận vai đó`);
    } else if (ev.cause === 'exec') {
      bump(g, i, X, -0.3);
    }
  }

  // ---------------------------------------------------------------- night choices
  const others = (g, i) => aliveIds(g).filter((j) => j !== i);
  const noise = (g, i, base = 0.3, k = 0.9) => rnd() * (base + k * T(g, i, 'impulsiveness'));

  function choosePoison(g, i) {
    const L = T(g, i, 'logic');
    const c = others(g, i).filter((j) => !isMate(g, i, j));
    return argmax(c, (j) => 0.4 + (INFO_ROLES.has(g.pub.claims[j]) ? 1 + 1.2 * L : 0) + (Bn(g, i).threat[j] || 0) * 0.4 + noise(g, i))?? null;
  }
  function chooseKill(g, i) {
    const L = T(g, i, 'logic'), A = T(g, i, 'aggression');
    const b = Bn(g, i);
    const c = others(g, i).filter((j) => !isMate(g, i, j));
    return argmax(c, (j) => {
      const claim = g.pub.claims[j];
      let s = 0.4;
      if (INFO_ROLES.has(claim)) s += 1.2 + 1.5 * L;
      if (claim === 'fortuneteller' || claim === 'undertaker' || claim === 'empath') s += 0.5;
      if (claim === 'soldier') s -= 1.5 * L;
      if (claim === 'mayor') s -= 0.5 * L;
      s -= (b.failed?.[j] || 0) * (1.2 + 1.2 * L); // giết hụt (Soldier? Monk?) → đổi mục tiêu
      s += (b.threat[j] || 0) * (0.35 + 0.4 * A);
      s += L * (0.5 - sig(b.s[j])) * 1.6; // để lại người đang bị nghi làm dê tế thần
      return s + noise(g, i);
    });
  }
  function chooseProtect(g, i) {
    const L = T(g, i, 'logic');
    return argmax(others(g, i), (j) => {
      const good = 1 - belief(g, i, j);
      return good * 0.7 + (INFO_ROLES.has(g.pub.claims[j]) ? good * (1 + 1.5 * L) : 0) + noise(g, i);
    });
  }
  function chooseFT(g, i) {
    const L = T(g, i, 'logic');
    const pool = g.seats.map((_, j) => j).filter((j) => j !== i); // FT được soi cả người chết
    const ranked = pool.map((j) => ({ j, v: belief(g, i, j) * (0.3 + 1.4 * L) + noise(g, i, 0.3, 1.2) })).sort((x, y) => y.v - x.v);
    return ranked.slice(0, 2).map((x) => x.j);
  }
  const chooseMaster = (g, i) => argmax(others(g, i), (j) => -belief(g, i, j) + noise(g, i, 0.2, 0.6));
  const chooseRaven = (g, i) => argmax(others(g, i), (j) => belief(g, i, j) + noise(g, i, 0.2, 0.6));

  // ---------------------------------------------------------------- day
  function bestEvidence(g, i) {
    const ev = Bn(g, i).evidence.filter((e) => !e.shared && alive(g, e.target) && e.day >= g.day - 1 && !isMate(g, i, e.target));
    return argmax(ev, (e) => e.delta);
  }

  /** Vai bot sẽ claim (Drunk claim vai nó tin, phe ác claim vai bluff). */
  const claimRole = (g, i) => (evil(g, i) ? Bn(g, i).bluff : myRole(g, i));

  /** Lượt nói của bot trong vòng thảo luận. Trả về danh sách hành động. */
  function dayTurn(g, i, ctx) {
    const b = Bn(g, i);
    const t = (k) => T(g, i, k);
    const os = others(g, i);
    if (!os.length) return null;
    const accOnMe = g.pub.accusations.filter((a) => a.day === g.day && a.target === i);
    const urgent = !evil(g, i) && b.claimed && claimersOf(g, i, b.claimed).some((r) => !b.countered.includes(r));
    let p = 0.12 + 0.7 * t('talkativeness');
    if (accOnMe.length) p = Math.max(p, 0.55 + 0.12 * accOnMe.length);
    if (!b.claimed && g.day >= 2) p = Math.max(p, 0.6);
    if (urgent) p = 0.95;
    if (!ctx.forced && rnd() > p) return null;

    const C = [];
    const add = (u, label, make) => C.push({ u, label, make });
    const ranked = os.map((j) => ({ j, a: appear(g, i, j) })).sort((x, y) => y.a - x.a);
    const myAcc = new Set(g.pub.accusations.filter((a) => a.day === g.day && a.by === i).map((a) => a.target));
    const myDef = new Set(g.pub.defenses.filter((a) => a.day === g.day && a.by === i).map((a) => a.target));
    const pressure = accOnMe.length + (ctx.forced ? 1 : 0);

    const accT = ranked.find((r) => !myAcc.has(r.j));
    if (accT && accT.a > 0.05) add((accT.a - 0.35) * 4 + t('aggression') * 1.3 - 0.2, 'accuse', () => [{ kind: 'accuse', target: accT.j }]);

    const lastAcc = [...g.pub.accusations].reverse().find((a) => a.day === g.day && a.by !== i && a.target !== i && alive(g, a.target) && !myAcc.has(a.target));
    if (lastAcc) add(t('conformity') * 1.8 + (appear(g, i, lastAcc.target) - 0.4) * 2.5 - 0.3, 'agree', () => [{ kind: 'agree', target: lastAcc.target }]);

    const underFire = [...new Set(g.pub.accusations.filter((a) => a.day === g.day && a.target !== i && alive(g, a.target)).map((a) => a.target))].filter((x) => !myDef.has(x));
    if (underFire.length) {
      const best = argmax(underFire.map((d) => ({
        d,
        u: isMate(g, i, d) ? 0.3 + (1 - t('caution')) * 0.8 - t('deception') * 0.5 : (0.3 - appear(g, i, d)) * 4 + (1 - t('aggression')) * 0.5 - 0.2,
      })), (x) => x.u);
      add(best.u, 'defend', () => [{ kind: 'defend', target: best.d }]);
    }
    if (accOnMe.length) add(0.8 + 0.35 * accOnMe.length, 'selfdefend', () => [{ kind: 'selfdefend', target: accOnMe[accOnMe.length - 1].by }]);

    // Claim / counter-claim / công bố thông tin
    const role = claimRole(g, i);
    if (!b.claimed && role) {
      const rivals = claimersOf(g, i, role);
      const base = evil(g, i)
        ? -0.8 + (1 - t('caution')) * 0.8 + t('deception') * 0.6
        : -0.6 + (1 - t('caution')) * 1.0 + (INFO_ROLES.has(role) && S(g, i).info.length ? 0.7 : 0);
      add(base + pressure * 0.8 + (g.day - 1) * 0.9 + (rivals.length && !evil(g, i) ? 2.8 : 0), 'claim', () => claimActs(g, i, role, rivals));
    } else if (b.claimed) {
      const rivals = claimersOf(g, i, b.claimed).filter((r) => !b.countered.includes(r));
      if (!evil(g, i) && rivals.length) add(3.2 - t('caution') * 0.5, 'counterclaim', () => claimActs(g, i, b.claimed, rivals));
      const un = reportsToShare(g, i);
      if (un.length) add(evil(g, i) ? 1.4 + t('deception') : 2.6, 'report', () => un.map((info) => ({ kind: 'report', info })));
    }

    const ev = bestEvidence(g, i);
    if (ev) add(t('logic') * 2.2 + Math.min(ev.delta, 3) * 0.25 - 0.7, 'deduce', () => {
      Bn(g, i).evidence.forEach((e) => { if (e.target === ev.target) e.shared = true; });
      return [{ kind: 'deduce', target: ev.target, reason: ev.reason }];
    });

    if (!ctx.forced && b.questionDay !== g.day) {
      const spoke = g.pub.spoke[g.day] || {};
      const q = argmax(os.filter((j) => !isMate(g, i, j)), (j) => (spoke[j] ? 0 : 0.6) + (g.pub.claims[j] ? 0 : 0.5) + rnd() * 0.2);
      if (q != null) add(0.1 + t('logic') * 0.5 + (1 - t('aggression')) * 0.2 + (ctx.round > 0 && !spoke[q] ? 0.4 : 0), 'question', () => {
        b.questionDay = g.day;
        return [{ kind: 'question', target: q }];
      });
    }

    if (!ctx.forced && b.whisperDay !== g.day && os.length) {
      const w = argmax(os, (j) => (isMate(g, i, j) ? 0.6 : 1 - appear(g, i, j)) + (g.seats[j].isUser ? 0.25 : 0) + rnd() * 0.5);
      add(-0.3 + t('talkativeness') * 0.7 + (1 - t('aggression')) * 0.3 + (g.day === 1 ? 0.4 : 0), 'whisper', () => {
        b.whisperDay = g.day;
        return [{ kind: 'whisper', target: w }];
      });
    }

    const st = S(g, i);
    if (st.believed === 'slayer' && !st.slayerUsed && st.alive && ranked.length) {
      const top = ranked[0];
      add((top.a - 0.55) * 6 + t('aggression') * 0.8 - t('caution') * 0.5 + (g.day >= 2 ? 0.4 : -0.6), 'slay', () => [{ kind: 'slay', target: top.j }]);
    }

    if (!C.length) return null;
    const choice = softmaxPick(C, 0.25 + 1.1 * t('impulsiveness'));
    return choice.make();
  }

  function claimActs(g, i, role, rivals) {
    const b = Bn(g, i);
    b.claimed = role;
    rivals.forEach((r) => { if (!b.countered.includes(r)) b.countered.push(r); });
    const acts = [rivals.length ? { kind: 'counterclaim', role, target: rivals[0] } : { kind: 'claim', role }];
    for (const info of reportsToShare(g, i)) acts.push({ kind: 'report', info });
    return acts;
  }

  /** Thông tin chưa công bố: thật (phe tốt, kể cả Drunk/bị độc vì họ không biết) hoặc bịa (phe ác). */
  function reportsToShare(g, i) {
    const b = Bn(g, i);
    if (!b.claimed) return [];
    if (!evil(g, i)) {
      if (b.claimed !== myRole(g, i)) return [];
      return S(g, i).info.filter((x) => !x.shared).map((x) => { x.shared = true; return x; });
    }
    if (b.fakeDay === g.day || !INFO_ROLES.has(b.claimed)) return [];
    if (FIRST_ONLY.has(b.claimed) && b.fakeReports.length) return [];
    const info = fakeInfo(g, i, b.claimed);
    if (!info) return [];
    b.fakeDay = g.day;
    b.fakeReports.push(info);
    return [info];
  }

  /** Bịa thông tin cho vai `role` để đổ tội cho `target` (mặc định: dê tế thần của bot). */
  function fakeInfo(g, i, role, target) {
    const os = others(g, i);
    const nonMates = os.filter((j) => !isMate(g, i, j));
    if (target == null) {
      target = argmax(nonMates, (j) => appear(g, i, j) + (Bn(g, i).threat?.[j] || 0) * 0.2 + rnd() * 0.3);
    }
    const otherThan = (x) => pick(os.filter((j) => j !== x)) ?? x;
    const { TB: tb } = BOT;
    switch (role) {
      case 'washerwoman': {
        const mate = os.find((j) => isMate(g, i, j) && TEAM_OF[g.pub.claims[j]] === 'townsfolk');
        const conf = mate ?? os.find((j) => TEAM_OF[g.pub.claims[j]] === 'townsfolk');
        if (conf != null) return { type: 'pair', a: conf, b: otherThan(conf), role: g.pub.claims[conf] };
        return { type: 'pair', a: target, b: otherThan(target), role: pick(tb.townsfolk.filter((r) => r !== 'washerwoman')) };
      }
      case 'librarian':
        if (rnd() < 0.4) return { type: 'none' };
        return { type: 'pair', a: target, b: otherThan(target), role: pick(['saint', 'recluse', 'butler', 'drunk']) };
      case 'investigator':
        return { type: 'pair', a: target, b: otherThan(target), role: pick(tb.minion) };
      case 'chef':
        return { type: 'chef', n: rnd() < 0.55 ? 0 : 1 };
      case 'empath': {
        const [a, bb] = neighbors(g, i);
        if (a == null) return null;
        return { type: 'empath', a, b: bb, n: [a, bb].filter((x) => x === target).length };
      }
      case 'fortuneteller': {
        const o = pick(nonMates.filter((j) => j !== target)) ?? otherThan(target);
        return { type: 'ft', a: target, b: o, yes: true };
      }
      case 'undertaker': {
        const ex = g.lastExec;
        if (!ex || ex.day !== g.day - 1) return null;
        return { type: 'reveal', how: 'undertaker', a: ex.seat, role: g.pub.claims[ex.seat] || pick(tb.townsfolk) };
      }
      default: return null;
    }
  }

  /** Hàng xóm còn sống gần nhất hai bên. */
  function neighbors(g, i) {
    const n = g.seats.length;
    let l = null;
    let r = null;
    for (let k = 1; k < n; k++) { const j = (i - k + n) % n; if (g.seats[j].alive) { l = j; break; } }
    for (let k = 1; k < n; k++) { const j = (i + k) % n; if (g.seats[j].alive) { r = j; break; } }
    return [l, r];
  }

  // ---------------------------------------------------------------- nominate & vote
  function nominateChoice(g, i, nominatedToday) {
    const t = (k) => T(g, i, k);
    const cands = others(g, i).filter((j) => !nominatedToday.has(j) && !isMate(g, i, j));
    if (!cands.length) return null;
    const saintPenalty = (j) => (g.pub.claims[j] === 'saint' ? (evil(g, i) ? -0.1 : 0.25 + 0.35 * t('logic')) : 0);
    const top = argmax(cands, (j) => appear(g, i, j) - saintPenalty(j) + rnd() * 0.1 * (1 + t('impulsiveness')));
    const a = appear(g, i, top);
    const blockA = g.block?.seat != null ? appear(g, i, g.block.seat) : 0;
    const left = aliveIds(g).length;
    const urgency = (left <= 4 ? 1.6 : left <= 6 ? 0.6 : 0) + (g.day >= 5 ? 0.6 : 0);
    const u = (a - 0.45) * 4 + urgency + t('aggression') * 1.0 - t('caution') * 0.6 + (g.day >= 2 ? 0.3 : 0) - (blockA >= a ? 1.5 : 0) + (evil(g, i) ? t('deception') * 0.4 : 0);
    const pass = { u: 0, v: null };
    const go = { u, v: top };
    return softmaxPick([pass, go], 0.25 + 1.1 * t('impulsiveness')).v;
  }

  function voteYes(g, i, nominee, yes, need) {
    const s = S(g, i);
    if (i === nominee) return false;
    const t = (k) => T(g, i, k);
    if (s.believed === 'butler' && s.master != null && s.master !== i && !yes.includes(s.master)) return false;
    const a = appear(g, i, nominee);
    const left = aliveIds(g).length;
    let score = a * 3 - 1.5 + (left <= 5 ? 0.6 : 0) + (g.day >= 4 ? 0.3 : 0) + t('conformity') * 1.5 * (yes.length / Math.max(1, need)) - t('caution') * 0.4 + (rnd() - 0.5) * 2 * (0.05 + 0.35 * t('impulsiveness'));
    if (g.block?.seat != null && g.block.seat !== nominee) score -= appear(g, i, g.block.seat) * 2;
    if (g.pub.claims[nominee] === 'saint') score += evil(g, i) ? 0.8 : -(0.6 + 1.6 * t('logic'));
    if (evil(g, i)) {
      if (isMate(g, i, nominee)) {
        const doomed = yes.length >= need - 1;
        return doomed && t('deception') > 0.55 && rnd() < 0.5;
      }
      score += 0.6;
    }
    if (!s.alive) return s.ghost && score > 1.2;
    return score > 0;
  }

  // ---------------------------------------------------------------- whisper (bot ↔ ai đó)
  /** Bot `i` trả lời khi được hỏi vai riêng. */
  function revealRoleTo(g, i, asker) {
    const t = (k) => T(g, i, k);
    if (evil(g, i)) {
      const r = Bn(g, i).claimed || Bn(g, i).bluff;
      return t('deception') > 0.25 || rnd() < 0.5 ? r : null;
    }
    const trust = cred(g, i, asker);
    return trust > 0.45 + t('caution') * 0.3 || rnd() < 0.25 ? myRole(g, i) : null;
  }

  /** Bot `i` nghe `from` nói riêng là vai `role`. */
  function hearPrivateClaim(g, i, from, role) {
    const b = Bn(g, i);
    const L = T(g, i, 'logic');
    b.priv[from] = role;
    if (isEvilRole(role)) { if (!evil(g, i)) bump(g, i, from, 5, `${g.name(from)} tự nhận với tôi là ${BOT.speech.rname(role)}`); return; }
    if (!evil(g, i) && role === myRole(g, i)) bump(g, i, from, 3 + 2 * L, `${g.name(from)} nói riêng với tôi là ${BOT.speech.rname(role)}, nhưng tôi mới là ${BOT.speech.rname(role)}`);
    else if (g.pub.claims[from] && g.pub.claims[from] !== role) bump(g, i, from, 1.4 + 1.6 * L, `${g.name(from)} nói riêng với tôi một vai khác với vai đã claim`);
    else bump(g, i, from, -0.15 * (0.3 + T(g, i, 'gullibility')));
    if (evil(g, i) && INFO_ROLES.has(role)) b.threat[from] = (b.threat[from] || 0) + 0.6;
  }

  function topSuspect(g, i) {
    return argmax(others(g, i).filter((j) => !isMate(g, i, j)), (j) => appear(g, i, j));
  }

  BOT.brain = {
    TEAM_OF, isEvilRole, INFO_ROLES, init, belief, appear, cred, bump, observe, onReport, tone,
    choosePoison, chooseKill, chooseProtect, chooseFT, chooseMaster, chooseRaven,
    dayTurn, claimActs, fakeInfo, neighbors, nominateChoice, voteYes, revealRoleTo,
    hearPrivateClaim, topSuspect, bestEvidence, isMate, claimRole, softmaxPick, argmax,
  };
})();
