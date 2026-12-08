# Lộ trình

## Định hướng

- **Thế giới 3D low-poly**, camera nhìn chéo từ trên xuống, nhân vật chibi dựng từ khối cơ bản (không cần file model) nên dễ tuỳ biến: da, mắt, lông mày, miệng, râu, tóc, áo, phụ kiện.
- Khu vực theo chủ đề vườn Việt: sân chính, hiên trà, bên hồ sen, thư phòng, vườn tre. Mỗi khu là một "phòng" realtime riêng.
- Chạy trên browser; app iOS/Android đóng gói chính web app bằng **Capacitor**.

## Công nghệ đã chọn

| Phần        | Lựa chọn                                              | Lý do                                                                |
| ----------- | ----------------------------------------------------- | -------------------------------------------------------------------- |
| Render 3D   | three.js qua **React Three Fiber** + drei             | Viết scene bằng component React, cùng hệ với UI                      |
| Realtime    | WebSocket (`ws`) gắn vào server Express hiện tại      | Giao thức JSON nhỏ, kiểm tra bằng zod; xác thực bằng access token    |
| DB          | PostgreSQL + Drizzle                                  | Dữ liệu quan hệ: nhân vật, túi đồ, cá, bảng xếp hạng; có transaction |
| Auth        | Mã qua email + JWT ngắn hạn + refresh token xoay vòng | Dùng được cho cả web lẫn app mobile                                  |
| Mobile      | Capacitor                                             | Dùng lại gần như toàn bộ code web                                    |
| Voice (sau) | LiveKit                                               | Nghe theo khoảng cách / theo khu                                     |

## Các mốc

