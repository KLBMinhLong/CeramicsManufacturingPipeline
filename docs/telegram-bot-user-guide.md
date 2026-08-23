# Sổ Tay Hướng Dẫn Sử Dụng Telegram Bot Điều Hành Xưởng Gốm

Tài liệu hướng dẫn toàn diện dành cho **Admin / Quản lý xưởng** và **Nhân viên / Thợ sản xuất** để điều phối, chuyển công đoạn, duyệt đơn, kiểm định QC và tra cứu tiến độ sản xuất trực tiếp trên Telegram.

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
  • Nhập kiểm định QC (Pass / Lỗi)        • Tra cứu tiến độ chuyền 6 bước
  • Quyết định Làm lại (Rework)           • Tra cứu chi tiết mẻ gốm
  • Quyết định Hủy phế phẩm (Scrap)       • Tạo đơn hàng qua lệnh /create
  • Chuyển bước công đoạn                 • Nhắn tin trò chuyện tự do trong nhóm
  • Gán role cho thành viên khác          • ⛔ Bị chặn nếu bấm nút Duyệt/QC
```

---

## 2. Thiết Lập & Nhận Diện Vai Trò Ban Đầu

### A. Kiểm tra ID và vai trò của bản thân
Mỗi thành viên khi vào nhóm có thể kiểm tra định danh của mình bằng cách gõ:
```text
/myid
```
*(hoặc `/start`)*

**Bot sẽ phản hồi thông tin:**
> 👋 **Xin chào Nguyễn Văn A!**
> • **Telegram ID:** `123456789`
> • **Username:** `@nguyenvana`
> • **Vai trò của bạn:** 👑 Admin (Toàn quyền quản lý & duyệt)

---

### B. Admin gán quyền cho nhân viên khác (`/setrole`)
Chỉ tài khoản có quyền **Admin** mới có thể thực hiện lệnh này. Hệ thống hỗ trợ linh hoạt cả chữ hoa, chữ thường và tiếng Việt:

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

Khi một đơn hàng mới được tạo (từ Web hoặc lệnh `/create`), Bot sẽ gửi thẻ thông tin vào nhóm:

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
   - Tin nhắn trên Telegram tự động cập nhật và **đính kèm sẵn nút chuyển tiếp**:
     > ━━━━━━━━━━━━━━━━━━━━  
     > ✅ **ĐÃ DUYỆT BỞI:** Nguyễn Văn A (Admin)  
     > ⏱ *Lúc: 19:15:20 → Chuyển vào Bước 1: Tạo hình mộc*  
     > [ ➡️ Chuyển sang: Phơi sấy & Sửa mộc ]
3. **Nếu Admin bấm `[❌ Từ chối]`**:
   - Đơn hàng chuyển sang trạng thái từ chối.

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

### 📌 Kịch bản 3: Kiểm định chất lượng QC trực tiếp trên Telegram (Admin)

Khi mẻ gốm hoàn tất nung và chuyển tới bước **6. QC & Đóng gói**, Bot lập tức hiển thị bộ nút kiểm định QC:

```
🏭 TIẾN ĐỘ CHUYỀN SẢN XUẤT
Mẻ gốm #GOM-15 đã vào lò nung (hoàn tất nung 1250°C) → Chuyển sang QC & Đóng gói

