# Hướng Dẫn Thiết Lập & Cấu Hình Telegram Bot (Setup Guide)

Tài liệu này hướng dẫn chi tiết từng bước từ A–Z cách tạo, cấu hình quyền và kết nối Telegram Bot với Hệ Thống Điều Phối & Giám Sát Quy Trình Xưởng Gốm.

---

## 1. Tổng Quan Kiến Trúc Kết Nối

```
┌────────────────────────────────────────────────────────┐
│               Nhóm Chat Telegram Xưởng                 │
│      [Admin / Quản lý]       [Nhân viên / Thợ xưởng]   │
│             │                           │              │
│             └─────────────┬─────────────┘              │
│                           ▼                            │
│                  [@Bot Điều Phối]                      │
└───────────────────────────┬────────────────────────────┘
                            │ (Bi-directional: Polling / Webhook)
                            ▼
┌────────────────────────────────────────────────────────┐
│                   Backend NodeJS/Express               │
│  ├─ Telegram Bot Engine & RBAC Service                 │
│  ├─ Gemini AI Order Extraction                         │
│  ├─ Production State Machine (6 Công đoạn)             │
│  └─ PostgreSQL (Audit Log & TelegramUser DB)           │
└───────────────────────────┬────────────────────────────┘
                            │ (Real-time sync)
                            ▼
┌────────────────────────────────────────────────────────┐
│            Giao Diện Web Quản Trị & Kanban             │
│   http://localhost:4321  (Kanban / Review / Archive)   │
└────────────────────────────────────────────────────────┘
```

---

## 2. Bước 1: Tạo Bot Mới Trên Telegram (@BotFather)

1. Mở ứng dụng Telegram và tìm kiếm tài khoản chính thức: **`@BotFather`** (có tích xanh).
2. Gửi lệnh:
   ```text
   /newbot
   ```
3. Nhập **Tên hiển thị của Bot** (Name), ví dụ:
   ```text
   Xưởng Gốm Điều Phối Bot
   ```
4. Nhập **Username của Bot** (bắt buộc phải kết thúc bằng chữ `bot`), ví dụ:
   ```text
   gom_dieu_phoi_bot
   ```
5. `@BotFather` sẽ trả về **HTTP API Token** có dạng:
   ```text
   123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ
   ```

   > ⚠️ **LƯU Ý QUAN TRỌNG:** Lưu lại token này. Đây chính là giá trị của biến `TELEGRAM_BOT_TOKEN`.
   >

---

## 3. Bước 2: Cấu Hình Quyền & Menu Lệnh Trên @BotFather

Để Bot có thể hoạt động trơn tru trong Group Chat và hiển thị gợi ý lệnh khi người dùng gõ `/`:

### A. Tắt Chế Độ Group Privacy (Bắt Buộc để đọc tin nhắn tạo đơn trong group)

1. Trong đoạn chat với **`@BotFather`**, gửi lệnh:
   ```text
   /setprivacy
   ```
2. Chọn Bot bạn vừa tạo (ví dụ: `@gom_dieu_phoi_bot`).
3. Chọn **`Disable`**.
4. Khi nhận được thông báo *"Success! The new value is: DISABLED"*, Bot đã có quyền đọc tin nhắn văn bản và các lệnh trong nhóm.

### B. Cấu Hình Menu Lệnh Gợi Ý (Bot Commands)

1. Gửi lệnh:
   ```text
   /setcommands
   ```
2. Chọn Bot của bạn.
3. Dán toàn bộ danh sách lệnh sau và gửi cho `@BotFather`:
   ```text
   myid - Xem Telegram ID và vai trò của bạn
   status - Xem tiến độ chuyền sản xuất 6 công đoạn
   review - Xem danh sách đơn hàng chờ duyệt
   order - Tra cứu chi tiết mẻ gốm (VD: /order GOM-10)
   create - Tạo đơn hàng bằng AI (VD: /create 200 lọ hoa men lam 10 ngày)
   users - Xem danh sách thành viên xưởng
   setrole - Gán quyền thành viên (Chỉ Admin: /setrole @user ADMIN|STAFF)
   help - Hướng dẫn điều phối qua Telegram
   ```

### C. (Tùy chọn) Đặt Ảnh Đại Diện & Mô Tả Cho Bot

- `/setuserpic` $\rightarrow$ Tải ảnh logo xưởng gốm làm avatar cho Bot.
- `/setdescription` $\rightarrow$ Nhập mô tả: *"Hệ Thống Điều Phối & Giám Sát Quy Trình Xưởng Gốm 2 Chiều"*.

---

## 4. Bước 3: Tạo Group Chat Xưởng & Lấy `TELEGRAM_CHAT_ID`

1. Tạo một **Nhóm Telegram mới** (New Group), đặt tên ví dụ: **`Xưởng Gốm - Điều Hành Sản Xuất`**.
2. Thêm các thành viên vào nhóm:
   - Tài khoản **Admin / Quản lý**.
   - Tài khoản **Nhân viên / Thợ xưởng**.
   - **Tài khoản Bot** vừa tạo ở Bước 1.