- [x] **M0: Nền + đăng nhập.** Monorepo, đăng nhập bằng mã email, đặt tên, VI/EN, Postgres/PGlite, test.
- [x] **M1: Tạo nhân vật.** Nhân vật chibi dựng từ khối cơ bản (`CharacterModel`), mặt vẽ bằng canvas texture, chớp mắt; màn tạo/đổi nhân vật có xem trước xoay được, Randomise; lưu ở bảng `characters` (JSONB, server kiểm tra bằng zod).
- [x] **M2: Đi dạo một mình.** Sân chính (bản đồ là dữ liệu trong `packages/shared/src/world`: đình, hồ sen, cổng, đèn đá, ghế, bảng tin, rừng cây), WASD / phím mũi tên / joystick, Shift chạy, va chạm có trượt, camera đi theo (Q/E, kéo chuột, cuộn để zoom), cây che thì mờ đi, biển cổng "Sắp mở".
- [x] **M2.1: Click để đi + ngày/đêm.** Click chuột trái/chạm để đi (A* trên lưới 0,5 m, làm mượt đường), chuột phải xoay/ngẩng camera. Trời theo giờ thật: vị trí mặt trời/mặt trăng, pha trăng, mọc/lặn tính thiên văn; bóng đổ theo hướng mặt trời/trăng; sao, đèn lồng sáng ban đêm; `?time=` / `?speed=` để xem thử.
- [x] **M3: Multiplayer.** WebSocket `/ws` (giao thức trong `packages/shared/src/realtime.ts`): thấy nhau di chuyển (10 lần/giây, làm mượt), tên trên đầu, bong bóng lời nói, chat của khu (giữ 50 tin gần nhất trong bộ nhớ, chống spam), danh sách People (bấm để đi tới), đổi nhân vật/tên hiện ngay cho mọi người, tự kết nối lại, mở tab khác thì tab cũ nhường chỗ, vào lại thì về chỗ cũ. Server giới hạn tốc độ và phạm vi di chuyển.
- [x] **M3.1: Tương tác trong sân.** Khung tương tác chung (dữ liệu trong `packages/shared/src/world/interactions.ts`, server kiểm tra khoảng cách): ghế đá ngồi/đứng (mỗi ghế 2 chỗ, có người thì không ngồi được), đèn đá bật/tắt cho cả sân, cây: ôm, nhặt lá, đá cho rung và rơi táo (mỗi cây 20 giây một quả), nhặt táo ăn (ai tới trước được). Phím F hoặc 1/2/3, hoặc click thẳng vào vật để tự đi tới làm.
- [x] **M3.2: Phòng riêng.** Tạo phòng (ID + mật khẩu), mỗi phòng là một bản sao riêng của sân (người, chat, ghế, đèn, táo riêng). Link chia sẻ `/r/<id>#k=<mã mời>` cho vào thẳng; vào từ danh sách thì nhập mật khẩu một lần (sau đó là thành viên). Chủ phòng xoá được phòng; người đang ở trong được đưa về sân chính.
- [x] **M3.3: Động vật.** Server mô phỏng con vật trong từng phòng (10 lần/giây, chỉ khi có người): chó theo người gần nhất, đi lang thang, tự ngậm cành cây chơi, nhặt cành cây người chơi ném và mang về, vuốt ve được; mèo tìm ghế trống để nằm (ghế có mèo thì phải bế lên hoặc đuổi đi mới ngồi được), bế lâu thì tự nhảy xuống; chim bay vòng cung, đậu trên ghế, lan can hồ, nóc đèn hoặc mổ dưới đất, giật mình bay đi khi người hoặc chó tới gần. Tổ chim: lấy thức ăn rồi rải ra sân, chim bay xuống bu vào ăn (lúc ăn bạo dạn hơn), ăn hết thì tản đi. Hồ sen có 7 con cá (koi cam-trắng, koi đỏ, koi vàng kim, cá vàng, cá chép đen) bơi theo đồng hồ chung nên mọi máy thấy giống nhau, thỉnh thoảng ngoi lên tạo gợn sóng; túi thức ăn ở bờ hồ: rải xuống thì cá bu vào đớp. Dữ liệu ở `packages/shared/src/world/animals.ts`, mô phỏng ở `apps/server/src/realtime/animals.ts`.
- [x] **M4: Trạng thái làm việc.** Đang làm việc 💻 / Tập trung 🎧 / Đang họp 📅 / Nghỉ giải lao ☕, kèm ghi chú ngắn và hẹn giờ (15/25/50/90 phút, hết giờ tự về "Đang làm việc"; hết giờ tập trung thì nhắc nghỉ). Lưu trong DB (`PUT /me/status`). Tự "Vắng mặt" 💤 khi ẩn tab 1 phút hoặc không thao tác 5 phút. Hiện cạnh tên trên đầu và trong People; đang tập trung thì chat không hiện số chưa đọc.
- [x] **M5: Hiên trà.** Cổng "Hiên trà" đã mở: lối đi qua rừng tới khoảng trống có nhà hiên mái ngói, rặng tre, đèn đá. Bếp trà: pha một ấm (ngấm 8 giây) đặt lên bàn, 6 chén, ai cũng rót được, kể cả đang ngồi ghế ở bàn (ghế ở bàn luôn quay vào bàn, đứng dậy ra phía sau). Quầy phin: cà phê nhỏ giọt 20 giây trong tay rồi mới uống. Mỗi lần uống một ngụm (trà 3, cà phê 4), có thể đặt xuống. Server giữ ấm, số chén, số ngụm và thời gian (`apps/server/src/realtime/tea.ts`); mọi người thấy pha, rót, nhấp, phin nhỏ giọt, khói trà; nhãn trên bàn "còn N chén". Ấm để quá 20 phút thì nguội, được dọn đi.
- [x] **M6: Hồ sen.** Cổng "Bên hồ sen" phía tây đã mở: hồ sen lớn với cầu gỗ, bóng cá bơi dưới nước, lau sậy, 4 chỗ câu, bảng câu cá. Câu cá: thả câu, chờ phao chìm (3–10 giây, server quyết định), giật cần kịp lúc (cá càng hiếm càng ít thời gian: 1,2 s → 0,65 s); giật sớm cá sợ, chậm cá sổng; đi khỏi chỗ là thu cần. 8 loài (cá rô … cá chép vàng huyền thoại), cân nặng ngẫu nhiên. Túi cá lưu trong DB (bảng `catches`, tối đa 20 con), thả về hồ khi đứng gần nước. Bảng xếp hạng: con nặng nhất của mỗi người, câu nhiều nhất 7 ngày. Ai cũng thấy cần, dây, phao, cá giơ lên và bong bóng "🎣 Cá chép · 2,3 kg".
- [x] **M7: Tiện ích.** Xin quẻ: bàn thờ nhỏ cạnh đình (lư hương, ống quẻ), lắc ống ra một quẻ mỗi ngày (24 quẻ song ngữ, server chọn theo người và ngày theo múi giờ của họ; xin lại vẫn quẻ đó), mọi người thấy động tác lắc và bong bóng "🎋 Thượng cát". Bảng ghim: mỗi phòng một bảng (bảng `notes`), ghim lời nhắn 200 ký tự, 5 màu giấy, tối đa 40 tờ, 10 giây một tờ; người viết (hoặc chủ phòng) gỡ được; giấy hiện lên bảng 3D, cả phòng cập nhật ngay. Đồng hồ: bấm vào đồng hồ (hoặc T) xem giờ địa phương của mọi người đang online, sớm/muộn hơn bao nhiêu. Bản đồ (M): sân, hiên trà, hồ sen, mọi người là chấm, bấm để đi tới. Âm thanh nền tạo bằng WebAudio: chim và ve ban ngày, dế ban đêm, nước khi gần hồ, tiếng xóc quẻ, tiếng ghim; nút tắt/bật được nhớ. Phím tắt: ? mở bảng phím tắt, M/B/N/T, Esc đóng.
- [x] **M8: Mobile.** App iOS/Android đóng gói web app bằng Capacitor (`apps/web/android`, `apps/web/ios`, `pnpm mobile:sync`). Refresh token trong Keychain/Keystore (Android tắt Auto Backup). Push: server lưu token thiết bị (bảng `push_tokens`, `PUT/DELETE /me/push-token`), gửi qua FCM HTTP v1 (Android) và APNs (iOS) khi người đang vắng bị `@nhắc tên` trong chat hoặc có giấy mới trên bảng ghim phòng riêng; giới hạn tần suất; token hết hạn tự xoá; thông báo theo ngôn ngữ người nhận; chạm vào thì mở đúng phòng. Nút Back của Android, link `officeplayground://r/<id>#k=…`, chừa vùng tai thỏ/thanh hệ thống, link mời trong app trỏ về địa chỉ web.
- [ ] **M9: Voice** theo khu bằng LiveKit.

## Nguyên tắc

- Server quyết định mọi tương tác (ai ngồi ghế nào, câu được cá gì); client chỉ gửi ý định và hiển thị.
- Vị trí và trạng thái tức thời nằm trong bộ nhớ của room; DB chỉ lưu kết quả lâu dài.
- Interactable định nghĩa bằng dữ liệu (vị trí, loại, hành động) để thêm hoạt động mới mà không phải sửa engine.
