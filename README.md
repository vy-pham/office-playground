# Office Playground

Không gian 3D low-poly trên trình duyệt (và app mobile) cho đồng nghiệp làm việc remote: tạo nhân vật, đi dạo trong khu vườn, ngồi uống trà, câu cá, trò chuyện.

Hiện có: **đăng nhập / đăng ký bằng mã gửi qua email**, đặt tên hiển thị, **tạo nhân vật 3D** (da, mắt, lông mày, miệng, râu, tóc, trang phục, phụ kiện), **đi dạo trong sân chính** (click chuột trái để đi tới, tự tìm đường; giữ chuột phải để xoay/ngẩng camera; WASD / phím mũi tên, Shift chạy; chạm hoặc joystick trên điện thoại), **ngày/đêm theo giờ thật**, **nhiều người cùng lúc** (thấy nhau đi lại, chat và bong bóng lời nói, danh sách People), **tương tác với đồ vật** (ngồi ghế đá, bật/tắt đèn, ôm cây, nhặt lá, đá cây rơi táo), **phòng riêng** có mật khẩu và link mời, **sáu khu tách biệt** (sân chính, hiên trà, hồ sen, sân chơi, văn phòng, khu nghỉ: qua cổng là sang khu khác, chỉ thấy, chat và nói chuyện với người cùng khu; có thêm kênh chat cả phòng, bật/tắt được), **động vật** (chó nhặt cành cây, mèo nằm ghế, chim bay đậu ở sân; bể cá thủy sinh và mèo ở hiên trà; đàn vịt ở hồ sen), **trò chơi dân gian** ở sân chơi (ô ăn quan, cờ caro, cờ gánh cho 2 người; bầu cua cá cọp nhiều người bằng điểm chơi), **biểu cảm** (vẫy tay, vỗ tay, thả tim…: phím R), **bàn làm việc riêng** ở văn phòng (nhận bàn, bảng tên, bày đồ trang trí), **bàn tập trung** với pomodoro chung 25/5, **phòng họp** (trạng thái họp; có LiveKit thì gọi chung và chia sẻ màn hình lên màn hình 3D), **khu nghỉ** sau cổng chính (hồ bơi: đi xuống nước là bơi; nhà tắm có bồn nóng 2 và 4 người; 4 phòng ngủ giường đôi; bồn hoặc giường đã có người thì phải xin, người vào trước cho hoặc không), **Tết âm lịch** tự bật theo lịch (mai đào, câu đối, đèn lồng, pháo hoa giao thừa, nhận lì xì thành điểm chơi, xin chữ ông đồ), **trạng thái làm việc** (tập trung, họp, nghỉ, tự vắng mặt), **voice chat theo khu** (LiveKit: nghe người cùng khu, càng gần càng rõ), **app iOS/Android** (Capacitor, token trong Keychain/Keystore, thông báo đẩy khi được nhắc tên), song ngữ VI/EN. Lộ trình các phần tiếp theo ở [docs/roadmap.md](docs/roadmap.md).

## Cấu trúc

```
apps/
  server/    API: Node + Express 5, Drizzle ORM, PostgreSQL (PGlite khi không có Postgres)
  web/       Vite + React 19 + Tailwind 4, React Three Fiber (3D)
packages/
  shared/    Schema (zod), kiểu dữ liệu, bản đồ và va chạm dùng chung giữa client và server
infra/       docker-compose: Postgres + Mailpit
docs/        Lộ trình, ghi chú thiết kế
```

## Chạy ở máy local

Yêu cầu: Node ≥ 22.13, pnpm 10. Docker là tuỳ chọn.

```bash
pnpm install
```

**Cách 1: đầy đủ với Docker** (Postgres thật, email vào Mailpit)

