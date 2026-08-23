# UI Guidelines — Gốm Thủ Đức (internal dashboard)

> **Reference:** [gomthuduc.vn](https://gomthuduc.vn/) — lấy *cảm giác thương hiệu*, không clone layout marketing.
>
> **Scope:** công cụ nội bộ xưởng (Kanban + form đơn). Đơn giản, nhanh, mượt — UI là điểm cộng (15đ), không được làm chậm backend/AI.

## Nguyên tắc

1. **Brand-aligned, not marketing-heavy** — không hero banner, carousel, footer dài như site bán hàng.
2. **Một màn hình chính** — Kanban 6 cột + form tạo đơn; detail view optional.
3. **Tiếng Việt trước** — label công đoạn, nút, thông báo lỗi dùng tiếng Việt (giống site cty).
4. **Performance > animation** — polling 5–10s; transition CSS nhẹ (150–200ms); không WebSocket, không thư viện nặng.
5. **Mobile usable** — Kanban scroll ngang trên tablet/phone; không bắt buộc pixel-perfect desktop-only.
6. **Không hardcode Emoji trong code / chuỗi UI** — tuyệt đối không dùng raw emoji (như `✅`, `🔴`, `⚠️`, `🔥`, `📦`, `🏺`, `✓`) trong chuỗi thông báo, code UI, hay template string. Luôn sử dụng icon component từ thư viện chuẩn (`lucide-react`, shadcn/ui) để kiểm soát màu sắc, stroke, kích thước và hiển thị nhất quán trên mọi hệ điều hành/trình duyệt.

## Lấy gì từ gomthuduc.vn

| Element site cty | Áp dụng cho dashboard |
|---|---|
| Tông đất nung / nâu / kem, nền sáng ấm | Palette Tailwind custom (§ bên dưới) |
| Card bo góc, shadow nhẹ, khoảng trắng thoáng | Order card, cột Kanban |
| Typography rõ ràng, heading đậm vừa phải | Header app + tên cột công đoạn |
| CTA nút đậm màu, chữ trắng | "Tạo đơn", "Chuyển công đoạn" |
| Giọng văn chuyên nghiệp, gần gũi | Empty state, loading ("Đang phân tích đơn…") |

**Không copy:** menu sản phẩm, FAQ, workshop, footer liên hệ, SEO blocks.

## Design tokens (Tailwind — tinh chỉnh khi implement)

```js
// tailwind.config.mjs — extend theme
colors: {
  clay: {
    50:  "#FAF7F4",  // nền trang
    100: "#F0EBE3",  // nền cột Kanban
    200: "#E0D5C8",
    500: "#8B6914",  // accent / link
    700: "#5C4033",  // text heading
    800: "#3D2B1F",  // text body đậm
  },
  terracotta: {
    500: "#C4704B",  // primary button
    600: "#A85A38",  // hover
  },
}
```

- **Font:** system stack `ui-sans-serif, system-ui, "Segoe UI", sans-serif` — nhanh, không cần Google Fonts (trừ khi site cty dùng font cụ thể và bạn muốn khớp 100%).
- **Radius:** `rounded-lg` card, `rounded-md` input/button.
- **Shadow:** `shadow-sm` card, `shadow-md` on hover/focus.

## Layout Kanban

```
┌─────────────────────────────────────────────────────────┐
│  Gốm Thủ Đức · Điều phối sản xuất          [+ Tạo đơn]  │
├─────────────────────────────────────────────────────────┤
│  [Form tạo đơn — collapse/expand hoặc modal nhẹ]        │
├────────┬────────┬────────┬────────┬────────┬────────────┤
│ Tạo    │ Phơi   │ Vẽ     │ Tráng  │ Nung   │ QC &       │
│ hình   │ sấy    │ họa    │ men    │ lò     │ đóng gói   │
│ (n)    │ (n)    │ (n)    │ (n)    │ (n)    │ (n)        │
│ [card] │ [card] │        │        │        │            │
└────────┴────────┴────────┴────────┴────────┴────────────┘
```

- Header cố định, logo/text **"Gốm Thủ Đức"** (có thể link về site cty nếu muốn).
- 6 cột = 6 stage trong `business-spec.md` §2 — label tiếng Việt, `enum` code giữ tiếng Anh ở API.
- Mỗi card: `GOM-88` · loại sản phẩm · số lượng · badge **Gấp** nếu `urgent`.

## Order card

| Trạng thái | Hiển thị |
|---|---|
| `active` | Card bình thường, nút "Chuyển tiếp" |
| `urgent` | Viền/badge màu terracotta/amber |
| `needs_review` | Nền vàng nhạt + icon ⚠ — thiếu dữ liệu AI |
| Loading AI | Skeleton hoặc spinner trong form, không block cả board |

**QC tại cột cuối:** input số lỗi + nút "Ghi nhận QC" → gọi `POST /api/orders/:id/qc-result`.

## Micro-interactions (mượt mà, tối thiểu)

- Chuyển stage: optimistic UI → rollback nếu API lỗi.
- Card hover: `translate-y-[-1px]` + shadow nhẹ.
- Polling refresh: không flash toàn trang — merge state, giữ scroll position.
- Form submit: disable nút + text "Đang phân tích đơn bằng AI…" (3–8s là bình thường).

## Accessibility tối thiểu

- Contrast text trên nền kem đạt WCAG AA.
- Nút có `:focus-visible` ring.
- Không chỉ dùng màu để báo urgent — có chữ **"Gấp"**.

## Definition of done (UI)

- [ ] Mở localhost, nhìn vào là **nhận ra cùng “họ” visual** với gomthuduc.vn (ấm, gốm, chuyên nghiệp).
- [ ] Kanban 6 cột chạy mượt với ≥10 card, polling không giật.
- [ ] Tạo đơn + loading AI + hiển thị lỗi/`needs_review` rõ ràng.
- [ ] Chụp screenshot cho README / video demo.

**Chi tiết kỹ thuật component & API:** [`architecture.md`](./architecture.md) §2, §8.
