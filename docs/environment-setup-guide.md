# Hướng Dẫn Cấu Hình Biến Môi Trường & Lấy API Keys (Environment Setup Guide)

Tài liệu này hướng dẫn chi tiết từng bước cách lấy các API Key cần thiết (**Google Gemini AI**, **Telegram Bot Token & Chat ID**), cấu hình Cơ sở dữ liệu PostgreSQL và thiết lập file `.env` hoàn chỉnh để vận hành hệ thống.

---

## 1. Danh Sách Biến Môi Trường Cần Thiết

### File `backend/.env`

| Biến môi trường | Bắt buộc | Ví dụ mẫu | Mô tả ý nghĩa |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | **Có** | `postgresql://postgres:postgres@localhost:5432/gom_thu_duc` | Chuỗi kết nối đến cơ sở dữ liệu PostgreSQL |
| `GEMINI_API_KEY` | **Có** | `AIzaSyD...` | API Key của Google Gemini dùng để bóc tách đơn hàng tiếng Việt |
| `TELEGRAM_BOT_TOKEN` | **Có** | `123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ_example` | Token điều khiển Telegram Bot lấy từ `@BotFather` |
| `TELEGRAM_CHAT_ID` | **Có** | `-1001234567890` | ID của Nhóm Chat Telegram nhận thông báo & điều phối |
| `TELEGRAM_ADMIN_IDS` | *Tùy chọn* | `123456789,987654321` | Danh sách Telegram User ID mặc định có quyền `ADMIN` |
| `PORT` | *Tùy chọn* | `4000` | Cổng khởi chạy máy chủ Backend (Mặc định: 4000) |
| `TELEGRAM_WEBHOOK_URL` | *Tùy chọn* | `https://api.xuonggom.vn/api/telegram/webhook` | Webhook URL khi deploy Production (Ở Dev dùng Polling tự động) |
| `TELEGRAM_WEBHOOK_SECRET` | *Tùy chọn* | `secret_token_123` | Mã bí mật bảo vệ Webhook |

### File `frontend/.env`

| Biến môi trường | Bắt buộc | Ví dụ mẫu | Mô tả ý nghĩa |
| :--- | :---: | :--- | :--- |
| `PUBLIC_API_URL` | **Có** | `http://localhost:4000` | Địa chỉ Backend API để Frontend Astro kết nối |

---

## 2. Hướng Dẫn Lấy Google Gemini API Key (Miễn phí)

Hệ thống sử dụng **Google Gemini Flash** để bóc tách thông số đơn hàng tiếng Việt với tốc độ cực nhanh và độ chính xác cao:

1. Truy cập vào trang quản trị API chính thức của Google:  
   👉 **[Google AI Studio](https://aistudio.google.com/)**
2. Đăng nhập bằng tài khoản Google của bạn.
3. Bấm vào nút **"Get API key"** (ở menu bên trái).
4. Bấm **"Create API key"** $\rightarrow$ Chọn một project Google Cloud có sẵn hoặc bấm *"Create key in new project"*.
5. Sao chép chuỗi khóa API (bắt đầu bằng chữ `AIzaSy...`).
6. Dán vào biến `GEMINI_API_KEY` trong file `backend/.env`.

---

## 3. Hướng Dẫn Lấy Telegram Bot Token & Nhóm Chat ID

### A. Lấy `TELEGRAM_BOT_TOKEN`
1. Mở ứng dụng Telegram, tìm kiếm **`@BotFather`** (tài khoản chính chủ có dấu tích xanh).
2. Gửi lệnh `/newbot` $\rightarrow$ Nhập tên bot (Name) $\rightarrow$ Nhập username bot kết thúc bằng `bot` (VD: `xuong_gom_bot`).
3. `@BotFather` sẽ trả về token có dạng: `123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ_example`.
4. Dán token này vào biến `TELEGRAM_BOT_TOKEN` trong `backend/.env`.
5. **Cực kỳ quan trọng**: Trong chat với `@BotFather`, gửi lệnh `/setprivacy` $\rightarrow$ Chọn Bot vừa tạo $\rightarrow$ Chọn **`Disable`** để Bot có thể nhận lệnh trong nhóm chat!

### B. Lấy `TELEGRAM_CHAT_ID` của Nhóm Chat
1. Tạo một nhóm chat mới trên Telegram (VD: *Xưởng Gốm - Điều Hành Sản Xuất*).
2. Thêm tài khoản Bot vừa tạo vào nhóm chat và cấp quyền **Quản trị viên (Admin)**.
3. Lấy Chat ID của nhóm bằng một trong hai cách:
   - **Cách 1 (Nhanh nhất)**: Mời bot `@RawDataBot` hoặc `@getidsbot` vào nhóm $\rightarrow$ Bot sẽ gửi thông tin JSON có chứa `"chat": { "id": -100xxxxxxxxxx }`. Sao chép ID này rồi xóa bot lấy ID ra.
   - **Cách 2**: Gửi 1 tin nhắn bất kỳ vào nhóm $\rightarrow$ Mở trình duyệt truy cập:
     ```text
     https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates
     ```
     Tìm đoạn `"chat":{"id": -100xxxxxxxxxx}`.
4. Dán ID này (bao gồm cả dấu `-`) vào biến `TELEGRAM_CHAT_ID` trong `backend/.env`.

---

## 4. Hướng Dẫn Cài Đặt Cơ Sở Dữ Liệu PostgreSQL

### Cách 1: Sử dụng Docker Compose (Khuyên dùng - Nhanh nhất)
Nếu máy bạn đã cài Docker Desktop, chỉ cần đứng tại thư mục gốc của dự án và chạy:
```bash
docker compose up -d
```
Hệ thống sẽ tự động khởi tạo container PostgreSQL 16 tại cổng `5432` với user/password là `postgres:postgres` và database `gom_thu_duc`.

### Cách 2: Sử dụng PostgreSQL cài trực tiếp trên máy
Nếu dùng PostgreSQL cài sẵn trên máy (Windows/Linux/macOS), mở pgAdmin hoặc terminal chạy:
```sql
CREATE DATABASE gom_thu_duc;
```
Cập nhật chuỗi kết nối tương ứng trong `backend/.env`:
```env
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/gom_thu_duc"
```

---

## 5. Mẫu File `.env` Hoàn Chỉnh

### 📄 `backend/.env`
```env
# 1. Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gom_thu_duc

# 2. Google Gemini AI API Key
GEMINI_API_KEY=AIzaSyD_your_gemini_api_key_here

# 3. Telegram Bot Configuration
TELEGRAM_BOT_TOKEN=123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ_example
TELEGRAM_CHAT_ID=-1001234567890
TELEGRAM_ADMIN_IDS=123456789

# 4. Server Port
PORT=4000
```

### 📄 `frontend/.env`
```env
PUBLIC_API_URL=http://localhost:4000
```

---

## 6. Tài Liệu Hướng Dẫn Chi Tiết Khác

- 📖 **[Sổ tay thiết lập Telegram Bot từ A–Z](./telegram-bot-setup.md)**: Hướng dẫn chi tiết cách cấu hình @BotFather, lệnh menu và kiểm tra kết nối.
- 📱 **[Sổ tay vận hành điều phối qua Telegram Bot](./telegram-bot-user-guide.md)**: Hướng dẫn thao tác nút bấm duyệt đơn, chuyển bước, QC và lệnh chat.