```bash
pnpm infra:up
cp apps/server/.env.example apps/server/.env
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:4000 (web gọi qua `/api`, Vite proxy sang)
- Hộp thư Mailpit (xem mã đăng nhập): http://localhost:8025

**Cách 2: không cần Docker**

```bash
pnpm dev
```

Server tự dùng PGlite (Postgres nhúng, dữ liệu nằm trong bộ nhớ và mất khi tắt) và **in mã đăng nhập ra log** của server. Muốn giữ dữ liệu thì đặt `PGLITE_DIR=.data/pglite`.

## Ngày và đêm

Bầu trời chạy theo **giờ thật**: vị trí mặt trời, mặt trăng (cả pha trăng), giờ mọc/lặn được tính thiên văn cho một địa điểm chung của văn phòng (mặc định TP.HCM). Ánh sáng và bóng đổ theo hướng mặt trời; ban đêm là ánh trăng, sao và đèn lồng.

- Đổi địa điểm: `VITE_WORLD_LATITUDE` / `VITE_WORLD_LONGITUDE` (trong `apps/web/.env`).
- Xem thử giờ khác: thêm vào URL `?time=18:30` hoặc `?time=2026-12-24T21:00`; tua nhanh: `&speed=600` (10 phút trời mỗi giây).
- Ngẩng lên ngắm trời: giữ chuột phải và kéo lên.

## Lệnh thường dùng

| Lệnh                           | Việc                                                      |
| ------------------------------ | --------------------------------------------------------- |
| `pnpm dev`                     | Chạy API + web                                            |
| `pnpm test`                    | Test (server dùng PGlite, không cần Docker)               |
| `pnpm typecheck`               | Kiểm tra kiểu                                             |
| `pnpm lint` / `pnpm format`    | Biome                                                     |
| `pnpm build`                   | Build production                                          |
| `pnpm db:generate`             | Sinh migration sau khi sửa `apps/server/src/db/schema.ts` |
| `pnpm infra:up` / `infra:down` | Bật / tắt Postgres + Mailpit                              |

Migration tự chạy khi server khởi động.

## Đăng nhập hoạt động thế nào

1. `POST /auth/request-code { email }`: gửi mã 6 số, hết hạn sau 10 phút. Phải đợi 60 giây mới được gửi lại, mỗi email tối đa 5 mã/giờ. Câu trả lời luôn giống nhau dù email đã có tài khoản hay chưa.
2. `POST /auth/verify { email, code }`: tạo tài khoản nếu chưa có, trả về `accessToken` (JWT, 15 phút) và `refreshToken` (30 ngày). Nhập sai 5 lần thì mã bị huỷ.
3. Gọi API với `Authorization: Bearer <accessToken>`.
4. `POST /auth/refresh { refreshToken }`: lấy cặp token mới, token cũ bị vô hiệu. Nếu một refresh token đã bị xoay mà vẫn được dùng lại, server thu hồi mọi phiên của user đó.
5. `POST /auth/logout { refreshToken }`.
6. `GET /me`, `PATCH /me { displayName?, locale? }`, `PUT /me/character { character }`, `PUT /me/status { kind, note?, minutes? }`.
7. Phòng: `GET /rooms`, `POST /rooms { id, password }`, `POST /rooms/:id/join { password? | invite? }`, `GET /rooms/:id/invite`, `DELETE /rooms/:id`. Mật khẩu phòng lưu dạng scrypt; ai đã vào một lần (bằng mật khẩu hoặc link) thành thành viên.
8. Voice: `GET /voice` → `{ enabled }`, `POST /rooms/:id/voice-token` → `{ url, token, room, area }` (token LiveKit cho khu đang đứng, chỉ thành viên phòng đang kết nối).
9. Push (app mobile): `PUT /me/push-token { token, platform: 'android' | 'ios' }`, `DELETE /me/push-token { token }`.
10. Realtime: mở WebSocket tới `/ws` rồi gửi `{ t: 'hello', token, room? }` trong 5 giây (phòng khác sân chính phải là thành viên). Mỗi khu là một room riêng trên server; `{ t: 'say', text, channel: 'room' }` gửi cho mọi khu của phòng (mặc định `'area'`); `{ t: 'travel', to }` khi đứng ở cổng để sang khu khác, `welcome.area` cho biết đang ở khu nào. Giao thức nằm ở `packages/shared/src/realtime.ts`.

Mã đăng nhập được lưu dạng HMAC, refresh token dạng SHA-256. Access token chỉ nằm trong bộ nhớ. Refresh token: web giữ trong localStorage, app mobile giữ trong iOS Keychain / Android Keystore (`secureTokenStorage`).

## Cấu hình server

Xem [apps/server/.env.example](apps/server/.env.example). Khi `NODE_ENV=production` bắt buộc phải có `JWT_SECRET` (≥ 32 ký tự), `DATABASE_URL` và `SMTP_URL`.

- `ALLOWED_EMAIL_DOMAINS=congty.com`: chỉ cho email công ty đăng nhập.
- `SMTP_URL`: dùng được với mọi dịch vụ SMTP (Resend, SES, Google Workspace, Microsoft 365…).
- `CORS_ORIGINS`: thêm `capacitor://localhost,https://localhost` để app iOS / Android gọi được API.
- Push: `FCM_SERVICE_ACCOUNT` (Android), `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID`, `APNS_PRODUCTION` (iOS). Xem phần "App mobile".

