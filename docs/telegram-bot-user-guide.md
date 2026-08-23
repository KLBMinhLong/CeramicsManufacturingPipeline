# Sổ Tay Hướng Dẫn Sử Dụng Telegram Bot Điều Hành Xưởng Gốm

Tài liệu hướng dẫn toàn diện dành cho **Admin / Quản lý xưởng** và **Nhân viên / Thợ sản xuất** để điều phối, chuyển công đoạn, kiểm duyệt đơn hàng và tra cứu tiến độ sản xuất trực tiếp trên Telegram.

---

## 1. Bảng Phân Quyền Vai Trò (Role-Based Access Control)

Hệ thống tự động nhận diện danh tính và phân quyền dựa trên Telegram ID của từng thành viên trong nhóm chat:

```
                  ┌────────────────────────────────────────┐
                  │          NHÓM CHAT TELEGRAM            │
                  └──────────────────┬─────────────────────┘
                                     │
                 ┌───────────────────┴───────────────────┐
                 ▼                                       ▼
       👑 VAI TRÒ: ADMIN                       👷 VAI TRÒ: STAFF
    (Admin kiêm Quản lý xưởng)               (Nhân viên / Thợ xưởng)
  ───────────────────────────────         ───────────────────────────────
  • Duyệt / Từ chối đơn hàng mới          • Bấm chuyển công đoạn sản xuất
  • Quyết định Làm lại (Rework)           • Tra cứu tiến độ chuyền 6 bước
  • Quyết định Hủy phế phẩm (Scrap)       • Tra cứu chi tiết mẻ gốm
  • Chuyển bước công đoạn                 • Nhắn tin yêu cầu tạo đơn AI
  • Gán role cho thành viên khác          • ⛔ Bị chặn nếu bấm nút Duyệt/QC
```

---

## 2. Thiết Lập & Nhận Diện Vai Trò Ban Đầu

### A. Kiểm tra ID và vai trò của bản thân
Mỗi thành viên khi vào nhóm có thể kiểm tra định danh của mình bằng cách gõ:
```text
/myid
```
*(hoặc `/start`, `/info`)*

**Bot sẽ phản hồi thông tin:**
> 👋 **Xin chào Nguyễn Văn A!**
> • **Telegram ID:** `123456789`
> • **Username:** `@nguyenvana`
> • **Vai trò của bạn:** 👑 Admin (Toàn quyền quản lý & duyệt)

---

### B. Admin gán quyền cho nhân viên khác (`/setrole`)
Chỉ tài khoản có quyền **Admin** mới có thể thực hiện lệnh này:

- **Gán quyền Nhân viên (Staff):**
  ```text
  /setrole @thoxuong_tuan STAFF
  # hoặc dùng Telegram ID:
  /setrole 987654321 STAFF
  ```
- **Thăng cấp lên Admin:**
  ```text
  /setrole @quanly_hoang ADMIN
  ```

---

### C. Xem danh sách toàn bộ thành viên xưởng (`/users`)
Gõ lệnh:
```text
/users
```
Bot sẽ liệt kê danh sách toàn bộ thành viên đã đăng ký trong hệ thống xưởng kèm vai trò hiện tại.

---

## 3. Hướng Dẫn Thao Tác Bằng Nút Bấm Trực Quan (Inline Buttons)

### 📌 Kịch bản 1: Phê duyệt đơn hàng mới vừa tiếp nhận

Khi một đơn hàng mới được tạo (từ Web hoặc tin nhắn chat), Bot sẽ gửi thẻ thông tin vào nhóm:

```
📋 TIẾP NHẬN ĐƠN MỚI #GOM-15
• Sản phẩm: 200 Bình hoa men lam cao 35cm
• Men gốm: Men lam (Nung 1250°C)
• Hạn giao: 10 ngày
• Năng lực xưởng: 🟢 Khả thi cao (Cần ~4.5 ngày)

[ ✅ Duyệt vào sản xuất (Admin) ]   [ ❌ Từ chối ]
```

1. **Nếu Nhân viên (Staff) bấm `[✅ Duyệt vào sản xuất]`**:
   - Màn hình Telegram sẽ hiện Popup cảnh báo:
     > ⛔ **Từ chối quyền truy cập:** *Bạn không có quyền duyệt đơn! Quyền này chỉ dành cho Admin / Quản lý xưởng.*
