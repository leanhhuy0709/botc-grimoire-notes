# Grimoire Notes

Web ghi chú cho Blood on the Clocktower: bàn token kéo thả, đánh dấu màu, nhắc nhở, nhân vật tự tạo và ghi chú Storyteller. Chạy trên cả PC lẫn điện thoại, mọi dữ liệu lưu trong localStorage của trình duyệt.

## Chạy

Web tĩnh, không cần build. Phục vụ thư mục này bằng bất kỳ static server nào, ví dụ:

```bash
python3 -m http.server 8000
```

rồi mở http://localhost:8000. Muốn dùng trên điện thoại thì deploy lên GitHub Pages / Netlify / Vercel (chỉ cần upload nguyên thư mục).

## Tính năng

### 🎲 Chơi với bot (Trouble Brewing)
- Bạn là 1 người chơi (phe tốt / ác / ngẫu nhiên), bot giữ các ghế còn lại, app làm Storyteller: đêm, thông tin, đề cử, bỏ phiếu, xử tử, Virgin, Slayer, Saint, Scarlet Woman, Mayor, Drunk, Poisoner, Recluse/Spy… đều theo luật.
- **Popup lựa chọn** đến lượt bạn: claim vai (thật hoặc bluff), công bố / bịa thông tin, nói chuyện riêng (hỏi vai, nói vai, hỏi họ nghi ai, nói bạn nghi ai, chia sẻ thông tin), buộc tội, bênh vực, chất vấn, đồng tình, Slayer, đề cử, bỏ phiếu, hành động đêm. Chọn người bằng nút trong popup hoặc chạm thẳng token trên bàn. Bot cũng có thể kéo bạn ra nói riêng.
- **Bot có chỉ số tính cách** (mô hình lấy từ dự án Nightfall/werewolf): Suy luận, Hiếu chiến, Lừa dối, Hoạt ngôn, Cả tin, Thận trọng, Theo số đông, Bốc đồng — 8 kiểu mẫu (Thám tử, Nóng nảy, Cái bóng, Kẻ lừa bịp, Cừu non, Đa nghi, Ngoại giao, Khó đoán). Mỗi bot giữ niềm tin log-odds “ai là phe ác”, chọn hành động bằng điểm tiện ích + softmax (nhiệt độ = Bốc đồng).
- Bàn ghi chú dùng song song: vai bot tự nhận được điền màu vàng, người chết tự đánh dấu, nhật ký có thể chép vào Ghi chú. Ván đang dở được lưu, tải lại trang thì chơi tiếp từ đầu pha (đêm/ngày) gần nhất.

### 📝 Ghi chú ván chơi

- **Bàn chơi**: tạo bàn N người xếp vòng tròn (kèm bảng phân vai chuẩn 5–15 người), thêm token trống, kéo thả token.
- **Token nhân vật**: Trouble Brewing, Bad Moon Rising, Sects & Violets, script “31/12” (by Long), Traveller, Fabled. Tìm theo tên hoặc năng lực (gõ không dấu cũng được).
- **Nhắc nhở**: bộ nhắc nhở chung, nhắc nhở của các nhân vật đang có trên bàn, nhắc nhở tự viết (được lưu lại). Nhắc nhở gắn với một người chơi sẽ đi theo người đó khi kéo hoặc khi xếp vòng tròn.
- **Đánh dấu màu**: xanh lá = chắc chắn, trắng = đoán, vàng = tự nhận, đỏ = nghi ngờ.
- **Trạng thái**: chết (khăn liệm), phiếu ma, tên người chơi, ghi chú riêng từng người.
- **Xoá**: xoá nhắc nhở / màu / trạng thái chết / vai, ván mới (giữ người chơi), xoá toàn bộ. Có hoàn tác (Ctrl/⌘+Z).
- **Nhân vật tự tạo**: tên, icon, phe, năng lực, nhắc nhở đi kèm. Lưu localStorage. Có thể nhập script JSON (kể cả homebrew).
- **Thứ tự đêm**: thứ tự gọi dậy đêm đầu và các đêm sau, gồm Hoàng hôn, Thông tin Minion/Quỷ và Bình minh. Xem được theo nhân vật đang trên bàn (kèm tên người chơi, ai đã chết) hoặc theo cả script. Có ô ✓ để đánh dấu đã gọi; dấu ✓ tự xoá khi bấm “+ Đêm” trong ghi chú. Nhân vật tự tạo được chọn vị trí “Sau <nhân vật>”.
- **Ghi chú Storyteller**: ô ghi chú với mốc 🌙 Đêm / ☀️ Ngày, kèm danh sách ghi chú theo người chơi.
- **Xuất / nhập ván** dạng JSON để chuyển máy hoặc lưu trữ.

## Cập nhật bản deploy

Khi sửa CSS/JS, tăng số `?v=` trong `index.html` để trình duyệt (và điện thoại) tải bản mới thay vì dùng cache.

## Cấu trúc

- `index.html`: khung trang
- `css/styles.css`: giao diện (responsive, bottom sheet trên mobile, panel bên phải trên PC)
- `js/data.js`: dữ liệu nhân vật, nhắc nhở, bảng phân vai, thứ tự đêm
- `js/app.js`: logic bàn, token, kéo thả, các panel, lưu trữ
- `js/bot-config.js`: chỉ số tính cách, kiểu bot, tên bot, vai Trouble Brewing
- `js/bot-brain.js`: bộ não bot (niềm tin, hành động ban ngày, lựa chọn ban đêm, đề cử, bỏ phiếu, nói riêng)
- `js/bot-speech.js`: câu thoại tiếng Việt theo giọng
- `js/bot-game.js`: engine luật + popup lựa chọn + nối với bàn ghi chú
