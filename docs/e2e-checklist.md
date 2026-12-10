# Danh sách test e2e

Đây là những gì cần kiểm tra bằng tay hoặc bằng trình duyệt tự động (Playwright) trên local và prod. Unit test (`pnpm test`) không thay được các bước này.

**Quy ước**
- Mỗi khi làm tính năng mới hay sửa tính năng cũ thì cập nhật file này: thêm mục mới, sửa các bước đã đổi, ghi lại lỗi từng gặp để test lại.
- Chỉ chạy e2e khi được yêu cầu, và chạy theo file này.
- Mỗi mục ghi các bước, và kết quả đúng ở sau dấu "→".
- Mục đánh dấu **[2 người]** cần hai tài khoản cùng lúc (local: Bot A/Bot B; prod: QA Bot A/QA Bot B).
- Mục đánh dấu **[prod]** phải test trên prod, vì local không lộ ra lỗi đó.

**Lưu ý khi chạy**
- Local: `BOTS=0 pnpm dev`. Database pglite nằm trong bộ nhớ: mỗi lần server reload (sửa `packages/shared` hay `apps/server`) thì tài khoản mất, phải đăng nhập lại.
- Prod không có `window.__playground`. Để di chuyển thì bấm minimap (phím M) hoặc dùng phím, không gọi hook debug.
- Ngay sau deploy, server khởi động lại nên mọi người quay về sân chính.
- Để biết đang ở khu nào thì đọc dòng khu trong khung chào ("Thứ…, ngày… · <khu>"). Đừng tìm tên khu ở bất kỳ đâu trên trang, vì nhãn cổng cũng mang tên khu.
- Bấm minimap vào điểm ở khu khác thì nhân vật đi qua cổng rồi dừng ở chỗ vào, không đi tiếp.
- Nhân vật đứng yên lâu với trạng thái "đang làm việc" sẽ tập thể dục (nằm chống đẩy). Đó không phải lỗi tư thế.
- Đóng dev server khi xong (cổng 4000/5173). Tiến trình Vite cũ còn sống sẽ làm lần chạy sau lỗi "command lock".

## 1. Tài khoản và nhân vật
- Đăng ký hoặc đăng nhập bằng mã email → vào được thế giới, tên hiển thị đúng.
- Tạo nhân vật lần đầu, rồi sửa nhân vật (nút "Nhân vật") → người khác thấy ngoại hình mới **[2 người]**.
- Đăng xuất rồi đăng nhập lại → vẫn còn phiên đăng nhập (refresh token xoay vòng).

## 2. Đi lại, camera, giao diện
- Desktop:
  - click để đi (tự tìm đường) và WASD;
  - Shift để chạy;
  - giữ chuột phải để xoay camera;
  - cuộn để zoom.
- Ngày/đêm theo giờ thật; khung chào hiện giờ mặt trời mọc và lặn.
- Minimap (M): thấy các khu, bấm để đi tới; các khu khác bị làm mờ.
- Song ngữ VI/EN: đổi ngôn ngữ thì toàn bộ chữ đổi theo.

## 3. Nhiều người, chat, biểu cảm **[2 người]**
- Thấy nhau đi lại mượt; danh sách "Mọi người" đúng số người.
- Chat theo khu, có bong bóng lời nói; kênh chat cả phòng bật/tắt được.
- Biểu cảm (phím R) → người kia thấy.
- Mở tab thứ hai cùng tài khoản → tab cũ hiện thông báo bị thay thế **[prod]** (từng lỗi: proxy làm rơi frame đóng kết nối; đã sửa bằng tin `bye`).

## 4. Tương tác trong sân chính
- Ngồi ghế đá, rồi đứng dậy (F).
- Bật/tắt đèn lồng → người khác thấy đèn đổi **[2 người]**.
- Ôm cây, nhặt lá, đá cây cho rơi táo, nhặt táo.
- Xin quẻ ở bàn thờ: mỗi ngày một quẻ.
- Bảng tin (ghi chú) và đồng hồ giờ địa phương của mọi người.
- Động vật:
  - chó nhặt cành cây;
  - mèo nằm ghế (bế mèo, đuổi mèo);
  - chim, rắc hạt ở tổ chim;
  - cho cá ăn ở hồ.

## 5. Các khu và cổng
- Qua từng cổng thì sang đúng khu và quay về được:
  - hiên trà;
  - hồ sen;
  - sân chơi;
  - văn phòng;
  - khu nghỉ (cổng chính phía nam).
- Chỉ thấy và chat với người cùng khu **[2 người]**.
- Tải lại trang → về lại khu và vị trí cũ.

## 6. Hiên trà và hồ sen
- Pha trà rồi rót trà, pha cà phê phin (chờ nhỏ giọt) rồi uống; mang đồ uống qua cổng vẫn còn.
- Cho cá trong bể thủy sinh ăn.
- Câu cá: thả câu, giật đúng lúc cá cắn, xem túi cá, thả cá, xem bảng xếp hạng.
- Cho vịt ăn bánh mì.

## 7. Sân chơi dân gian **[2 người]**
- Ô ăn quan, cờ caro, cờ gánh: hai người ngồi, đi đúng lượt; đi sai nước thì báo lỗi.
- Bầu cua: đặt cược bằng điểm, hết giờ thì mở bát.

