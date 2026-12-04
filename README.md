# Office Playground

Không gian 3D low-poly trên trình duyệt (và app mobile) cho đồng nghiệp làm việc remote: tạo nhân vật, đi dạo trong khu vườn, ngồi uống trà, câu cá, trò chuyện.

Hiện có: **đăng nhập / đăng ký bằng mã gửi qua email**, đặt tên hiển thị, **tạo nhân vật 3D** (da, mắt, lông mày, miệng, râu, tóc, trang phục, phụ kiện), **đi dạo trong sân chính** (click chuột trái để đi tới, tự tìm đường; giữ chuột phải để xoay/ngẩng camera; WASD / phím mũi tên, Shift chạy; chạm hoặc joystick trên điện thoại), **ngày/đêm theo giờ thật**, **nhiều người cùng lúc** (thấy nhau đi lại, chat và bong bóng lời nói, danh sách People), **tương tác với đồ vật** (ngồi ghế đá, bật/tắt đèn, ôm cây, nhặt lá, đá cây rơi táo), **phòng riêng** có mật khẩu và link mời, **động vật** (chó nhặt cành cây, mèo nằm ghế, chim bay đậu), **trạng thái làm việc** (tập trung, họp, nghỉ, tự vắng mặt), song ngữ VI/EN. Lộ trình các phần tiếp theo ở [docs/roadmap.md](docs/roadmap.md).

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
8. Realtime: mở WebSocket tới `/ws` rồi gửi `{ t: 'hello', token, room? }` trong 5 giây (phòng khác sân chính phải là thành viên). Giao thức nằm ở `packages/shared/src/realtime.ts`.

Mã đăng nhập được lưu dạng HMAC, refresh token dạng SHA-256. Web giữ access token trong bộ nhớ và refresh token trong localStorage; app mobile sẽ dùng Keychain/Keystore qua interface `TokenStorage`.

## Cấu hình server

Xem [apps/server/.env.example](apps/server/.env.example). Khi `NODE_ENV=production` bắt buộc phải có `JWT_SECRET` (≥ 32 ký tự), `DATABASE_URL` và `SMTP_URL`.

- `ALLOWED_EMAIL_DOMAINS=congty.com`: chỉ cho email công ty đăng nhập.
- `SMTP_URL`: dùng được với mọi dịch vụ SMTP (Resend, SES, Google Workspace, Microsoft 365…).