## Deploy

Web trên **Vercel**, API trên **Render**, database **Neon** (Postgres), email qua **Resend**. Mọi thứ đặt ở vùng Singapore / Tokyo.

- **Vercel** (project root `apps/web`, cấu hình trong [apps/web/vercel.json](apps/web/vercel.json)): push lên `main` là deploy production, mỗi PR có link preview. Biến môi trường: `VITE_API_URL=https://<api>.onrender.com` (không có `/api`).
- **Render** (web service, root là gốc repo):
  - Build: `pnpm install --frozen-lockfile --prod=false && pnpm --filter @playground/server build`
  - Start: `node apps/server/dist/main.js`
  - Biến môi trường: `NODE_ENV=production`, `NODE_VERSION=24`, `TRUST_PROXY=1`, `MIGRATIONS_DIR=apps/server/drizzle`, `JWT_SECRET`, `DATABASE_URL` (Neon, kết nối trực tiếp, `sslmode=verify-full`), `SMTP_URL`, `MAIL_FROM`, `CORS_ORIGINS=https://<web>.vercel.app`.
  - Migration tự chạy khi server khởi động. Chỉ chạy **1 instance** (phòng và bàn chơi nằm trong bộ nhớ).
  - Gói Free ngủ sau 15 phút không có ai, lần mở đầu chờ khoảng 1 phút và người đang online bị ngắt.
- **Resend**: domain gửi mail đã xác minh, API key chỉ có quyền gửi. Gói Free của Render chặn cổng SMTP 25/465/587, nên dùng cổng 2587: `SMTP_URL=smtp://resend:<API_KEY>@smtp.resend.com:2587`.

## Voice chat

Dùng **LiveKit**. Mỗi khu trong mỗi phòng của playground là một phòng LiveKit (`playground-<id>.<khu>`, ví dụ `playground-main.tea`); server chỉ phát token cho người vào được phòng đó, quyền phát chỉ là micro.

- Bấm **Voice** (hoặc phím **V**) để vào, mic bật sẵn; V bật/tắt mic; nút cạnh đó để rời. Không cho phép micro thì vẫn nghe được.
- **Theo khu**: sân chính, hiên trà, hồ sen là các khu riêng, chỉ nghe người cùng khu. Qua cổng sang khu khác thì app tự vào kênh của khu mới, giữ nguyên trạng thái mic. Trong tầm 3 m nghe rõ, nhỏ dần, từ 14 m thì im (`packages/shared/src/voice.ts`).
- Không nghe được ai thì app ngắt luồng âm thanh của người đó (sau 3 giây) để đỡ tốn băng thông; lại gần thì nối lại.
- Trên đầu nhân vật và trong People: 🎙️ đang trong voice, 🔇 tắt mic, viền xanh khi đang nói.
- Đổi phòng hoặc thoát thì tự rời voice.