2. **Nếu Admin bấm `[✅ Duyệt vào sản xuất]`**:
   - Đơn hàng lập tức được duyệt vào **Bước 1: Tạo hình mộc**.
   - Bảng Kanban trên Web nhảy thẻ sang cột "1. Tạo hình mộc" ngay tức thì.
   - Tin nhắn trên Telegram tự động cập nhật:
     > ━━━━━━━━━━━━━━━━━━━━  
     > ✅ **ĐÃ DUYỆT BỞI:** Nguyễn Văn A (Admin)  
     > ⏱ *Lúc: 19:15:20 → Chuyển vào Bước 1: Tạo hình mộc*
3. **Nếu Admin bấm `[❌ Từ chối]`**:
   - Đơn hàng chuyển sang trạng thái từ chối và ghi nhận người từ chối.

---

### 📌 Kịch bản 2: Chuyển công đoạn sản xuất (Cả Admin & Nhân viên)

Khi mẻ gốm hoàn thành một công đoạn, Bot thông báo tiến độ kèm nút chuyển sang công đoạn kế tiếp:

```
🏭 TIẾN ĐỘ CHUYỀN SẢN XUẤT
Mẻ gốm #GOM-15 đã hoàn thành tạo hình mộc

[ ➡️ Chuyển sang: Phơi sấy & Sửa mộc ]
```

- Thợ xưởng hoặc Quản lý bấm nút **`[➡️ Chuyển sang: Phơi sấy & Sửa mộc]`**.
- Hệ thống ghi nhận người thực hiện, cập nhật thẻ Kanban trên Web.
- Tin nhắn Telegram tự động cập nhật:
  > ━━━━━━━━━━━━━━━━━━━━  
  > 🏭 **ĐÃ CHUYỂN BƯỚC:** Phơi sấy & Sửa mộc  
  > 👤 **Thực hiện bởi:** Trần Văn B (Nhân viên)  
  > ⏱ *Lúc: 19:20:00*

---

### 📌 Kịch bản 3: Xử lý sự cố kiểm định QC vượt ngưỡng lỗi 10%

Nếu công đoạn QC phát hiện tỷ lệ lỗi $> 10\%$, Bot sẽ kích hoạt cảnh báo nguy cấp đỏ:

```
⚠️ CẢNH BÁO QC NGUY CẤP
Công đoạn QC phát hiện 25/200 sản phẩm lỗi (13%) ở mẻ #GOM-15 
→ Cần Quản lý / Admin ra quyết định xử lý!

[ 🔄 Làm lại Tráng men (Rework) ]   [ 🗑️ Hủy phế phẩm (Scrap) ]
```

- **Quyền hạn:** Chỉ có **Admin** mới được phép bấm các nút này.
- **Nếu chọn `[🔄 Làm lại Tráng men]`**: 
  - Mẻ gốm được điều phối chuyển lùi về trạm tráng men để khắc phục.
  - Kanban tự động chuyển lùi thẻ về cột "4. Tráng men".
- **Nếu chọn `[🗑️ Hủy phế phẩm]`**: 
  - Ghi nhận hủy 25 phế phẩm không thể sửa chữa, 175 sản phẩm đạt chuẩn hoàn tất xuất xưởng và chuyển vào Kho Lưu Trữ.

---

## 4. Hướng Dẫn Tra Cứu Bằng Lệnh Chat (Bot Commands)

### 1. `/chuyen` hoặc `/status` — Xem tiến độ 6 công đoạn chuyền
Gõ lệnh:
```text
/chuyen
```
Bot sẽ tổng hợp số lượng và danh sách các mẻ gốm đang nằm tại từng trạm của xưởng:
```
🏭 TIẾN ĐỘ CHUYỀN SẢN XUẤT (6 CÔNG ĐOẠN)
Tổng số mẻ đang chạy: 4 mẻ

1. Tạo hình mộc (1 mẻ):
  • #GOM-16: 150 Bát ăn cơm (Men: Men ngọc)

2. Phơi sấy & Sửa mộc (1 mẻ):
  • #GOM-15: 200 Bình hoa (Men: Men lam)

3. Vẽ họa tiết (0 mẻ):
  — Trống —

4. Tráng men (1 mẻ):
  • #GOM-14: 100 Đĩa hoa sen (Men: Men rạn)

5. Nung lò (1 mẻ):
  • #GOM-12: 50 Ấm chén (Men: Men rạn)

6. QC & Đóng gói (0 mẻ):
  — Trống —
```

