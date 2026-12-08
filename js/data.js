// Dữ liệu nhân vật Blood on the Clocktower (tên gốc tiếng Anh, mô tả tóm tắt tiếng Việt).
window.BOTC_DATA = (() => {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const TEAMS = {
    townsfolk: { label: 'Townsfolk', vi: 'Dân làng', icon: '🔵', good: true },
    outsider: { label: 'Outsider', vi: 'Kẻ ngoại', icon: '🟦', good: true },
    minion: { label: 'Minion', vi: 'Tay sai', icon: '🔴', good: false },
    demon: { label: 'Demon', vi: 'Quỷ', icon: '😈', good: false },
    traveller: { label: 'Traveller', vi: 'Lữ khách', icon: '🧳', good: null },
    fabled: { label: 'Fabled', vi: 'Huyền thoại', icon: '✨', good: null },
  };
  const TEAM_ORDER = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller', 'fabled'];

  const SCRIPTS = [
    { id: 'tb', name: 'Trouble Brewing' },
    { id: 'bmr', name: 'Bad Moon Rising' },
    { id: 'snv', name: 'Sects & Violets' },
    { id: 'travellers', name: 'Lữ khách (tất cả)' },
    { id: 'fabled', name: 'Fabled' },
    { id: 'custom', name: 'Nhân vật tự tạo' },
    { id: 'all', name: 'Tất cả' },
  ];

  const characters = [];
  const add = (edition, team, name, icon, ability, r = []) =>
    characters.push({ id: norm(name), name, team, icon, ability, r, edition });

  // ---------- Trouble Brewing
  const tb = add.bind(null, 'tb');
  tb('townsfolk', 'Washerwoman', '🧺', 'Đêm 1: biết 1 trong 2 người là một Townsfolk cụ thể.', ['Townsfolk', 'Sai']);
  tb('townsfolk', 'Librarian', '📚', 'Đêm 1: biết 1 trong 2 người là một Outsider cụ thể (hoặc không có Outsider).', ['Outsider', 'Sai']);
  tb('townsfolk', 'Investigator', '🔍', 'Đêm 1: biết 1 trong 2 người là một Minion cụ thể.', ['Minion', 'Sai']);
  tb('townsfolk', 'Chef', '🍳', 'Đêm 1: biết số cặp người ác ngồi cạnh nhau.');
  tb('townsfolk', 'Empath', '💞', 'Mỗi đêm: biết bao nhiêu hàng xóm còn sống của mình là ác.');
  tb('townsfolk', 'Fortune Teller', '🔮', 'Mỗi đêm chọn 2 người: biết có Quỷ trong đó không. Có 1 người tốt bị báo nhầm là Quỷ.', ['Red herring']);
  tb('townsfolk', 'Undertaker', '⚰️', 'Mỗi đêm (trừ đêm 1): biết nhân vật của người bị xử tử hôm nay.', ['Bị xử hôm nay']);
  tb('townsfolk', 'Monk', '🙏', 'Mỗi đêm (trừ đêm 1): chọn 1 người khác, họ được bảo vệ khỏi Quỷ.', ['Được bảo vệ']);
  tb('townsfolk', 'Ravenkeeper', '🪶', 'Nếu chết vào ban đêm: chọn 1 người và biết nhân vật của họ.');
  tb('townsfolk', 'Virgin', '🕊️', 'Lần đầu bị đề cử: nếu người đề cử là Townsfolk, họ bị xử tử ngay.', ['Mất năng lực']);
  tb('townsfolk', 'Slayer', '🏹', 'Một lần mỗi ván, ban ngày: công khai chọn 1 người; nếu là Quỷ thì họ chết.', ['Mất năng lực']);
  tb('townsfolk', 'Soldier', '🛡️', 'Không thể bị Quỷ giết.');
  tb('townsfolk', 'Mayor', '🎩', 'Còn 3 người sống mà không ai bị xử tử thì phe tốt thắng. Có thể có người chết thay khi bị giết đêm.');
  tb('outsider', 'Butler', '🤵', 'Mỗi đêm chọn 1 “chủ”; ngày mai chỉ được bỏ phiếu nếu chủ cũng bỏ phiếu.', ['Chủ']);
  tb('outsider', 'Drunk', '🍺', 'Tưởng mình là một Townsfolk nhưng thực ra không có năng lực.', ['Say']);
  tb('outsider', 'Recluse', '🏚️', 'Có thể bị nhận diện là ác, là Minion hoặc Quỷ dù đã chết.');
  tb('outsider', 'Saint', '😇', 'Nếu bị xử tử, phe tốt thua.');
  tb('minion', 'Poisoner', '🧪', 'Mỗi đêm đầu độc 1 người (hết đêm đó và ngày hôm sau).', ['Bị độc']);
  tb('minion', 'Spy', '🕵️', 'Mỗi đêm xem Grimoire. Có thể bị nhận diện là tốt, Townsfolk hoặc Outsider.');
  tb('minion', 'Scarlet Woman', '💋', 'Nếu còn từ 5 người sống trở lên và Quỷ chết, bạn trở thành Quỷ.', ['Là Quỷ']);
  tb('minion', 'Baron', '🎖️', 'Ván có thêm 2 Outsider [+2 Outsider].');
  tb('demon', 'Imp', '😈', 'Mỗi đêm (trừ đêm 1) giết 1 người. Nếu tự giết mình, một Minion thành Imp.', ['Chết']);
  tb('traveller', 'Scapegoat', '🐐', 'Nếu một người cùng phe bị xử tử, bạn có thể bị xử thay.');
  tb('traveller', 'Gunslinger', '🤠', 'Mỗi ngày, sau lượt bỏ phiếu đầu tiên: có thể bắn chết 1 người vừa bỏ phiếu.');
  tb('traveller', 'Beggar', '🥣', 'Phải dùng token phiếu để bỏ phiếu; người chết có thể cho bạn phiếu.');
  tb('traveller', 'Bureaucrat', '📋', 'Mỗi đêm chọn 1 người: ngày mai phiếu của họ tính x3.', ['x3 phiếu']);
  tb('traveller', 'Thief', '💰', 'Mỗi đêm chọn 1 người: ngày mai phiếu của họ tính âm.', ['Phiếu âm']);

  // ---------- Bad Moon Rising
  const bmr = add.bind(null, 'bmr');
  bmr('townsfolk', 'Grandmother', '👵', 'Đêm 1: biết 1 người tốt và nhân vật của họ. Nếu Quỷ giết người đó, bạn cũng chết.', ['Cháu']);
  bmr('townsfolk', 'Sailor', '⚓', 'Mỗi đêm chọn 1 người sống: một trong hai bị say tới hoàng hôn. Bạn không thể chết.', ['Say']);
  bmr('townsfolk', 'Chambermaid', '🛏️', 'Mỗi đêm chọn 2 người sống (không phải bạn): biết bao nhiêu người thức dậy đêm nay vì năng lực.');
  bmr('townsfolk', 'Exorcist', '✝️', 'Mỗi đêm (trừ đêm 1) chọn 1 người khác lần trước: nếu là Quỷ, Quỷ không thức dậy đêm nay.', ['Bị chọn']);
  bmr('townsfolk', 'Innkeeper', '🏨', 'Mỗi đêm (trừ đêm 1) chọn 2 người: họ không chết đêm nay, nhưng 1 người bị say.', ['Được bảo vệ', 'Say']);
  bmr('townsfolk', 'Gambler', '🎲', 'Mỗi đêm (trừ đêm 1) đoán nhân vật của 1 người; đoán sai thì bạn chết.');
  bmr('townsfolk', 'Gossip', '🗣️', 'Mỗi ngày công khai 1 tuyên bố; nếu đúng, đêm đó có 1 người chết.');
  bmr('townsfolk', 'Courtier', '🍷', 'Một lần mỗi ván, ban đêm: chọn 1 nhân vật, người đó say 3 ngày 3 đêm.', ['Say', 'Mất năng lực']);
  bmr('townsfolk', 'Professor', '🎓', 'Một lần mỗi ván (trừ đêm 1): hồi sinh 1 Townsfolk đã chết.', ['Hồi sinh', 'Mất năng lực']);
  bmr('townsfolk', 'Minstrel', '🎵', 'Khi một Minion bị xử tử: mọi người khác (trừ Traveller) say tới hoàng hôn hôm sau.', ['Mọi người say']);
  bmr('townsfolk', 'Tea Lady', '🫖', 'Nếu 2 hàng xóm còn sống của bạn đều tốt, họ không thể chết.');
  bmr('townsfolk', 'Pacifist', '☮️', 'Người tốt bị xử tử có thể không chết.');
  bmr('townsfolk', 'Fool', '🃏', 'Lần đầu tiên sắp chết, bạn không chết.', ['Mất năng lực']);
  bmr('outsider', 'Tinker', '🔧', 'Có thể chết bất cứ lúc nào.');
  bmr('outsider', 'Moonchild', '🌙', 'Khi biết mình chết: công khai chọn 1 người sống; nếu họ tốt, họ chết.');
  bmr('outsider', 'Goon', '👊', 'Mỗi đêm, người đầu tiên chọn bạn bằng năng lực bị say tới hoàng hôn; bạn đổi sang phe của họ.', ['Say']);
  bmr('outsider', 'Lunatic', '🤪', 'Tưởng mình là Quỷ. Quỷ thật biết bạn là ai và bạn chọn ai.', ['Bị tấn công']);
  bmr('minion', 'Godfather', '🕴️', 'Đêm 1 biết các Outsider. Nếu một Outsider chết ban ngày, đêm đó bạn giết thêm 1 người. [±1 Outsider]', ['Chết']);
  bmr('minion', "Devil's Advocate", '⚖️', 'Mỗi đêm chọn 1 người sống (khác lần trước): nếu họ bị xử tử ngày mai, họ không chết.', ['Sống sót']);
  bmr('minion', 'Assassin', '🗡️', 'Một lần mỗi ván (trừ đêm 1): giết 1 người, bỏ qua mọi bảo vệ.', ['Chết', 'Mất năng lực']);
  bmr('minion', 'Mastermind', '🧠', 'Nếu Quỷ chết vì bị xử tử, chơi thêm 1 ngày; nếu ngày đó xử tử người tốt thì phe ác thắng.');
  bmr('demon', 'Zombuul', '🧟', 'Mỗi đêm, nếu hôm nay không ai chết, chọn 1 người: họ chết. Lần chết đầu tiên bạn trông như đã chết.', ['Chết']);
  bmr('demon', 'Pukka', '🦟', 'Mỗi đêm đầu độc 1 người; người bị đầu độc lần trước chết và tỉnh lại.', ['Bị độc']);
  bmr('demon', 'Shabaloth', '👹', 'Mỗi đêm (trừ đêm 1) giết 2 người. Người đã giết đêm trước có thể sống lại.', ['Chết']);
  bmr('demon', 'Po', '🔥', 'Mỗi đêm (trừ đêm 1) có thể giết 1 người. Nếu bỏ lượt, đêm sau giết 3 người.', ['Chết', 'Tích 3']);
  bmr('traveller', 'Apprentice', '📖', 'Đêm 1: nhận năng lực của 1 Townsfolk (nếu tốt) hoặc 1 Minion (nếu ác).');
  bmr('traveller', 'Matron', '🪑', 'Mỗi ngày có thể đổi chỗ tối đa 3 cặp người. Mọi người không được rời chỗ để nói riêng.');
  bmr('traveller', 'Judge', '🔨', 'Một lần mỗi ván: khi có đề cử, có thể quyết định kết quả xử tử ngay.');
  bmr('traveller', 'Bishop', '⛪', 'Chỉ Storyteller được đề cử. Mỗi ngày ít nhất 1 người phe đối diện bị đề cử.');
  bmr('traveller', 'Voudon', '🥁', 'Chỉ bạn và người chết được bỏ phiếu. Không cần đa số để xử tử.');

  // ---------- Sects & Violets
  const snv = add.bind(null, 'snv');
  snv('townsfolk', 'Clockmaker', '🕰️', 'Đêm 1: biết khoảng cách (số ghế) từ Quỷ tới Minion gần nhất.');
  snv('townsfolk', 'Dreamer', '💭', 'Mỗi đêm chọn 1 người: biết 1 nhân vật tốt và 1 nhân vật ác, 1 trong 2 là đúng.');
  snv('townsfolk', 'Snake Charmer', '🐍', 'Mỗi đêm chọn 1 người sống: nếu là Quỷ, hai bên đổi nhân vật và phe, Quỷ cũ bị đầu độc.', ['Bị độc']);
  snv('townsfolk', 'Mathematician', '➗', 'Mỗi đêm: biết bao nhiêu người có năng lực hoạt động sai vì năng lực người khác.');
  snv('townsfolk', 'Flowergirl', '💐', 'Mỗi đêm (trừ đêm 1): biết hôm nay Quỷ có bỏ phiếu không.');
  snv('townsfolk', 'Town Crier', '📣', 'Mỗi đêm (trừ đêm 1): biết hôm nay có Minion nào đề cử không.');
  snv('townsfolk', 'Oracle', '👁️', 'Mỗi đêm (trừ đêm 1): biết có bao nhiêu người chết là ác.');
  snv('townsfolk', 'Savant', '📜', 'Mỗi ngày có thể gặp Storyteller: nhận 2 thông tin, 1 đúng 1 sai.');
  snv('townsfolk', 'Seamstress', '🧵', 'Một lần mỗi ván, ban đêm: chọn 2 người (không phải bạn), biết họ có cùng phe không.', ['Mất năng lực']);
  snv('townsfolk', 'Philosopher', '🤔', 'Một lần mỗi ván: chọn 1 nhân vật tốt và có năng lực đó. Nếu nhân vật đó có trong ván, người ấy bị say.', ['Say', 'Mất năng lực']);
  snv('townsfolk', 'Artist', '🎨', 'Một lần mỗi ván, ban ngày: hỏi Storyteller 1 câu có/không.', ['Mất năng lực']);
  snv('townsfolk', 'Juggler', '🤹', 'Ngày 1: công khai đoán nhân vật tối đa 5 người; đêm đó biết số lần đoán đúng.', ['Đã đoán đúng']);
  snv('townsfolk', 'Sage', '🦉', 'Nếu bị Quỷ giết: biết 1 trong 2 người là Quỷ.');
  snv('outsider', 'Mutant', '🧬', 'Nếu bạn “điên” rằng mình là Outsider, bạn có thể bị xử tử.');
  snv('outsider', 'Sweetheart', '💘', 'Khi bạn chết, 1 người bị say vĩnh viễn.', ['Say']);
  snv('outsider', 'Barber', '💈', 'Nếu bạn chết, đêm đó Quỷ có thể chọn 2 người (không phải Quỷ) để hoán đổi nhân vật.');
  snv('outsider', 'Klutz', '🍌', 'Khi biết mình chết: công khai chọn 1 người sống; nếu họ ác, phe tốt thua.');
  snv('minion', 'Evil Twin', '👯', 'Bạn và 1 người tốt biết nhân vật của nhau. Người đó bị xử tử thì ác thắng; tốt không thể thắng khi cả hai còn sống.', ['Song sinh']);
  snv('minion', 'Witch', '🧙', 'Mỗi đêm nguyền 1 người: nếu ngày mai họ đề cử, họ chết.', ['Bị nguyền']);
  snv('minion', 'Cerenovus', '🌀', 'Mỗi đêm chọn 1 người và 1 nhân vật tốt: ngày mai họ phải “điên” là nhân vật đó, không thì có thể bị xử tử.', ['Điên']);
  snv('minion', 'Pit-Hag', '🐸', 'Mỗi đêm (trừ đêm 1) biến 1 người thành 1 nhân vật không có trong ván.');
  snv('demon', 'Fang Gu', '🧛', 'Mỗi đêm (trừ đêm 1) giết 1 người. Lần đầu giết Outsider: bạn chết, họ thành Fang Gu ác. [+1 Outsider]', ['Chết', 'Đã nhảy']);
  snv('demon', 'Vigormortis', '☠️', 'Mỗi đêm (trừ đêm 1) giết 1 người. Minion bị giết vẫn giữ năng lực và đầu độc 1 Townsfolk cạnh họ. [-1 Outsider]', ['Chết', 'Giữ năng lực', 'Bị độc']);
  snv('demon', 'No Dashii', '🦑', 'Mỗi đêm (trừ đêm 1) giết 1 người. 2 Townsfolk gần bạn nhất bị đầu độc.', ['Chết', 'Bị độc']);
  snv('demon', 'Vortox', '🌪️', 'Mỗi đêm (trừ đêm 1) giết 1 người. Townsfolk nhận thông tin sai. Ngày nào không ai bị xử tử thì ác thắng.', ['Chết']);
  snv('traveller', 'Barista', '☕', 'Mỗi đêm chọn 1 người: họ tỉnh táo và nhận thông tin đúng, hoặc dùng năng lực 2 lần.');
  snv('traveller', 'Harlot', '💄', 'Mỗi đêm chọn 1 người sống: nếu họ đồng ý, bạn biết nhân vật của họ, nhưng cả hai có thể chết.');
  snv('traveller', 'Butcher', '🔪', 'Mỗi ngày, sau lần xử tử đầu tiên, có thể đề cử thêm.');
  snv('traveller', 'Bone Collector', '🦴', 'Một lần mỗi ván: 1 người chết lấy lại năng lực tới hoàng hôn.', ['Có năng lực']);
  snv('traveller', 'Deviant', '🤡', 'Nếu hôm nay bạn là người vui nhất, bạn không thể bị lưu đày.');

  // ---------- Fabled
  const fab = add.bind(null, 'fabled', 'fabled');
  fab('Doomsayer', '📢', 'Nếu còn từ 4 người sống: mỗi người sống có thể công khai “gọi” 1 người cùng phe chết.');
  fab('Angel', '👼', 'Ai chịu trách nhiệm cho cái chết của người mới chơi có thể bị phạt.');
  fab('Buddhist', '☸️', 'Mỗi ngày, 2 phút đầu người chơi lâu năm không được nói.');
  fab("Hell's Librarian", '🤫', 'Ai nói khi Storyteller yêu cầu im lặng có thể bị phạt.');
  fab('Revolutionary', '✊', '2 người ngồi cạnh nhau biết là cùng phe; 1 lần có thể bị nhận diện sai.');
  fab('Fiddler', '🎻', 'Một lần mỗi ván, Quỷ chọn 1 người phe đối diện; mọi người bầu xem ai trong 2 người thắng.');
  fab('Toymaker', '🧸', 'Quỷ có thể chọn không giết (ít nhất 1 lần mỗi ván). Phe ác vẫn nhận thông tin đầu ván.');
  fab('Fibbin', '🤥', 'Một lần mỗi ván, 1 người tốt có thể nhận thông tin sai.');
  fab('Duchess', '👑', 'Mỗi ngày 3 người có thể đến gặp bạn; đêm đó họ biết bao nhiêu người trong số họ là ác.');
  fab('Sentinel', '🗼', 'Có thể có thêm hoặc bớt 1 Outsider.');
  fab('Spirit of Ivory', '🐘', 'Không thể có quá 1 người ác phát sinh thêm.');
  fab('Djinn', '🧞', 'Dùng luật đặc biệt của Djinn cho script này.');
  fab('Storm Catcher', '⛈️', 'Một nhân vật được chỉ định chắc chắn có trong ván; người ác biết ai giữ nó.');
  fab('Bootlegger', '🥃', 'Script có luật “nhà” tuỳ chỉnh.');
  fab('Ferryman', '⛵', 'Ngày cuối, mọi người chết lấy lại phiếu ma.');

  const REMINDERS = [
    { text: 'Chết', icon: '💀' },
    { text: 'Say', icon: '🍺' },
    { text: 'Bị độc', icon: '🧪' },
    { text: 'Được bảo vệ', icon: '🛡️' },
    { text: 'Red herring', icon: '🐟' },
    { text: 'Điên', icon: '🌀' },
    { text: 'Mất năng lực', icon: '🚫' },
    { text: 'Bị xử', icon: '🪓' },
    { text: 'Đã đề cử', icon: '👉' },
    { text: 'Bị đề cử', icon: '🎯' },
    { text: 'Đã bỏ phiếu', icon: '✋' },
    { text: 'Nói dối?', icon: '🤥' },
    { text: 'Tin được', icon: '🤝' },
    { text: 'Tốt?', icon: '😇' },
    { text: 'Ác?', icon: '😈' },
    { text: 'Quỷ?', icon: '👹' },
    { text: 'Minion?', icon: '🔴' },
    { text: 'Outsider?', icon: '🟦' },
    { text: 'Đã chọn', icon: '📍' },
    { text: 'Thông tin', icon: 'ℹ️' },
  ];

  // Số lượng vai theo số người chơi: [Townsfolk, Outsider, Minion, Demon]
  const SETUP = {
    5: [3, 0, 1, 1], 6: [3, 1, 1, 1], 7: [5, 0, 1, 1], 8: [5, 1, 1, 1], 9: [5, 2, 1, 1],
    10: [7, 0, 2, 1], 11: [7, 1, 2, 1], 12: [7, 2, 2, 1], 13: [9, 0, 3, 1], 14: [9, 1, 3, 1], 15: [9, 2, 3, 1],
  };

  // Thứ tự gọi dậy ban đêm (theo night sheet chính thức, gồm cả nhân vật ngoài 3 script gốc
  // để nhân vật tự tạo/nhập trùng tên tự có vị trí). Số thứ tự = vị trí trong mảng + 1.
  const FIRST_NIGHT = [
    'dusk', 'lordoftyphon', 'kazali', 'apprentice', 'barista', 'bureaucrat', 'thief', 'boffin', 'philosopher',
    'alchemist', 'poppygrower', 'yaggababble', 'magician', '_minion', 'snitch', 'lunatic', 'summoner', '_demon',
    'king', 'sailor', 'marionette', 'engineer', 'preacher', 'lilmonsta', 'lleech', 'xaan', 'poisoner', 'widow',
    'courtier', 'wizard', 'snakecharmer', 'godfather', 'organgrinder', 'devilsadvocate', 'eviltwin', 'witch',
    'cerenovus', 'fearmonger', 'harpy', 'mezepheles', 'pukka', 'pixie', 'huntsman', 'damsel', 'amnesiac',
    'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'grandmother',
    'clockmaker', 'dreamer', 'seamstress', 'steward', 'knight', 'noble', 'balloonist', 'shugenja', 'villageidiot',
    'bountyhunter', 'nightwatchman', 'cultleader', 'spy', 'ogre', 'highpriestess', 'general', 'chambermaid',
    'mathematician', 'dawn', 'leviathan', 'vizier',
  ];
  const OTHER_NIGHT = [
    'dusk', 'barista', 'bureaucrat', 'thief', 'harlot', 'bonecollector', 'philosopher', 'poppygrower', 'sailor',
    'engineer', 'preacher', 'xaan', 'poisoner', 'courtier', 'innkeeper', 'wizard', 'gambler', 'acrobat',
    'snakecharmer', 'monk', 'organgrinder', 'devilsadvocate', 'witch', 'cerenovus', 'pithag', 'fearmonger', 'harpy',
    'mezepheles', 'scarletwoman', 'summoner', 'lunatic', 'exorcist', 'lycanthrope', 'legion', 'imp', 'zombuul',
    'pukka', 'shabaloth', 'po', 'fanggu', 'nodashii', 'vortox', 'lordoftyphon', 'vigormortis', 'ojo', 'alhadikhia',
    'lleech', 'lilmonsta', 'yaggababble', 'kazali', 'assassin', 'godfather', 'gossip', 'hatter', 'barber',
    'sweetheart', 'sage', 'banshee', 'professor', 'choirboy', 'huntsman', 'damsel', 'amnesiac', 'farmer', 'tinker',
    'moonchild', 'grandmother', 'ravenkeeper', 'empath', 'fortuneteller', 'undertaker', 'dreamer', 'flowergirl',
    'towncrier', 'oracle', 'seamstress', 'juggler', 'balloonist', 'villageidiot', 'king', 'bountyhunter',
    'nightwatchman', 'cultleader', 'butler', 'spy', 'highpriestess', 'general', 'chambermaid', 'mathematician',
    'dawn', 'leviathan',
  ];
  const NIGHT_SPECIAL = {
    dusk: { icon: '🌆', name: 'Hoàng hôn', text: 'Mọi người nhắm mắt. Xử lý Traveller vừa vào/rời ván.' },
    _minion: { icon: '🔴', name: 'Thông tin Minion', text: '(Từ 7 người) Đánh thức các Minion: cho biết nhau và ai là Quỷ.' },
    _demon: { icon: '👹', name: 'Thông tin Quỷ', text: '(Từ 7 người) Đánh thức Quỷ: cho biết các Minion và 3 nhân vật tốt không có trong ván.' },
    dawn: { icon: '🌅', name: 'Bình minh', text: 'Chờ vài giây rồi gọi mọi người mở mắt. Công bố ai đã chết.' },
  };

  return { norm, TEAMS, TEAM_ORDER, SCRIPTS, characters, REMINDERS, SETUP, FIRST_NIGHT, OTHER_NIGHT, NIGHT_SPECIAL };
})();