## 8. Văn phòng
- Nhận bàn, đặt bảng tên, bày đồ trang trí; bàn của người khác thì không ngồi được.
- Bàn tập trung: ngồi vào thì chạy pomodoro chung 25/5.
- Phòng họp:
  - trạng thái "Đang họp";
  - có LiveKit thì gọi chung và chia sẻ màn hình lên màn hình 3D **[2 người]**.

## 9. Trạng thái và voice
- Đổi trạng thái (tập trung, họp, nghỉ); để tab ẩn thì tự chuyển sang vắng mặt.
- Voice theo khu: nghe người cùng khu, càng xa càng nhỏ; sang khu khác thì đổi kênh **[2 người]**.

## 10. Phòng riêng (M3.2, M18, M21) **[2 người]**
- Tạo phòng có mật khẩu → người khác vào được bằng mật khẩu hoặc bằng link mời.
- Nút "Đổi phòng" hiện tên phòng; "Về phòng chung" hoạt động.
- Chủ phòng (nút "⚙ Quản lý"):
  - đổi tên và mô tả → người trong phòng thấy ngay ở khung chào;
  - đổi mật khẩu;
  - tạo link mời mới → link cũ hết hiệu lực;
  - mời ra → người bị mời ra thấy "Chủ phòng đã mời bạn ra…" **[prod]**;
  - chặn → người bị chặn mở link thì báo đã bị chặn; bỏ chặn thì vào lại được.
- Xoá phòng → người trong phòng được đưa về phòng chung.

## 11. Hướng dẫn người mới (M13, M18)
- Tài khoản mới đi hết các bước hướng dẫn, gồm hai bước về phòng và mời người khác.
- Bản điện thoại nói về vuốt và chụm hai ngón.

## 12. Điện thoại (M8, M20)
- Trình duyệt di động:
  - vuốt một ngón để xoay góc nhìn, chụm hai ngón để zoom;
  - joystick để đi;
  - thanh công cụ cuộn ngang được;
  - khung chào thu gọn.
- Màn hình nằm ngang (thấp): giao diện thu gọn, không che nhau.

## 13. Tết (M17)
- Dùng giờ giả để test ngoài mùa Tết:
  - mai đào, câu đối, đèn lồng;
  - đếm ngược giao thừa, pháo hoa;
  - nhận lì xì (thành điểm bầu cua);
  - xin chữ ông đồ.

## 14. Bot (M19)
- `BOTS=n` thì có n bot đi lại và làm việc ngẫu nhiên.
- Prod đang để `BOTS=0`: kiểm tra không có bot nào.
- Bot không vào bồn tắm hay giường.

## 15. Khu nghỉ (M22)
- Qua cổng chính sang khu nghỉ, có nhãn cổng "Khu nghỉ"; minimap có hồ bơi.
- Hồ bơi: đi xuống nước thì chỉ thấy đầu, có gợn sóng; lên bờ thì đứng lại bình thường.
- Bồn tắm **[2 người]**:
  - A vào bồn trống thì vào thẳng (thấy "Đang ngâm mình", nước tới ngực).
  - B đứng cạnh thấy "Bồn tắm nóng · Xin tắm chung" → A nhận hộp thoại "B xin vào tắm chung [Cho vào] [Không]".
  - B thấy "Đang chờ A đồng ý… (30s)" và số giây giảm dần (từng lỗi: hiện 62s).
  - A bấm Không → B thấy "A không đồng ý". B xin lại, A bấm Cho vào → B vào bồn.
  - Không ai trả lời sau 30 giây → B thấy lời xin hết hạn, hộp thoại bên A tự đóng.
  - A ra khỏi bồn khi B đang chờ → lời xin bị huỷ.
  - Bồn đầy → hiện "Hết chỗ rồi".
  - Bồn đá 4 người: bấm vào được từ mọi phía quanh bồn.
- Phòng ngủ **[2 người]**:
  - 4 phòng; nằm giường thì nằm ngửa, nhắm mắt, nhãn tên thấp xuống.
  - Xin ngủ chung giống bồn tắm; "Dậy" (F) thì bước ra cạnh giường.
- Không có lỗi console ở cả hai trình duyệt.

## 16. Deploy trên VPS **[prod]**

Prod chạy trên VPS DigitalOcean: web `https://office.phamgiavy.com`, API `https://api-office.phamgiavy.com` (Nginx + certbot, Postgres trong Docker). Push lên `main` thì workflow `Deploy` build trên GitHub rồi chép lên VPS.

- Workflow `Deploy` xanh, bước "Restart server" thấy `/health` trả 200.
- `https://api-office.phamgiavy.com/health` → 200; chứng chỉ HTTPS hợp lệ.
- Mở `https://office.phamgiavy.com/r/<id>` trực tiếp (không qua trang chủ) → vào đúng phòng, không 404.
- Đăng nhập bằng mã email → mail tới (SMTP Resend vẫn chạy).
- **[2 người]** Hai người thấy nhau đi lại, chat được, và kết nối giữ được hơn 2 phút không bị ngắt (Nginx `proxy_read_timeout` cho WebSocket). Mở DevTools → Network → WS: không thấy kết nối lại liên tục.
- Bị mời ra khỏi phòng (M21) vẫn nhận được tin `bye` qua Nginx.
