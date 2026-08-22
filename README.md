# 🏺 Ceramics Manufacturing Pipeline — Gốm Thủ Đức

Hệ thống số hóa quy trình tiếp nhận đơn hàng, điều phối sản xuất qua 6 công đoạn gốm thủ công bằng Kanban board, bóc tách đơn hàng thông minh bằng **Google Gemini AI**, và cảnh báo tức thời qua **Telegram Bot**.

---

## 📌 Mục lục

- [1. Giới thiệu & Nghiệp vụ](#1-giới-thiệu--nghiệp-vụ)
- [2. Kiến trúc hệ thống & Công nghệ](#2-kiến-trúc-hệ-thống--công-nghệ)
- [3. Tích hợp AI (Gemini Flash)](#3-tích-hợp-ai-gemini-flash)
- [4. Quy trình 6 công đoạn & Cảnh báo Telegram](#4-quy-trình-6-công-đoạn--cảnh-báo-telegram)
- [5. Hướng dẫn cài đặt & Chạy ứng dụng](#5-hướng-dẫn-cài-đặt--chạy-ứng-dụng)
- [6. Bộ kiểm thử hồi quy AI (8/8 Cases)](#6-bộ-kiểm-thử-hồi-quy-ai-88-cases)
- [7. Kịch bản Video Demo (2–3 phút)](#7-kịch-bản-video-demo-23-phút)

---

## 1. Giới thiệu & Nghiệp vụ

Trong xưởng gốm thủ công **Gốm Thủ Đức**, các mẻ gốm được sản xuất theo quy trình tuần tự 6 bước vật lý. Hệ thống giải quyết bài toán thiếu khả năng theo dõi tiến độ và xử lý chậm trễ khi phát sinh lỗi nung/lỗi tráng men:

1. **Tiếp nhận đơn tự do (Free-text)**: Nhân viên chỉ cần nhập mô tả yêu cầu bằng tiếng Việt (ví dụ: *"Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, nung 1280°C, xong trong 10 ngày"*).
2. **Bóc tách & Tính toán**: Gemini AI bóc tách các sự kiện có trong câu; backend tính toán lượng đất sét ước tính (`clayEstimateKg`), nhiệt độ nung mặc định theo men, và xác định độ ưu tiên (`urgent`/`normal`).
3. **Điều phối Kanban 6 công đoạn**: Quản lý xưởng theo dõi và chuyển mẻ gốm tiến tuần tự theo thời gian thực.
4. **Cảnh báo Telegram tự động**: Thông báo mỗi khi mẻ gốm hoàn thành công đoạn, và phát cảnh báo đỏ (🔴 Critical) tức thời khi tỷ lệ lỗi QC vượt ngưỡng **10%**.

---

## 2. Kiến trúc hệ thống & Công nghệ

Hệ thống được thiết kế phân tách rõ ràng giữa Frontend và Backend API:

```
                  ┌────────────────────────┐
                  │    Astro + React       │
                  │  (Kanban / UI Island)  │
                  └───────────┬────────────┘
                              │ HTTP REST
                              ▼
                  ┌────────────────────────┐
                  │   Node.js Express + TS │
                  │   (Controllers/Services│
                  └─────┬──────┬─────┬─────┘
                        │      │     │
         Prisma ORM     │      │     │  Telegram Bot API
     ┌──────────────────┘      │     └─────────────────┐
     ▼                         ▼                       ▼
┌──────────────┐      ┌─────────────────┐     ┌──────────────────┐
│  PostgreSQL  │      │  Google Gemini  │     │  Telegram Group  │
│   (Docker)   │      │ (Interactions)  │     │  (Xưởng sản xuất)│
└──────────────┘      └─────────────────┘     └──────────────────┘
```

| Tầng | Công nghệ sử dụng | Vai trò |
|---|---|---|
| **Frontend** | Astro + React 19 + TailwindCSS | Giao diện ấm cúng thương hiệu Gốm Thủ Đức, bảng Kanban kéo thả/chuyển tiếp mượt mà, polling tự động |
| **Backend** | Node.js (TypeScript) + Express | RESTful API, server-side stage transition validation, post-processing tính toán |
| **Database** | PostgreSQL 16 (Docker) + Prisma ORM | Lưu trữ quan hệ: Order (đơn hàng), StageLog (lịch sử công đoạn), Alert (cảnh báo) |
| **AI Layer** | `@google/genai` (Gemini 3.6/3.7 Flash) | Trích xuất JSON có cấu trúc với Zod schema & cơ chế retry |
| **Chat Bot** | Telegram Bot API (HTTP fetch) | Đẩy thông báo hoàn thành công đoạn & cảnh báo lỗi QC |

---

## 3. Tích hợp AI (Gemini Flash)

### Nguyên tắc thiết kế: Extraction vs. Computation
- **AI chỉ trích xuất sự thật có trong văn bản**: `product_type`, `quantity`, `glaze_type_raw`, `height_cm`, `firing_temp_celsius` (chỉ khi có nêu rõ), `deadline_days`, `explicitly_urgent`.
- **Backend tính toán tất định (Deterministic)**:
  - `clayEstimateKg`: Tính theo công thức chuẩn domain ceramics (Vase base 2.4kg, điều chỉnh theo chiều cao `height_cm / 35`).
  - `firingTempCelsius`: Nếu đơn không ghi rõ, tự động tra bảng men (Men lam: 1280°C, Men ngọc: 1250°C, Da lươn: 1200°C).
  - `priority`: Đặt `urgent` nếu `deadline_days <= 5` hoặc có từ ngữ khẩn cấp.
- **Độ tin cậy & Chống mất đơn**:
  - Structured output qua Zod schema (`AiOutputSchema`).
  - Tự động retry 1 lần nếu phản hồi không khớp schema.
  - Nếu vẫn thất bại → Lưu với `status: "needs_review"` và lưu toàn bộ `aiRawResponse` để nhân viên duyệt tay, **tuyệt đối không làm mất đơn**.

---

## 4. Quy trình 6 công đoạn & Cảnh báo Telegram

### 6 công đoạn vật lý tuần tự:
```
1. Tạo hình mộc (forming)
   └── 2. Phơi sấy & Sửa mộc (drying_trimming)
       └── 3. Vẽ họa tiết (decorating)
           └── 4. Tráng men (glazing)
               └── 5. Nung lò (firing)
                   └── 6. QC & Đóng gói (qc_packaging)
```
- **Quy tắc cứng**: Mẻ gốm chỉ được tiến đúng 1 bước kế tiếp. Backend từ chối mọi yêu cầu nhảy cóc hoặc quay lui với HTTP 400.
- **Xóa an toàn**: Đơn hàng luôn được **xóa mềm** (`deletedAt`), giữ nguyên lịch sử kiểm toán `stageLogs`.

### 2 mẫu tin nhắn Telegram:
1. **Thông báo công đoạn**:
   > `Mẻ gốm #GOM-88 đã vào lò nung — nhiệt độ 1280°C`
2. **Cảnh báo khẩn cấp khi kiểm định chất lượng (Tỷ lệ lỗi > 10%)**:
   > 🔴 `Công đoạn QC phát hiện 24/200 sản phẩm lỗi (12%) ở mẻ #GOM-88 → Cần quản lý xưởng xử lý`

---

## 5. Hướng dẫn cài đặt & Chạy ứng dụng

### Yêu cầu môi trường
- Node.js 20+
- Docker & Docker Compose
- API Keys: `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`

### Bước 1: Khởi động Database PostgreSQL
```bash
docker compose up -d
```

### Bước 2: Cài đặt và chạy Backend
```bash
cd backend

# Cấu hình biến môi trường
cp .env.example .env
# Điền GEMINI_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID vào .env

npm install
npx prisma migrate dev --name init
npm run dev
```
Backend sẽ lắng nghe tại: `http://localhost:4000`

### Bước 3: Cài đặt và chạy Frontend
Mở một terminal mới:
```bash
cd frontend

cp .env.example .env
npm install
npm run dev
```
Frontend sẽ chạy tại: `http://localhost:4321`

---

## 6. Bộ kiểm thử hồi quy AI (8/8 Cases)

Backend đi kèm script kiểm thử 8 kịch bản tự động theo spec:

```bash
cd backend
npm run test:ai
```

### Kết quả kiểm thử:
```
═══════════════════════════════════════════════════════════════
  AI Extraction Regression Tests — 8 cases (ai-prompts.md §8)
═══════════════════════════════════════════════════════════════
── Case #1: Fully-specified order ── ✓ PASS
── Case #2: Missing optional fields → nulls ── ✓ PASS
── Case #3: explicitly_urgent + unspecified glaze ── ✓ PASS
── Case #4: Default temp 1200 via da lươn ── ✓ PASS
── Case #5: Figurine + urgent phrase ── ✓ PASS
── Case #6: Explicit temp wins ── ✓ PASS
── Case #7: Word quantity — adversarial ("hai trăm" = 200) ── ✓ PASS
── Case #8: Missing quantity → needs_review (fallback test) ── ✓ PASS
═══════════════════════════════════════════════════════════════
  Results: 8 passed, 0 failed, 8 total (100%)
═══════════════════════════════════════════════════════════════
```

Kiểm tra toàn diện tất cả các endpoint API:
```bash
cd backend
npx tsx scripts/verify-api.ts
```

---

## 7. Kịch bản Video Demo (2–3 phút)

1. **Phút 0:00 - 0:45 | Tiếp nhận đơn hàng với AI**:
   - Nhập một câu mô tả tự do tiếng Việt trên giao diện Kanban.
   - Nhấn "Tạo đơn", chỉ ra loading state ("Đang phân tích đơn bằng AI...").
   - Xem thẻ mẻ gốm mới xuất hiện ở cột "Tạo hình mộc" với đầy đủ thông số đã bóc tách (loại sản phẩm, số lượng, men, nhiệt độ nung, đất sét).
2. **Phút 0:45 - 1:30 | Điều phối qua 6 công đoạn**:
   - Nhấn "Chuyển tiếp →" để di chuyển mẻ gốm qua từng cột: *Tạo hình mộc → Phơi sấy → Vẽ họa tiết → Tráng men → Nung lò*.
   - Mở Telegram group để thấy bot bắn thông báo hoàn thành theo thời gian thực: `Mẻ gốm #GOM-... đã vào lò nung — nhiệt độ 1280°C`.
3. **Phút 1:30 - 2:15 | Kiểm định QC & Cảnh báo đỏ**:
   - Khi mẻ gốm đến cột cuối "QC & Đóng gói", nhấn "Ghi nhận QC".
   - Nhập số lượng lỗi vượt quá 10% (ví dụ: 24/200 cái = 12%).
   - Màn hình hiển thị phản hồi và Telegram nhận ngay thông báo 🔴 Critical Alert.
4. **Phút 2:15 - 2:45 | Trang chi tiết & Lịch sử kiểm toán**:
   - Nhấp vào mã mẻ gốm để vào trang `/orders/:id`.
   - Giới thiệu timeline toàn bộ lịch sử 6 công đoạn từ `stageLogs` và danh sách cảnh báo.