---

### 2. `/review` hoặc `/duyet` — Xem danh sách đơn chờ duyệt
Gõ lệnh:
```text
/review
```
Bot sẽ liệt kê các đơn hàng mới đang nằm tại Cổng Chờ Duyệt kèm các nút bấm `[✅ Duyệt #GOM-xx]` để Admin phê duyệt nhanh hàng loạt ngay trong chat.

---

### 3. `/don <Mã_Đơn>` — Tra cứu chi tiết một mẻ gốm cụ thể
Gõ lệnh kèm mã đơn:
```text
/don GOM-15
```
Bot trả về thông số kỹ thuật chi tiết:
```
📦 THÔNG TIN MẺ GỐM #GOM-15
• Trạng thái: in_production
• Công đoạn hiện tại: Phơi sấy & Sửa mộc
• Sản phẩm: 200 Bình hoa men lam cao 35cm
• Men gốm: Men lam (Nung 1250°C)
• Đất sét: ~90 kg
• Hạn hoàn thành: 10 ngày
• Mô tả gốc: "Làm 200 bình hoa men lam nung 1250 độ cao 35cm giao trong 10 ngày"
```

---

## 5. Tạo Đơn Hàng Tự Động Bằng Tin Nhắn Tự Nhiên (AI Intake)

Bất kỳ thành viên nào trong nhóm (hoặc nhắn riêng với Bot) chỉ cần nhắn tin văn bản mô tả yêu cầu sản xuất thông thường, ví dụ:

> *"Xưởng làm giúp anh 150 ấm chén men rạn cổ, nung nhiệt độ 1200 độ C, cao 18cm, hạn giao trong vòng 12 ngày nhé"*

**Hệ thống AI Gemini sẽ tự động xử lý:**
1. Trích xuất thông số: Số lượng `150`, Loại `ấm chén`, Men `men rạn`, Nhiệt độ `1200°C`, Cao `18cm`, Hạn `12 ngày`.
2. Phân tích khả năng đáp ứng công suất (Feasibility Check).
3. Tạo đơn hàng và phản hồi ngay vào chat kèm nút `[✅ Duyệt vào sản xuất]` để Admin bấm duyệt!

---

## 6. Nhật Ký Kiểm Toán (Audit Trail) Đồng Bộ Web

Mọi hành động bấm nút hay gõ lệnh qua Telegram đều được hệ thống ghi nhận minh bạch vào cơ sở dữ liệu và hiển thị trên giao diện Web:

| Thao tác trên Telegram | Ghi nhận trên Web Nhật Ký Kiểm Toán |
| :--- | :--- |
| Admin bấm `[✅ Duyệt]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `MANAGER_APPROVED` |
| Thợ bấm `[➡️ Chuyển bước]` | `Actor: "Trần Văn B (Nhân viên Telegram)"` $\rightarrow$ Hành động: `STAGE_TRANSITION` |
| Nhắn tin tạo đơn AI | `Actor: "Lê Văn C (Telegram)"` $\rightarrow$ Hành động: `ORDER_CREATED_READY_FOR_REVIEW` |
| Admin bấm `[🔄 Rework]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `REWORK_INITIATED` |

---

## 7. Bảng Tổng Hợp Lệnh Nhanh (Cheat Sheet)

| Lệnh | Cú pháp | Quyền hạn | Mục đích |
| :--- | :--- | :--- | :--- |
| **Định danh** | `/myid` | Tất cả | Xem Telegram ID và quyền hiện tại |
| **Tiến độ chuyền** | `/status` hoặc `/chuyen` | Tất cả | Xem tình trạng 6 công đoạn xưởng |
| **Đơn chờ duyệt** | `/review` hoặc `/duyet` | Tất cả (Admin duyệt) | Xem và duyệt nhanh đơn mới |
| **Tra cứu mẻ** | `/don <mã_mẻ>` | Tất cả | Tra cứu thông số kỹ thuật mẻ gốm |
| **Danh sách user** | `/users` | Tất cả | Xem danh sách thành viên trong nhóm |
| **Gán quyền** | `/setrole @user <ADMIN\|STAFF>` | **Chỉ Admin** | Gán vai trò cho thành viên |
| **Trợ giúp** | `/help` | Tất cả | Xem menu hướng dẫn sử dụng |
