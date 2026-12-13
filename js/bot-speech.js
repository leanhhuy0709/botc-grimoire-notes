// Câu thoại tiếng Việt. Giọng lấy từ chỉ số Hiếu chiến: gắt / thường / mềm.
(() => {
  const BOT = window.BOTC_BOT;
  const D = window.BOTC_DATA;
  const CH = new Map(D.characters.map((c) => [c.id, c]));
  const rname = (id) => CH.get(id)?.name || id;
  const ricon = (id) => CH.get(id)?.icon || '❔';
  const role = (id) => `${ricon(id)} ${rname(id)}`;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  /** Nội dung một mẩu thông tin (cấu trúc → câu). n(i) đổi số ghế ra tên. */
  function infoText(info, n) {
    switch (info.type) {
      case 'pair': return `1 trong 2 người ${n(info.a)} và ${n(info.b)} là ${role(info.role)}.`;
      case 'none': return 'Không có Outsider nào trong ván.';
      case 'chef': return `Có ${info.n} cặp người ác ngồi cạnh nhau.`;
      case 'empath': return `${info.n} trong 2 hàng xóm còn sống (${n(info.a)}, ${n(info.b)}) là phe ác.`;
      case 'ft': return `Soi ${n(info.a)} và ${n(info.b)}: ${info.yes ? 'CÓ Quỷ 👹' : 'không có Quỷ'}.`;
      case 'reveal': return `${n(info.a)} là ${role(info.role)}.`;
      case 'grimoire': return `Grimoire: ${info.list.map(([i, r]) => `${n(i)}=${rname(r)}`).join(', ')}.`;
      case 'evil': return info.text;
      default: return '…';
    }
  }

  function line(kind, o) {
    const { n, tone } = o;
    const t = o.target != null ? n(o.target) : '';
    const V = (h, m, s) => pick(tone === 'harsh' ? h : tone === 'soft' ? s : m);
    switch (kind) {
      case 'accuse':
        return V(
          [`${t} chắc chắn là phe ác! Đừng ai bênh nữa.`, `Nói thẳng: ${t} là Quỷ hoặc Minion. Đề cử ${t} hôm nay!`, `${t} có mùi ác rõ ràng.`],
          [`Tôi nghi ${t}. Lời khai của ${t} không khớp.`, `${t} là người đáng ngờ nhất với tôi lúc này.`, `Tôi đặt dấu hỏi lớn cho ${t}.`],
          [`Tôi hơi lấn cấn về ${t}…`, `Không chắc lắm, nhưng ${t} làm tôi nghi.`, `Mọi người có thấy ${t} hơi lạ không?`],
        );
      case 'agree':
        return V([`Chuẩn! ${t} có vấn đề.`, `+1, đề cử ${t} đi.`], [`Đồng ý, ${t} đáng ngờ.`, `Tôi cũng thấy ${t} cần giải thích.`], [`Ừm… chắc mọi người nói đúng về ${t}.`]);
      case 'defend':
        return V([`Thôi đi, ${t} không phải phe ác.`, `Ai nghi ${t} mới đáng nghi.`], [`Tôi tin ${t}. Đừng vội.`, `${t} không giống phe ác đâu.`], [`Bình tĩnh, tôi nghĩ ${t} vô tội.`]);
      case 'selfdefend':
        return V([`Nghi tôi à? Vô lý! ${t ? `${t} mới đáng nghi.` : ''}`, `Đổ cho tôi là đúng ý Quỷ đấy!`], [`Tôi là phe tốt. Hãy nhìn vào người khác.`, `Nghi tôi là phí phiếu.`], [`Tôi… thật sự là người tốt mà.`]);
      case 'question':
        return V([`${t}! Im re nãy giờ, claim đi!`, `${t}, bạn đang giấu gì?`], [`${t}, bạn là vai gì? Bạn chưa nói rõ.`, `${t}, cho mọi người nghe bạn nghĩ gì đi.`], [`${t} ơi, bạn có thông tin gì không?`]);
      case 'claim':
        return pick([`Tôi là ${role(o.role)}.`, `Lộ bài: tôi là ${role(o.role)}.`, `Nghe này — tôi là ${role(o.role)}.`]);
      case 'counterclaim':
        return V([`${t} nói dối! Tôi mới là ${role(o.role)} thật!`], [`${t} đang bluff. Tôi mới là ${role(o.role)}.`], [`Xin lỗi ${t}, nhưng tôi mới là ${role(o.role)}.`]);
      case 'report':
        return `${pick(['Thông tin của tôi:', 'Đêm qua:', 'Tôi biết:'])} ${infoText(o.info, n)}`;
      case 'deduce':
        return pick([`${o.reason}. Nên tôi nghi ${t}.`, `Để ý nhé: ${o.reason}. ${t} đáng nghi.`]);
      case 'slay':
        return V([`Tôi là Slayer — ${t}, nhận lấy!`], [`Tôi dùng năng lực Slayer lên ${t}.`], [`Xin lỗi ${t}… tôi phải thử bắn bạn.`]);
      case 'nominate':
        return V([`Tôi đề cử ${t}!`, `${t}, lên giàn!`], [`Tôi đề cử ${t}.`], [`Tôi… xin đề cử ${t}.`]);
      default:
        return '…';
    }
  }

  BOT.speech = { infoText, line, rname, ricon, role };
})();