3. Thăng cấp Bot thành **Quản trị viên (Administrator)** của nhóm (Cấp đủ quyền: *Send Messages, Post Messages, Pin Messages*).
4. **Lấy Chat ID của nhóm**:
   - Cách 1: Thêm bot `@RawDataBot` hoặc `@getidsbot` vào group $\rightarrow$ Bot sẽ in ra JSON có chứa trường `chat.id` (thường bắt đầu bằng dấu âm `-100...`, ví dụ: `-1003900373052`). Sau đó xóa bot lấy ID ra khỏi group.
   - Cách 2: Gửi 1 tin nhắn bất kỳ vào group $\rightarrow$ Mở trình duyệt truy cập:
     ```text
     https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates
     ```

     Tìm trường `"chat":{"id": -100xxxxxxxxxx}`.

---

## 5. Bước 4: Cấu Hình File Môi Trường `.env` Backend

Mở file `backend/.env` trên máy chủ hoặc thư mục dự án và điền các thông số:

```env
# Kết nối Cơ sở dữ liệu PostgreSQL
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gom_thu_duc

# Google Gemini API Key (Bóc tách đơn hàng AI)
GEMINI_API_KEY=your_gemini_api_key

# Telegram Bot Token (Lấy từ @BotFather)
TELEGRAM_BOT_TOKEN=8554311986:AAHI_jrfoPJ5pdu9eVf0mO0VkkhzSRab9Js

# ID Nhóm Chat Telegram nhận thông báo và điều phối
TELEGRAM_CHAT_ID=-1003900373052

# (Tùy chọn) Danh sách Telegram User ID của Admin (cách nhau bởi dấu phẩy)
# Người có ID trong danh sách này sẽ luôn tự động có quyền ADMIN
TELEGRAM_ADMIN_IDS=123456789,987654321

# Cổng khởi chạy Backend API
PORT=4000
```

---

## 6. Bước 5: Khởi Chạy & Cơ Chế Hoạt Động (Dev vs Production)

Hệ thống hỗ trợ cơ chế **Hybrid** thông minh:

### A. Môi trường Phát triển (Local Dev) — Dùng Long Polling (Mặc Định)

- **Không cần cài đặt Ngrok hay mở port mạng.**
- Khi bạn chạy `npm run dev` trong thư mục `backend`, hệ thống sẽ tự động khởi động **Long-Polling Engine** kết nối trực tiếp đến Telegram API.
- Console backend sẽ in:
  ```text
  🤖 [telegram-polling] Starting Telegram Long-Polling engine...
  ✅ [telegram-bot] Connected as @gom_dieu_phoi_bot (Xưởng Gốm Điều Phối Bot)
  Backend listening on http://localhost:4000
  ```
- Mọi nút bấm và lệnh chat từ Telegram sẽ phản hồi tức thì về máy tính của bạn.

### B. Môi trường Triển khai Thực tế (Production Webhook)

Khi deploy Backend lên máy chủ có tên miền HTTPS công khai (VPS, Render, Railway, AWS):

1. Thêm biến môi trường vào `.env`:
   ```env
   TELEGRAM_WEBHOOK_URL=https://api.xuonggom.vn/api/telegram/webhook
   TELEGRAM_WEBHOOK_SECRET=my_super_secret_token_123
   ```
2. Đăng ký Webhook với Telegram bằng 1 lệnh curl:
   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{"url": "https://api.xuonggom.vn/api/telegram/webhook", "secret_token": "my_super_secret_token_123"}'
   ```
3. Endpoint `POST /api/telegram/webhook` trong hệ thống sẽ tự động tiếp nhận toàn bộ tương tác từ Telegram.

---

## 7. Xử Lý Sự Cố Thường Gặp (Troubleshooting)

| Hiện tượng                                                         | Nguyên nhân                                                   | Cách khắc phục                                                                                                                                                           |
| :-------------------------------------------------------------------- | :-------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bot không phản hồi lệnh `/myid` trong Group**           | Chưa tắt Privacy Mode trên BotFather.                        | Mở chat`@BotFather` $\rightarrow$ `/setprivacy` $\rightarrow$ Chọn Bot $\rightarrow$ Chọn **`Disable`**. Sau đó xóa Bot khỏi group và thêm lại. |
| **Báo lỗi `403 Forbidden` khi gửi tin**                    | Bot chưa được thêm vào Group hoặc bị kick.              | Thêm lại Bot vào Group và cấp quyền Quản trị viên (Admin).                                                                                                         |
| **Nhân viên bấm nút bị báo "Chỉ dành cho Admin"**       | Người bấm đang có vai trò`STAFF`.                       | Đây là tính năng bảo vệ RBAC. Nếu muốn nâng quyền người này lên Admin, Admin chỉ cần gõ`/setrole @username ADMIN`.                                      |
| **Xung đột `409 Conflict: terminated by other getUpdates`** | Đang có 2 tiến trình backend cùng chạy polling một lúc. | Tắt các terminal cũ đang chạy backend và chạy lại duy nhất 1 tiến trình`npm run dev`.                                                                          |
