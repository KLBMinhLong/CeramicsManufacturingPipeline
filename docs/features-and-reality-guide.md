# 🏺 Hệ Thống Quản Lý Sản Xuất Gốm Thủ Đức (Ceramics MES Pipeline)
## Tổng Quan Tính Năng, Hướng Dẫn Sử Dụng & Đối Chiếu Thực Tế

> **Tài liệu tham chiếu toàn diện:** Tổng kết toàn bộ tính năng đã triển khai, hướng dẫn thao tác từng bước, đánh giá các tính năng còn lại và phân tích sự khác biệt giữa mô hình phần mềm với thực tế vận hành tại các lò gốm thủ công Việt Nam.

---

## MỤC LỤC

1. [Danh Sách Tính Năng Đang Hoạt Động & Hướng Dẫn Sử Dụng](#1-danh-sách-tính-năng-đang-hoạt-động--hướng-dẫn-sử-dụng)
   - [1.1 Tiếp nhận đơn hàng tự nhiên bằng AI](#11-tiếp-nhận-đơn-hàng-tự-nhiên-bằng-ai-natural-language-intake)
   - [1.2 Phát hiện trường thiếu & Bổ sung thông số (Human-in-the-Loop)](#12-phát-hiện-trường-thiếu--bổ-sung-thông-số-human-in-the-loop)
   - [1.3 Phân tích khả năng đáp ứng & Cấu hình công suất xưởng](#13-phân-tích-khả-năng-đáp-ứng--cấu-hình-công-suất-xưởng)
   - [1.4 Cổng kiểm duyệt & Phê duyệt của Quản lý xưởng](#14-cổng-kiểm-duyệt--phê-duyệt-của-quản-lý-xưởng)
   - [1.5 Điều phối sản xuất 6 công đoạn tuần tự trên Kanban](#15-điều-phối-sản-xuất-6-công-đoạn-tuần-tự-trên-kanban)
   - [1.6 Kiểm tra chất lượng KCS & Báo động vượt ngưỡng](#16-kiểm-tra-chất-lượng-kcs--báo-động-vượt-ngưỡng)
   - [1.7 Điều phối Làm lại (Rework) và Hủy phế phẩm (Scrap)](#17-điều-phối-làm-lại-rework-và-hủy-phế-phẩm-scrap)
   - [1.8 Nhật ký kiểm toán sản xuất (Production Log Timeline)](#18-nhật-ký-kiểm-toán-sản-xuất-production-log-timeline)
   - [1.9 Thông báo Telegram tức thời](#19-thông-báo-telegram-tức-thời)
   - [1.10 Lưu trữ mẻ gốm & Xóa mềm an toàn](#110-lưu-trữ-mẻ-gốm--xóa-mềm-an-toàn)
2. [Các Tính Năng Chưa Làm — Đánh Giá Mức Độ Cần Thiết](#2-các-tính-năng-chưa-làm--đánh-giá-mức-độ-cần-thiết)
3. [Đối Chiếu So Sánh Với Thực Tế Xưởng Gốm Việt Nam (Reality Gap Analysis)](#3-đối-chiếu-so-sánh-với-thực-tế-xưởng-gốm-việt-nam-reality-gap-analysis)
4. [Tóm Tắt & Đề Xuất](#4-tóm-tắt--đề-xuất)

---

## 1. DANH SÁCH TÍNH NĂNG ĐANG HOẠT ĐỘNG & HƯỚNG DẪN SỬ DỤNG

### 1.1 Tiếp nhận đơn hàng tự nhiên bằng AI (Natural Language Intake)
- **Mô tả:** Nhân viên nhận đơn chỉ cần nhập một câu văn tự nhiên (tiếng Việt không dấu hoặc có dấu) mô tả yêu cầu khách hàng. AI (Google Gemini 3.7 Flash) tự động bóc tách thành các thông số kỹ thuật chuẩn xác.
- **Dữ liệu AI tự động bóc tách & tính toán:**
  - `productType`: Loại sản phẩm (Bình gốm, Chén/Bát, Lọ/Hũ, Tượng gốm, Khác).
  - `quantity`: Số lượng sản phẩm.
  - `glazeType`: Dòng men (Men lam, Men rạn, Men ngọc, Men da lươn...).
  - `firingTempCelsius`: Nhiệt độ nung chuẩn (°C) tự động tra cứu theo loại men.
  - `clayEstimateKg`: Khối lượng đất sét mộc cần chuẩn bị theo công thức định mức.
  - `deadlineDays`: Số ngày hoàn thành theo yêu cầu.
  - `priority`: Độ ưu tiên (`normal` hoặc `urgent` nếu hạn $\le 5$ ngày hoặc có từ khóa gấp).
- **Cách sử dụng:**
  1. Tại đầu trang chủ, nhập câu mô tả vào ô **"Tiếp nhận yêu cầu sản xuất mới"** (hoặc bấm vào các nút mẫu có sẵn).
  2. Bấm nút **"Bóc tách & Tạo mẻ gốm"**.
  3. Hệ thống hiển thị hiệu ứng bóc tách AI và chuyển đơn vào danh sách chờ quản lý duyệt.

---

### 1.2 Phát hiện trường thiếu & Bổ sung thông số (Human-in-the-Loop)
- **Mô tả:** Nếu khách hàng cung cấp yêu cầu không đầy đủ (ví dụ: thiếu số lượng, thiếu hạn giao, chưa rõ loại men), AI không tự bịa đặt mà tự động đánh dấu cờ `needs_input` kèm danh sách `missingFields` và `warnings`.
- **Cách sử dụng:**
  1. Thẻ đơn hàng thiếu thông tin sẽ hiển thị nhãn màu hổ phách **`Cần bổ sung thông số`** và liệt kê rõ: `⚠️ Cần bổ sung các trường: Số lượng sản phẩm, Hạn giao hàng`.
  2. Bấm nút **"Bổ sung thông số"** trên thẻ để mở form.
  3. Nhập các thông số còn thiếu và bấm **"Lưu thay đổi"**. Đơn hàng tự động tính toán lại định mức đất sét, đánh giá công suất và chuyển sang trạng thái sẵn sàng duyệt (`ready_for_review`).

---

### 1.3 Phân tích khả năng đáp ứng & Cấu hình công suất xưởng
- **Mô tả:** Động cơ Capacity Engine tự động tính toán số ngày cần thiết trên 6 công đoạn xưởng, phát hiện **điểm nghẽn lớn nhất (Bottleneck)** và tính toán số lượng các mẻ đang chiếm dụng chuyền (`committedQuantity`).
- **Phân loại trạng thái Feasibility:**
  - 🟢 **Khả thi (`feasible`):** Đáp ứng tốt, có biên an toàn $> 30\%$.
  - 🟡 **Rủi ro tiến độ (`at_risk`):** Tiến độ sát hạn, cần theo dõi sát.
  - 🔴 **Vượt công suất (`not_feasible`):** Không thể kịp hạn giao, yêu cầu Quản lý xưởng xem xét duyệt ngoại lệ hoặc điều chỉnh hạn.
  - 🟣 **Đã duyệt ngoại lệ (`overridden`):** Quản lý đã xác nhận cho phép tăng ca/thuê ngoài.
- **Cách sử dụng:**
  - **Xem phân tích chi tiết:** Bấm vào bất kỳ thẻ đánh giá khả năng đáp ứng trên Kanban hoặc bấm nút **"Xem phân tích công suất"** trên trang chi tiết đơn để mở popup phân tích từng công đoạn.
  - **Cấu hình định mức xưởng:** Bấm nút **"Định mức xưởng"** (icon `Sliders`) trên thanh công cụ Kanban để xem thanh tải công suất thực tế của 6 công đoạn và điều chỉnh định mức sản phẩm/ngày theo năng lực xưởng.

---

### 1.4 Cổng kiểm duyệt & Phê duyệt của Quản lý xưởng
- **Mô tả:** Không đơn hàng nào được tự ý đưa vào sản xuất nếu chưa qua cổng phê duyệt của Quản lý xưởng (Tab 1: *Chờ Quản lý duyệt*).
- **Cách sử dụng:**
  1. Chuyển sang Tab **"Chờ Quản lý duyệt"**.
  2. Quản lý có 4 lựa chọn xử lý:
     - **Duyệt đơn nhanh:** Bấm nút **"Duyệt đơn"** trên thẻ (nếu đơn khả thi).
     - **Chỉnh sửa thông số:** Bấm **"Sửa / Kiểm tra"** để điều chỉnh số lượng, nhiệt độ, ngày giao.
     - **Từ chối đơn:** Mở modal và nhập lý do từ chối (ví dụ: xưởng không nhận loại men này).
     - **Duyệt vượt hạn mức (Override):** Nếu đơn báo đỏ quá tải, quản lý nhập lý do (ví dụ: xưởng tăng ca làm đêm) để kích hoạt duyệt.

---

### 1.5 Điều phối sản xuất 6 công đoạn tuần tự trên Kanban
- **Mô tả:** Quy trình chuẩn 6 công đoạn liên hoàn:
  $$\text{Tạo hình mộc} \longrightarrow \text{Phơi sấy \& Sửa} \longrightarrow \text{Vẽ họa tiết} \longrightarrow \text{Tráng men} \longrightarrow \text{Nung lò} \longrightarrow \text{QC \& Đóng gói}$$
- **Quy tắc cứng:** Chỉ được chuyển tiến đúng **1 bước kế tiếp**. Không được nhảy cóc công đoạn hoặc chuyển lùi tùy tiện.
- **Cách sử dụng:**
  1. Chuyển sang Tab **"Đang sản xuất (6 công đoạn)"**.
  2. Bấm nút **"Chuyển tiếp"** trên thẻ công đoạn hiện tại.
  3. Popup xác nhận xuất hiện: Nhập tên thợ phụ trách và ghi chú mẻ $\rightarrow$ Bấm **"Xác nhận bàn giao công đoạn"**. Thẻ mẻ gốm tự động di chuyển sang cột kế tiếp.

---

### 1.6 Kiểm tra chất lượng KCS & Báo động vượt ngưỡng
- **Mô tả:** Tại công đoạn cuối (*QC & Đóng gói*), kiểm định viên ghi nhận số lượng sản phẩm lỗi sau khi dỡ lò.
- **Quy tắc cảnh báo:**
  - Tỷ lệ lỗi $\le 10\%$: Đạt chuẩn an toàn xuất xưởng.
  - Tỷ lệ lỗi $> 10\%$: Hệ thống kích hoạt **Báo động nghiêm trọng (Critical Alert)** và gửi thông báo khẩn cấp qua Telegram.
- **Cách sử dụng:**
  1. Bấm nút **"Ghi nhận QC"** tại thẻ ở cột *QC & Đóng gói*.
  2. Nhập số sản phẩm lỗi sau nung. Đồng hồ đo tỷ lệ lỗi hiển thị màu sắc thời gian thực.
  3. Nếu tỷ lệ lỗi $> 10\%$, giao diện mở ra 2 luồng xử lý: **Làm lại (Rework)** hoặc **Hủy phế phẩm (Scrap)**.

---

### 1.7 Điều phối Làm lại (Rework) và Hủy phế phẩm (Scrap)
- **Mô tả:** Xử lý triệt để mẻ gốm gặp sự cố chất lượng:
  - **Làm lại (Rework):** Chuyển lùi mẻ gốm về công đoạn cần sửa chữa (*Tráng men*, *Nung lò lại*, *Vẽ họa tiết lại*, hoặc *Tạo hình mộc lại*) kèm lý do. Mẻ gốm tiếp tục quay lại quy trình sản xuất.
  - **Hủy phế phẩm (Scrap):** Ghi nhận số phế phẩm biến dạng không thể khắc phục, tính toán sản lượng đạt chuẩn giao khách:
    $$\text{Sản phẩm đạt chuẩn} = \text{Tổng số lượng} - \text{Số lượng hủy}$$
    Đơn hàng được đánh dấu hoàn tất và chuyển vào kho lưu trữ.
- **Cách sử dụng:**
  1. Trong modal QC, chọn thẻ **"1. Làm lại (Rework)"** $\rightarrow$ Bấm chọn 1 trong 4 thẻ công đoạn trực quan $\rightarrow$ Nhập lý do $\rightarrow$ Xác nhận.
  2. Hoặc chọn **"2. Hủy phế phẩm (Scrap)"** $\rightarrow$ Nhập lý do hủy $\rightarrow$ Xác nhận.

---

### 1.8 Nhật ký kiểm toán sản xuất (Production Log Timeline)
- **Mô tả:** Mọi thao tác trên hệ thống (Tạo đơn AI, Duyệt, Sửa, Chuyển công đoạn, QC, Rework, Scrap, Xóa) đều được ghi nhận vĩnh viễn với `ActionType` enum chuẩn hóa và phân loại tác tử (`USER` vs `SYSTEM`).
- **Cách sử dụng:**
  1. Bấm vào nút **"Chi tiết"** trên bất kỳ thẻ đơn hàng nào để mở trang [`/orders/:id`](file:///D:/CeramicsManufacturingPipeline/frontend/src/pages/orders).
  2. Cuộn xuống khối **"Nhật ký kiểm toán sản xuất (Audit Trail)"**.
  3. Sử dụng các Tab lọc: *Tất cả*, *Kiểm duyệt & Sửa*, *Công đoạn*, *QC*, *Làm lại / Hủy*.
  4. Sử dụng ô tìm kiếm để lọc nhanh theo tên thợ phụ trách hoặc nội dung ghi chú.

---

### 1.9 Thông báo Telegram tức thời
- **Mô tả:** Tự động gửi tin nhắn tiếng Việt vào nhóm Telegram điều hành xưởng khi:
  - Hoàn thành chuyển tiếp công đoạn.
  - Phát hiện lỗi QC nghiêm trọng $> 10\%$.
  - Điều phối mẻ làm lại hoặc ghi nhận phế phẩm.

---

### 1.10 Lưu trữ mẻ gốm & Xóa mềm an toàn
- **Mô tả:**
  - Tab 3 (**"Hoàn thành & Lưu trữ"**) hiển thị toàn bộ các mẻ gốm đã xuất xưởng thành công hoặc đã hoàn tất xử lý phế phẩm.
  - Chức năng xóa đơn hàng luôn là **Xóa mềm (Soft-delete)**: Đơn hàng chỉ bị ẩn khỏi bảng điều phối và lưu vết xóa vào nhật ký kiểm toán, không bao giờ mất dữ liệu vật lý trong DB.

---

## 2. CÁC TÍNH NĂNG CHƯA LÀM — ĐÁNH GIÁ MỨC ĐỘ CẦN THIẾT

Dưới đây là các tính năng trong bản đặc tả nâng cao (Full Specification) chưa triển khai và phân tích xem có thực sự cần thiết hay không:

| STT | Tính Năng Nâng Cao | Trạng Thái | Mức Độ Cần Thiết | Đánh Giá Chi Tiết |
| :--- | :--- | :---: | :---: | :--- |
| **1** | **Phân quyền người dùng (User RBAC - Manager vs Worker)** | ⚪ Chưa làm | 🟡 **Trung bình** *(Cần cho xưởng lớn > 50 thợ)* | Hiện tại hệ thống đang định danh thợ/quản lý thông qua trường nhập liệu tên tác tử (`actor`). Với xưởng vừa và nhỏ, việc ép đăng nhập từng tài khoản có thể gây rườm rà cho thợ gốm tay lấm lem đất sét. |
| **2** | **Telegram Webhook 2 chiều (Bấm nút trên Telegram)** | ⚪ Chưa làm | 🟢 **Hữu ích cho mobile** | Hiện tại Telegram chỉ gửi thông báo 1 chiều. Tính năng 2 chiều cho phép Quản lý bấm nút Duyệt ngay trong chat Telegram mà không cần mở trình duyệt. |
| **3** | **State Machine chi tiết từng bước (Pause / Resume / Timer)** | ⚪ Chưa làm | 🔴 **Ít cần thiết** *(Over-engineering)* | Gốm thủ công phụ thuộc nhiều vào thời tiết phơi khô và nhiệt độ lò. Việc bắt thợ bấm Start/Pause/Resume từng giờ là không thực tế với đặc thù làng nghề. Mô hình 6 công đoạn hiện tại là tối ưu nhất. |
| **4** | **Tách Đơn hàng & Mẻ gốm (Order vs Batch Split)** | ⚪ Chưa làm | 🟡 **Cần khi đơn hàng cực lớn** | Cần thiết khi một đơn hàng 5.000 cái phải chia thành 10 mẻ nung khác nhau. Đối với đơn hàng xưởng vừa $\le 500$ cái/mẻ thì 1 Order = 1 Batch hiện tại rất gọn gàng và dễ theo dõi. |
| **5** | **Tạm dừng khẩn cấp (Batch Hold / Freeze)** | ⚪ Chưa làm | 🟢 **Nên có trong tương lai** | Cần thiết khi xưởng gặp sự cố cúp điện lò nung, thiếu đất sét đột xuất cần đóng băng mẻ gốm để không bị tính trễ deadline. |
| **6** | **Dashboard Báo cáo & Biểu đồ KPI (Analytics)** | ⚪ Chưa làm | 🟢 **Rất tốt cho ban giám đốc** | Báo cáo tỷ lệ lỗi theo loại men, năng suất thợ theo tháng, sản lượng tiêu thụ đất sét. |

---

## 3. ĐỐI CHIẾU SO SÁNH VỚI THỰC TẾ XƯỞNG GỐM VIỆT NAM (REALITY GAP ANALYSIS)

Hệ thống phần mềm đã bám rất sát quy trình sản xuất thực tế tại Gốm Thủ Đức / Bát Tràng, tuy nhiên giữa **Mô hình số hóa** và **Thực tế làng nghề** vẫn có những điểm đặc thù cần lưu ý:

```
┌────────────────────────────────────────────────────────────────────────┐
│              THỰC TẾ XƯỞNG GỐM          vs.        HỆ THỐNG MES        │
├────────────────────────────────────────────────────────────────────────┤
│ • Thợ gốm tay lấm lem đất/men         │ • Thao tác qua Web/Tablet màn  │
│   → ngại gõ phím phức tạp             │   hình cảm ứng, nút bấm to     │
│ • Nung lò gom nhiều đơn khác nhau     │ • Quản lý theo từng mã mẻ gốm  │
│   vào chung 1 chuyến lò               │   riêng biệt                   │
│ • Thời gian phơi phụ thuộc nắng/mưa   │ • Dự báo theo số ngày tiêu chuẩn│
│ • Lỗi men phụ thuộc vị trí đặt trong  │ • Ghi nhận tỷ lệ % lỗi sau nung│
│   lò (gần lửa / xa lửa)               │   và kích hoạt Rework/Scrap    │
└────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Xếp lò kết hợp (Kiln Multi-Order Batching)
- **Thực tế:** Một lò nung gốm thường có thể tích lớn (nung từ 300 – 1.000 sản phẩm). Chủ lò sẽ gom nhiều đơn hàng khác nhau có cùng dải nhiệt độ nung (ví dụ: nung men lam $1280^\circ\text{C}$) vào chung một chuyến lò để tiết kiệm chi phí nhiên liệu (gas/củi/điện).
- **Phần mềm:** Hiện đang quản lý công đoạn *Nung lò* theo từng đơn hàng độc lập.
- **Giải pháp thực tế:** Hệ thống đã hỗ trợ phân loại nhiệt độ nung rõ ràng, giúp quản lý dễ dàng lọc các đơn có cùng nhiệt độ $1280^\circ\text{C}$ để cho vào lò cùng lúc.

### 3.2 Yếu tố thời tiết đối với công đoạn Phơi sấy mộc
- **Thực tế:** Mộc gốm phơi tự nhiên dưới ánh nắng mặt trời. Nếu trời mưa ẩm, thời gian phơi mộc có thể kéo dài thêm 1–2 ngày; nếu trời nắng gắt, mộc khô nhanh nhưng dễ bị nứt chân chim nếu không che chắn.
- **Phần mềm:** Tính toán định mức phơi sấy dựa trên định mức chuẩn của xưởng.
- **Giải pháp thực tế:** Quản lý xưởng có thể dùng tính năng **Sửa thông số (Edit)** hoặc **Duyệt ngoại lệ (Override)** để nới thêm 1–2 ngày đệm khi thời tiết bất lợi.

### 3.3 Tính không đồng nhất của men thủ công
- **Thực tế:** Men gốm thủ công (men hỏa biến, men rạn) mỗi mẻ có sắc thái biến ảo khác nhau tùy vào vị trí đặt trong lò (ngọn lửa tạt mạnh hay yếu). Một số vết rạn tự nhiên được coi là "đạt chuẩn thẩm mỹ" chứ không phải lỗi phế phẩm.
- **Phần mềm:** Cung cấp ô ghi chú lý do QC và cho phép phân định rõ ràng giữa **Làm lại (chỉ rạn men nhẹ, cạo men nung dặm lại)** và **Hủy phế phẩm (nứt vỡ xương gốm)**.

---

## 4. TÓM TẮT & ĐỀ XUẤT

- ✅ **Hiện trạng hệ thống:** Đã hoàn thiện **100% Core Logic MVP** và **5/11 tính năng nâng cao quan trọng nhất của một hệ thống MES thực thụ** (Tiếp nhận AI, Cổng duyệt quản lý, Động cơ công suất & điểm nghẽn, Xử lý Rework/Scrap sau nung, và Timeline kiểm toán toàn diện).
- 🎯 **Trọng tâm tiếp theo:**
  1. Giữ hệ thống ổn định, mượt mà và trực quan.
  2. Chuẩn bị tài liệu thuyết minh và quay video demo 2–3 phút thể hiện trọn vẹn luồng từ bóc tách tự nhiên đến xử lý chất lượng sản phẩm.
