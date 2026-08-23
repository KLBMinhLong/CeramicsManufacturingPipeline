# 🏺 Ceramics Manufacturing Pipeline — Hệ Thống Điều Phối & Giám Sát Quy Trình Xưởng Gốm

Hệ thống số hóa toàn diện quy trình tiếp nhận đơn hàng, giám sát điều phối sản xuất qua **6 công đoạn gốm thủ công**, bóc tách yêu cầu tự nhiên bằng **Google Gemini AI**, phân tích tải công suất xưởng (**Feasibility Planning**), và điều khiển hai chiều thời gian thực với phân quyền qua **Telegram Bot**.

---

## 📌 Mục Lục

- [1. Giới Thiệu & Bài Toán Nghiệp Vụ](#1-giới-thiệu--bài-toán-nghiệp-vụ)
- [2. Các Tính Năng Nổi Bật](#2-các-tính-năng-nổi-bật)
- [3. Kiến Trúc Hệ Thống & Công Nghệ](#3-kiến-trúc-hệ-thống--công-nghệ)
- [4. Hướng Dẫn Cài Đặt & Khởi Chạy Nhanh](#4-hướng-dẫn-cài-đặt--khởi-chạy-nhanh)
- [5. Hướng Dẫn Cấu Hình Biến Môi Trường (.env)](#5-hướng-dẫn-cấu-hình-biến-môi-trường-env)
- [6. Điều Phối 2 Chiều Qua Telegram Bot](#6-điều-phối-2-chiều-qua-telegram-bot)
- [7. Bộ Kiểm Thử Hồi Quy AI (8/8 Cases Pass)](#7-bộ-kiểm-thử-hồi-quy-ai-88-cases-pass)
- [8. Sơ Đồ Cấu Trúc Thư Mục](#8-sơ-đồ-cấu-trúc-thư-mục)
- [9. Kịch Bản Gợi Ý Video Demo (2–3 phút)](#9-kịch-bản-gợi-ý-video-demo-23-phút)
- [10. Danh Mục Tài Liệu Kèm Theo](#10-danh-mục-tài-liệu-kèm-theo)

---

## 1. Giới Thiệu & Bài Toán Nghiệp Vụ

Trong xưởng sản xuất gốm thủ công, mỗi mẻ gốm phải trải qua đúng **6 công đoạn vật lý tuần tự**. Việc quản lý thủ công truyền thống thường dẫn đến các vấn đề:
- Mất nhiều thời gian đọc hiểu và ghi chép yêu cầu của khách hàng.
- Thiếu công cụ đánh giá năng lực xưởng có đáp ứng kịp tiến độ đơn hàng hay không.
- Khó kiểm soát lỗi phát sinh sau nung và xử lý chậm trễ khi tỷ lệ phế phẩm cao.
- Quản lý không thể điều phối nhanh khi đang ở ngoài xưởng.

**Hệ thống giải quyết triệt để các bài toán trên thông qua:**
1. **Tiếp nhận yêu cầu tự nhiên (Natural Language Intake)**: Nhân viên/khách hàng chỉ cần nhập văn bản tiếng Việt tự do $\rightarrow$ AI Gemini tự động bóc tách chuẩn xác các trường thông số kỹ thuật.
2. **Thẩm định năng lực xưởng (Feasibility & Human-in-the-loop)**: Tự động phát hiện thiếu thông số, tính toán lượng đất sét, nhiệt độ nung, và cảnh báo điểm nghẽn công suất trước khi duyệt vào sản xuất.
3. **Giám sát chuyền Kanban 6 bước**: Ràng buộc chuyển bước tuần tự nghiêm ngặt ở cả Client và Server.
4. **Kiểm định chất lượng QC thông minh**: Phân nhánh xử lý tự động: đạt chuẩn ($\le 10\%$) hoàn tất xuất xưởng; vượt ngưỡng ($> 10\%$) kích hoạt cảnh báo đỏ và cho phép Quản lý chọn *Làm lại (Rework)* hoặc *Hủy phế phẩm (Scrap)*.
5. **Điều khiển hai chiều qua Telegram Bot**: Tương tác 1 chạm qua nút bấm Inline, phân quyền Admin vs Nhân viên, tra cứu tiến độ và tạo đơn ngay trên điện thoại.

---

## 2. Các Tính Năng Nổi Bật

| Phân hệ | Tính năng chi tiết | Giá trị thực tế mang lại |
| :--- | :--- | :--- |
| 🤖 **AI Intake** | Bóc tách JSON có cấu trúc bằng Gemini Flash, Zod validation, deterministic rules (đất sét, nhiệt độ men, độ gấp). | Không cần nhập form phức tạp; tự động tính toán thông số kỹ thuật chính xác. |
| 🔍 **Review Portal** | Cổng thẩm định đơn chờ duyệt riêng biệt (`/review`), phát hiện Missing Fields, phân tích điểm nghẽn công suất xưởng. | Quản lý kiểm soát chặt chẽ đầu vào, bổ sung thông số thiếu hoặc duyệt vượt hạn mức an toàn. |
| 🏭 **Kanban 6 Bước** | Bảng điều phối 6 công đoạn vật lý (`/`), bộ lọc trạm sản xuất, chỉ số mẻ gấp thời gian thực. | Tránh nhảy cóc công đoạn, trực quan hóa toàn bộ chuyền xưởng theo thời gian thực. |
| 🛡️ **QC & Rework/Scrap** | Module kiểm định chất lượng phân nhánh: Hoàn tất xuất xưởng hoặc điều phối Rework lùi công đoạn / Scrap phế phẩm. | Giảm thiểu hao phí nguyên vật liệu, xử lý sự cố lỗi nung/men tức thời. |
| 📱 **Telegram 2 Chiều** | Nút bấm Inline (Duyệt đơn, Chuyển bước, Nhập QC), phân quyền vai trò (Admin vs Staff), tạo đơn bằng lệnh `/create`. | Quản lý và thợ xưởng điều hành mọi lúc mọi nơi ngay trên ứng dụng chat Telegram. |
| 📊 **Archive & Audit** | Kho lưu trữ mẻ hoàn thành (`/archive`), bộ lọc ngày tháng, 4 chỉ số KPI và Nhật ký kiểm toán (`ProductionLog`) chi tiết. | Tra cứu dữ liệu lịch sử minh bạch, thống kê sản lượng và tỷ lệ đạt chuẩn. |

---

## 3. Kiến Trúc Hệ Thống & Công Nghệ

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             GIAO DIỆN NGƯỜI DÙNG                            │
│  • Bảng Chuyền Kanban (/)     • Cổng Kiểm Duyệt (/review)                   │
│  • Kho Lưu Trữ & KPI (/archive)  • Chi Tiết Đơn Hàng (/orders/:id)          │
│    (Astro Island Architecture + React 19 + TailwindCSS + Google Font Inter) │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP REST API (Fetch)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            BACKEND DỊCH VỤ (API)                            │
│                  Node.js (TypeScript) + Express Server                      │
│  ├─ Finite State Machine (Khóa cứng chuyển bước 6 công đoạn)                │
│  ├─ Feasibility Calculation (Tính tải công suất xưởng & điểm nghẽn)         │
│  ├─ Telegram Bot Engine & RBAC Service (Admin / Staff Authorization)        │
│  └─ Long-Polling Engine (Local Dev) & Webhook Handler (Production)          │
└──────────────────┬───────────────────┬───────────────────┬──────────────────┘
                   │                   │                   │
                   ▼                   ▼                   ▼
      ┌──────────────────────┐┌──────────────────┐┌──────────────────┐
      │ PostgreSQL 16 (DB)   ││ Google Gemini AI ││ Nhóm Chat Telegram│
      │ Prisma ORM           ││ Model 3.6/3.7    ││ Bot Điều Phối     │
      │ (Orders, Logs, Users)││ Structured Output││ Inline Buttons    │
      └──────────────────────┘└──────────────────┘└──────────────────┘
```

### Bảng Công Nghệ Sử Dụng

- **Frontend**: Astro 5.x, React 19, TailwindCSS, Lucide Icons, Google Font Inter.
- **Backend**: Node.js, Express, TypeScript, Zod Schema Validation.
- **Cơ sở dữ liệu**: PostgreSQL 16, Prisma ORM (với migration và quan hệ chặt chẽ).
- **Trí tuệ nhân tạo (AI)**: `@google/genai` (Google Gemini Flash) với cơ chế fallback và retry tự động.
- **Tích hợp Chat**: Telegram Bot API với Hybrid Engine (Long Polling cho Dev và Webhook cho Production).

---

## 4. Hướng Dẫn Cài Đặt & Khởi Chạy Nhanh

### Yêu Cầu Môi Trường
- **Node.js**: Phiên bản 20 trở lên (`node -v`)
- **Docker & Docker Compose** (để chạy PostgreSQL nhanh) hoặc PostgreSQL cài trực tiếp.

---

### Bước 1: Khởi động Cơ sở dữ liệu PostgreSQL

Đứng tại thư mục gốc của dự án, chạy lệnh:
```bash
docker compose up -d
```
*(Container PostgreSQL sẽ khởi động tại cổng `localhost:5432` với database `gom_thu_duc`)*.

---

### Bước 2: Cài đặt và Chạy Backend

1. Mở terminal, di chuyển vào thư mục backend:
   ```bash
   cd backend
   ```
2. Tạo file cấu hình môi trường `.env` từ file mẫu:
   ```bash
   cp .env.example .env
   ```
   *(Điền `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` theo hướng dẫn tại [Mục 5](#5-hướng-dẫn-cấu-hình-biến-môi-trường-env))*.
3. Cài đặt thư viện, đồng bộ database và khởi chạy backend:
   ```bash
   npm install
   npx prisma db push
   npm run dev
   ```
   > 🚀 Backend sẽ khởi chạy tại: **`http://localhost:4000`**  
   > 🤖 Long-Polling Telegram Bot sẽ tự động kết nối và in log: `✅ [telegram-bot] Connected as @your_bot`.

---

### Bước 3: Cài đặt và Chạy Frontend

1. Mở một cửa sổ terminal mới, di chuyển vào thư mục frontend:
   ```bash
   cd frontend
   ```
2. Cài đặt thư viện và khởi chạy giao diện web:
   ```bash
   npm install
   npm run dev
   ```
   > 🌐 Giao diện web sẽ mở tại: **`http://localhost:4321`**

---

## 5. Hướng Dẫn Cấu Hình Biến Môi Trường (.env)

> 📖 **Xem hướng dẫn chi tiết từng bước có hình minh họa tại:**  
> 👉 **[docs/environment-setup-guide.md](./docs/environment-setup-guide.md)**

### Mẫu cấu hình `backend/.env`:
```env
# 1. Kết nối Cơ sở dữ liệu PostgreSQL
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gom_thu_duc

# 2. Google Gemini API Key (Lấy miễn phí tại https://aistudio.google.com/)
GEMINI_API_KEY=AIzaSyD_your_gemini_api_key_here

# 3. Telegram Bot Configuration (Lấy từ @BotFather trên Telegram)
TELEGRAM_BOT_TOKEN=8554311986:AAHI_jrfoPJ5pdu9eVf0mO0VkkhzSRab9Js
TELEGRAM_CHAT_ID=-1003900373052

# 4. (Tùy chọn) Danh sách Telegram ID của Admin
TELEGRAM_ADMIN_IDS=123456789

# 5. Cổng máy chủ Backend
PORT=4000
```

---

## 6. Điều Phối 2 Chiều Qua Telegram Bot

Hệ thống cho phép Quản lý và Thợ xưởng thao tác trực tiếp ngay trong nhóm chat Telegram mà không cần mở máy tính:

```
[Thông báo Telegram]
📋 TIẾP NHẬN ĐƠN MỚI #GOM-15
• Sản phẩm: 200 Bình hoa men lam cao 35cm (Nung 1250°C)
• Năng lực xưởng: 🟢 Khả thi cao (Cần ~4.5 ngày)

[ ✅ Duyệt vào sản xuất (Admin) ]   [ ❌ Từ chối ]
```

### A. Phân Quyền Vai Trò (RBAC)
- **👑 ADMIN (Admin / Quản lý xưởng)**: Toàn quyền bấm nút `[✅ Duyệt đơn]`, `[❌ Từ chối]`, `[➡️ Chuyển công đoạn]`, Nhập kết quả QC `[✅ QC Đạt Chuẩn]` hoặc `[⚠️ QC Báo Lỗi]`, `[🔄 Rework / 🗑️ Scrap]`, Gán quyền nhân viên (`/setrole`).
- **👷 STAFF (Nhân viên / Thợ xưởng)**: Bấm nút `[➡️ Chuyển sang: {Tên bước kế tiếp}]` khi làm xong công đoạn, tra cứu tiến độ chuyền xưởng (`/status`, `/order`). *(Bị chặn cảnh báo nếu cố tình bấm nút Duyệt của Admin)*.

### B. Danh Mục Lệnh Chat Chuẩn Quốc Tế

| Lệnh | Cú pháp | Quyền hạn | Chức năng |
| :--- | :--- | :--- | :--- |
| **Định danh** | `/myid` (hoặc `/start`) | Mọi người | Xem Telegram ID và vai trò hiện tại của mình |
| **Tiến độ chuyền** | `/status` | Mọi người | Xem danh sách các mẻ đang chạy trong 6 công đoạn |
| **Đơn chờ duyệt** | `/review` | Mọi người (Admin duyệt) | Xem và duyệt nhanh danh sách đơn mới |
| **Tra cứu mẻ** | `/order <mã_mẻ>` | Mọi người | Xem chi tiết thông số mẻ gốm (VD: `/order GOM-10`) |
| **Tạo đơn bằng AI** | `/create <mô tả>` | Mọi người | Nhập câu mô tả để AI tự bóc tách và tạo đơn |
| **Danh sách user** | `/users` | Mọi người | Xem danh sách thành viên và phân quyền trong xưởng |
| **Gán quyền** | `/setrole @user ADMIN\|STAFF` | **Chỉ Admin** | Gán vai trò cho thành viên khác |
| **Trợ giúp** | `/help` | Mọi người | Xem hướng dẫn sử dụng bot |

> 💡 **Lưu ý:** Các thành viên có thể nhắn tin, trao đổi thoải mái trong nhóm mà không lo Bot tự ý tạo đơn. Bot chỉ kích hoạt AI khi có lệnh `/create`!

---

## 7. Bộ Kiểm Thử Hồi Quy AI (8/8 Cases Pass)

Hệ thống đi kèm bộ kiểm thử tự động kiểm chứng 8 trường hợp biên và kịch bản trích xuất AI:

```bash
cd backend
npm run test:ai
```

### Kết quả kiểm thử:
```text
═══════════════════════════════════════════════════════════════
  AI Extraction Regression Tests — 8 cases (ai-prompts.md §8)
═══════════════════════════════════════════════════════════════
── Case #1: Fully-specified order ───────────────────── ✓ PASS
── Case #2: Missing optional fields → nulls ─────────── ✓ PASS
── Case #3: explicitly_urgent + unspecified glaze ───── ✓ PASS
── Case #4: Default temp 1200 via da lươn ───────────── ✓ PASS
── Case #5: Figurine + urgent phrase ────────────────── ✓ PASS
── Case #6: Explicit temp wins ──────────────────────── ✓ PASS
── Case #7: Word quantity — adversarial ("hai trăm") ── ✓ PASS
── Case #8: Missing quantity → needs_review fallback ── ✓ PASS
═══════════════════════════════════════════════════════════════
  Results: 8 passed, 0 failed, 8 total (100%)
═══════════════════════════════════════════════════════════════
```

---

## 8. Sơ Đồ Cấu Trúc Thư Mục

```
CeramicsManufacturingPipeline/
├── docs/                               # Toàn bộ tài liệu nghiệp vụ và kỹ thuật
│   ├── business-spec.md                # Nghiệp vụ 6 công đoạn & ngưỡng QC
│   ├── architecture.md                 # Thiết kế kiến trúc & DB schema
│   ├── ai-prompts.md                   # Thiết kế prompt Gemini & 8 test case
│   ├── ui-guidelines.md                # Quy chuẩn thiết kế giao diện
│   ├── environment-setup-guide.md      # Hướng dẫn lấy API Key & cài đặt .env
│   ├── telegram-bot-setup.md           # Hướng dẫn tạo & cấu hình Bot Telegram
│   └── telegram-bot-user-guide.md      # Sổ tay hướng dẫn sử dụng Telegram Bot
├── backend/                            # Máy chủ REST API Express + TypeScript
│   ├── prisma/                         # Schema Prisma & migrations PostgreSQL
│   ├── src/
│   │   ├── controllers/                # Request handlers (Orders, Capacity)
│   │   ├── services/                   # Business logic (AI, FSM, Telegram, RBAC)
│   │   ├── routes/                     # Định tuyến API endpoints
│   │   └── schemas/                    # Zod validation schemas
│   └── scripts/                        # Scripts kiểm thử AI & API verification
├── frontend/                           # Giao diện người dùng Astro + React 19
│   ├── src/
│   │   ├── components/                 # Các component React UI & Modals
│   │   ├── layouts/                    # Layout dùng chung & Navigation bar
│   │   ├── pages/                      # 3 trang độc lập: /, /review, /archive
│   │   └── lib/                        # API client & Constants tiếng Việt
└── docker-compose.yml                  # Khởi chạy PostgreSQL 16
```

---

## 9. Kịch Bản Gợi Ý Video Demo (2–3 phút)

1. **Phút 0:00 - 0:45 | Tiếp nhận & Bóc tách AI**:
   - Nhập một câu mô tả tự do trên Web hoặc gõ `/create 150 lọ hoa men lam cao 35cm nung 1250 độ giao trong 10 ngày`.
   - Xem AI bóc tách thông số và phân tích khả năng đáp ứng công suất (Feasibility Check).
2. **Phút 0:45 - 1:30 | Duyệt đơn & Vận hành Chuyền 6 Bước**:
   - Nhấn "Duyệt vào sản xuất" $\rightarrow$ Đơn vào Bước 1 (Tạo hình mộc).
   - Di chuyển mẻ gốm qua từng công đoạn: *Tạo hình $\rightarrow$ Phơi sấy $\rightarrow$ Vẽ $\rightarrow$ Tráng men $\rightarrow$ Nung lò*.
   - Mở xem Nhật ký kiểm toán (`ProductionLog`) ghi nhận chi tiết danh tính người thao tác.
3. **Phút 1:30 - 2:15 | Kiểm định QC & Phân nhánh Rework/Scrap**:
   - Tại công đoạn QC, thử nhập lỗi $>10\%$ $\rightarrow$ Bật cảnh báo đỏ nguy cấp.
   - Thử nghiệm điều phối *Làm lại (Rework)* về trạm Tráng men, hoặc *Hủy phế phẩm (Scrap)*.
   - Khi QC đạt chuẩn $\rightarrow$ Mẻ gốm hoàn tất xuất xưởng và tự động chuyển vào Kho Lưu Trữ (`/archive`).
4. **Phút 2:15 - 3:00 | Điều khiển 2 chiều qua Telegram Bot**:
   - Mở nhóm Telegram, gõ `/status` để xem toàn cảnh chuyền xưởng.
   - Bấm các nút tương tác `[✅ Duyệt]`, `[➡️ Chuyển bước]`, `[✅ QC Đạt Chuẩn]` ngay trong chat Telegram $\rightarrow$ Bảng Kanban trên Web cập nhật song song theo thời gian thực.

---

## 10. Danh Mục Tài Liệu Kèm Theo

- 📘 **[Cấu Hình Biến Môi Trường & Lấy API Keys](./docs/environment-setup-guide.md)**
- 🤖 **[Hướng Dẫn Cấu Hình Telegram Bot (@BotFather)](./docs/telegram-bot-setup.md)**
- 📱 **[Sổ Tay Vận Hành Điều Phối Telegram Bot](./docs/telegram-bot-user-guide.md)**
- 📐 **[Đặc Tả Nghiệp Vụ Xưởng Gốm](./docs/business-spec.md)**
- 🏗️ **[Tài Liệu Thiết Kế Kiến Trúc & API](./docs/architecture.md)**