[ ✅ QC Đạt Chuẩn (0 lỗi - Xuất xưởng) ]
[ ⚠️ QC Báo Lỗi (Chọn số lượng lỗi) ]
```

1. **Nếu đạt 100% không lỗi**:
   - Admin bấm **`[✅ QC Đạt Chuẩn (0 lỗi - Xuất xưởng)]`**.
   - Mẻ gốm hoàn tất xuất xưởng, tự động chuyển vào **Kho Lưu Trữ** trên Web.
   - Tin nhắn cập nhật: *"✅ QC ĐẠT TIÊU CHUẨN (0 LỖI) — Hoàn tất & chuyển vào Kho Lưu Trữ."*
2. **Nếu phát hiện sản phẩm lỗi**:
   - Admin bấm **`[⚠️ QC Báo Lỗi]`** $\rightarrow$ Menu chọn nhanh số lượng lỗi (5%, 10%, 15%, 25%...) xuất hiện ngay trên chat.
   - Chọn số lỗi:
     - **Nếu lỗi $\le 10\%$ (An toàn)**: Đơn hàng hoàn tất xuất xưởng và lưu trữ.
     - **Nếu lỗi $> 10\%$ (Nguy cấp)**: Bot hiện ngay 2 nút quyết định quản lý:
       - `[🔄 Làm lại Tráng men (Rework)]`: Điều phối mẻ gốm chuyển lùi về trạm tráng men.
       - `[🗑️ Hủy phế phẩm (Scrap)]`: Ghi nhận hủy phế phẩm và xuất xưởng số lượng đạt chuẩn.

---

## 4. Hướng Dẫn Tra Cứu Bằng Lệnh Chat (Bot Commands)

Hệ thống sử dụng **bộ lệnh chuẩn quốc tế** rõ ràng, dễ nhớ:

| Lệnh | Cú pháp | Quyền hạn | Mục đích |
| :--- | :--- | :--- | :--- |
| **Định danh** | `/myid` (hoặc `/start`) | Tất cả | Xem Telegram ID và quyền hiện tại |
| **Tiến độ chuyền** | `/status` | Tất cả | Xem tình trạng 6 công đoạn xưởng |
| **Đơn chờ duyệt** | `/review` | Tất cả (Admin duyệt) | Xem và duyệt nhanh đơn mới |
| **Tra cứu mẻ** | `/order <mã_mẻ>` | Tất cả | Tra cứu thông số kỹ thuật mẻ gốm (kèm nút QC nếu ở bước 6) |
| **Tạo đơn AI** | `/create <mô tả>` | Tất cả | Tạo đơn hàng mới bằng AI Gemini |
| **Danh sách user** | `/users` | Tất cả | Xem danh sách thành viên trong nhóm |
| **Gán quyền** | `/setrole @user ADMIN\|STAFF` | **Chỉ Admin** | Gán vai trò cho thành viên |
| **Trợ giúp** | `/help` | Tất cả | Xem menu hướng dẫn sử dụng |

---

## 5. Tạo Đơn Hàng Bằng Lệnh `/create` (Không Ảnh Hưởng Đến Chat Nhóm)

> 💡 **LƯU Ý:** Các thành viên có thể nhắn tin, trao đổi công việc tự do trong nhóm chat mà Bot **sẽ không can thiệp hay tự ý tạo đơn**. Bot chỉ kích hoạt AI khi bạn dùng lệnh `/create`!

**Cú pháp:**
```text
/create <Mô tả yêu cầu sản xuất>
```

**Ví dụ thực tế:**
```text
/create 150 ấm chén men rạn cổ cao 18cm nung nhiệt độ 1200 độ C giao trong vòng 12 ngày
```

**Hệ thống AI Gemini sẽ tự động xử lý:**
1. Trích xuất thông số: Số lượng `150`, Loại `ấm chén`, Men `men rạn`, Nhiệt độ `1200°C`, Cao `18cm`, Hạn `12 ngày`.
2. Phân tích khả năng đáp ứng công suất (Feasibility Check).
3. Tạo đơn hàng và phản hồi ngay vào chat kèm nút `[✅ Duyệt vào sản xuất]` để Admin phê duyệt.

---

## 6. Nhật Ký Kiểm Toán (Audit Trail) Đồng Bộ Web

Mọi hành động bấm nút hay gõ lệnh qua Telegram đều được hệ thống ghi nhận minh bạch vào cơ sở dữ liệu và hiển thị trên giao diện Web:

| Thao tác trên Telegram | Ghi nhận trên Web Nhật Ký Kiểm Toán |
| :--- | :--- |
| Admin bấm `[✅ Duyệt]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `MANAGER_APPROVED` |
| Thợ bấm `[➡️ Chuyển bước]` | `Actor: "Trần Văn B (Nhân viên Telegram)"` $\rightarrow$ Hành động: `STAGE_TRANSITION` |
| Admin bấm `[✅ QC Đạt Chuẩn]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `QC_PASSED` |
| Admin bấm `[🔄 Rework]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `REWORK_INITIATED` |
| Admin bấm `[🗑️ Scrap]` | `Actor: "Nguyễn Văn A (Admin Telegram)"` $\rightarrow$ Hành động: `SCRAP_RECORDED` |