Cấu hình server: `LIVEKIT_URL` (địa chỉ cho client, `wss://…`), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, tuỳ chọn `LIVEKIT_ROOM_PREFIX`. Không có thì nút Voice không hiện. Khi dev: `pnpm infra:up` có sẵn LiveKit (`LIVEKIT_URL=ws://localhost:7880`, key `devkey`, secret `secret`). Production dùng LiveKit Cloud hoặc tự host.

**Bot đồng nghiệp:** server thả sẵn vài bot (tên có đuôi 🤖) đi dạo và dùng đồ vật trong phòng chung cho đỡ vắng. Biến `BOTS` đặt số bot (mặc định 10, `0` là tắt, tối đa 30).

Token chỉ cấp cho kênh của khu mà người đó đang đứng (server biết qua kết nối realtime; chưa kết nối thì trả 403), nên người ở khu khác không nghe được.

## App mobile (iOS / Android)

App đóng gói chính web app bằng **Capacitor** (`apps/web/android`, `apps/web/ios`). Khác với bản web:

- Refresh token nằm trong **Keychain** (iOS) / **Keystore** (Android). Android tắt Auto Backup để token không bị sao lưu.
- **Thông báo đẩy**: khi bạn không ở trong playground mà có người viết `@Tên bạn` trong chat (ở sân chính hoặc phòng bạn vào được), hoặc có giấy mới ghim lên bảng ở phòng riêng của bạn. Mỗi phòng tối đa 1 thông báo nhắc tên mỗi 30 giây, 1 thông báo bảng ghim mỗi phút. Chạm vào thông báo thì mở đúng phòng đó.
- Nút **Back** của Android đóng bảng / hộp thoại đang mở, rồi về phòng trước, rồi thu nhỏ app.
- **Link mời** mở app: `officeplayground://r/<id>#k=<mã>`. Link chia sẻ trong app là địa chỉ web (`VITE_PUBLIC_URL`, mặc định là origin của API).
- Giao diện chừa chỗ cho tai thỏ, thanh trạng thái, thanh home.

**Build** (cần Android Studio cho Android; Xcode trên macOS cho iOS):

```bash
cd apps/web
VITE_API_URL=https://play.congty.com/api VITE_PUSH=1 pnpm mobile:sync   # build web + chép vào android/ios
pnpm android    # mở Android Studio
pnpm ios        # mở Xcode
```

`VITE_API_URL` phải là địa chỉ https tuyệt đối của API. Thử trên điện thoại khi đang phát triển (live reload): `CAP_SERVER_URL=http://<IP máy>:5173 pnpm exec cap run android`. App id mặc định là `com.officeplayground.app`, đổi bằng `CAP_APP_ID` trước khi `cap sync` lần đầu.

**Bật push** (`VITE_PUSH=1` khi build; không có thì app không xin quyền thông báo):

- Android: tạo project Firebase, thêm app Android cùng app id, tải `google-services.json` vào `apps/web/android/app/` (không commit). Trên server đặt `FCM_SERVICE_ACCOUNT` = JSON service account (nguyên văn hoặc base64) có quyền Firebase Cloud Messaging. **Đừng build với `VITE_PUSH=1` khi chưa có `google-services.json`**: Android sẽ crash lúc đăng ký push.
- iOS: trong Xcode bật capability **Push Notifications**. Tạo APNs Auth Key (.p8) ở Apple Developer, rồi trên server đặt `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` (nội dung file .p8, xuống dòng viết `
`), `APNS_BUNDLE_ID` (= app id), `APNS_PRODUCTION=true` cho TestFlight / App Store (`false` khi chạy từ Xcode).
- Server chưa cấu hình thì không gửi gì (khi dev, server ghi ra log thông báo nào lẽ ra đã được gửi).
