// Chỉ số tính cách của bot (mô hình lấy từ dự án Nightfall/werewolf, chỉnh cho Blood on the Clocktower).
// Thêm trait/archetype ở đây là UI tự hiện.
window.BOTC_BOT = window.BOTC_BOT || {};

window.BOTC_BOT.TRAITS = [
  { key: 'logic', vi: 'Suy luận', desc: 'Dùng thông tin (Empath, Fortune Teller, Undertaker…) và mâu thuẫn lời khai để suy luận. Cao = khó bị lừa, chọn mục tiêu đêm hợp lý.' },
  { key: 'aggression', vi: 'Hiếu chiến', desc: 'Dễ buộc tội, đề cử sớm, nói gắt, vote dứt khoát. Làm Quỷ thì giết người đang săn phe ác.' },
  { key: 'deception', vi: 'Lừa dối', desc: 'Sẵn sàng bluff vai, bịa thông tin, “bán” đồng đội để lấy uy tín.' },
  { key: 'talkativeness', vi: 'Hoạt ngôn', desc: 'Tần suất lên tiếng và kéo người khác ra nói chuyện riêng. Thấp = hay im lặng, dễ bị nghi.' },
  { key: 'gullibility', vi: 'Cả tin', desc: 'Mức độ tin lời buộc tội, lời claim và thông tin người khác công bố.' },
  { key: 'caution', vi: 'Thận trọng', desc: 'Giấu vai lâu, ngại đề cử và vote khi chưa chắc, ít nói vai khi bị hỏi riêng.' },
  { key: 'conformity', vi: 'Theo số đông', desc: 'Hùa theo lời buộc tội gần nhất, vote theo số phiếu đang có.' },
  { key: 'impulsiveness', vi: 'Bốc đồng', desc: 'Độ ngẫu nhiên khi quyết định (nhiệt độ softmax). Cao = khó đoán.' },
];

window.BOTC_BOT.ARCHETYPES = {
  detective: { icon: '🕵️', vi: 'Thám tử', desc: 'Sống bằng thông tin, ít bị lời nói suông lay động.',
    traits: { logic: 90, aggression: 50, deception: 30, talkativeness: 70, gullibility: 20, caution: 40, conformity: 20, impulsiveness: 15 } },
  hothead: { icon: '🔥', vi: 'Nóng nảy', desc: 'Buộc tội to tiếng, đề cử nhanh, dễ kéo cả làng theo — đúng hoặc sai.',
    traits: { logic: 30, aggression: 92, deception: 30, talkativeness: 85, gullibility: 45, caution: 10, conformity: 40, impulsiveness: 60 } },
  shadow: { icon: '🌑', vi: 'Cái bóng', desc: 'Ít nói, giấu vai rất lâu, chỉ lên tiếng khi bị dồn.',
    traits: { logic: 65, aggression: 20, deception: 55, talkativeness: 15, gullibility: 35, caution: 88, conformity: 50, impulsiveness: 20 } },
  trickster: { icon: '🃏', vi: 'Kẻ lừa bịp', desc: 'Bậc thầy bluff. Làm phe ác thì bịa thông tin rất trơn tru.',
    traits: { logic: 60, aggression: 50, deception: 92, talkativeness: 75, gullibility: 25, caution: 35, conformity: 30, impulsiveness: 45 } },
  sheep: { icon: '🐑', vi: 'Cừu non', desc: 'Hiền, cả tin, luôn theo số đông.',
    traits: { logic: 25, aggression: 25, deception: 15, talkativeness: 40, gullibility: 88, caution: 50, conformity: 92, impulsiveness: 30 } },
  paranoid: { icon: '👁️', vi: 'Đa nghi', desc: 'Nghi tất cả, không tin ai claim. Hay chất vấn.',
    traits: { logic: 45, aggression: 75, deception: 25, talkativeness: 65, gullibility: 8, caution: 75, conformity: 20, impulsiveness: 40 } },
  diplomat: { icon: '🕊️', vi: 'Ngoại giao', desc: 'Hoà giải, bênh người bị nghi oan, hay nói chuyện riêng.',
    traits: { logic: 65, aggression: 15, deception: 40, talkativeness: 80, gullibility: 55, caution: 50, conformity: 60, impulsiveness: 20 } },
  wildcard: { icon: '🎲', vi: 'Khó đoán', desc: 'Quyết định gần như theo cảm hứng.',
    traits: { logic: 40, aggression: 60, deception: 60, talkativeness: 60, gullibility: 50, caution: 20, conformity: 35, impulsiveness: 95 } },
};

window.BOTC_BOT.NAMES = [
  'An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Khoa', 'Lan', 'Minh', 'Nga',
  'Phúc', 'Quân', 'Trang', 'Vy', 'Sơn', 'Tú', 'Yến', 'Long',
];

// Trouble Brewing
window.BOTC_BOT.TB = {
  townsfolk: ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor'],
  outsider: ['butler', 'drunk', 'recluse', 'saint'],
  minion: ['poisoner', 'spy', 'scarletwoman', 'baron'],
  demon: ['imp'],
};
