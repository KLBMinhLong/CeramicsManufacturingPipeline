# AGENTS.md — Ceramics Workshop Pipeline (Gốm Thủ Đức take-home test)

Deadline: 23:59 25/08/2026. Nộp: link GitHub repo + README + video demo 2–3 phút. Rubric: Core Logic 40đ, AI Integration 30đ, README+Video 15đ, UI 15đ (điểm cộng).

## Nguồn sự thật — đọc trước khi viết bất kỳ dòng code nào

### Core Documentation (MVP - Hiện tại đang implement)

- @docs/business-spec.md — nghiệp vụ, 6 công đoạn, ngưỡng cảnh báo QC, schema JSON đầu vào/đầu ra
- @docs/architecture.md — stack (Astro/Tailwind + Express/TS + Postgres/Prisma), DB schema, API endpoints, cấu trúc repo
- @docs/ai-prompts.md — prompt Gemini, luồng gọi AI, bộ 8 test case regression
- @docs/ui-guidelines.md — design system theo gomthuduc.vn, Kanban layout, brand colors

### Scope Management (Hiểu rõ MVP vs Full Spec)

- @docs/README.md — navigation map, conflict resolution rules, reading guide theo role
- @docs/full-specification.md — master doc giải thích MVP (đã implement) vs Full Spec (chưa implement)
- @docs/enhanced-features.md — 11 tính năng nâng cao CHƯA implement (Manager Review, Feasibility, Rework/Scrap, v.v.)

### Project Planning & Progress Tracking

- @PROJECT-PLAN.md — kế hoạch chi tiết, checklist, timeline, theo dõi tiến độ từng feature

**Quy tắc vàng:** Nếu code bạn định viết mâu thuẫn với các file docs trên, **docs thắng**. Không tự đổi nghiệp vụ, đổi schema, hay bỏ bớt bước validate "cho dễ code" — nếu thấy một quyết định trong spec có vẻ chưa tối ưu, dừng lại và hỏi thay vì tự sửa âm thầm.

## Đang chạy Autopilot — các ràng buộc dưới đây là bắt buộc, không phải gợi ý

Vì ít có người duyệt từng bước, mọi sai lệch phải được chặn lại bằng luật cứng thay vì trông chờ review:

1. **Không mở rộng phạm vi MVP.** MVP = proof of concept trong 3 ngày, Full Spec = enterprise MES (3+ tuần). Đọc docs/full-specification.md §Scope Management để hiểu ranh giới. Các tính năng trong docs/enhanced-features.md chỉ implement khi user yêu cầu rõ ràng. Thấy "tiện thì làm luôn" → đừng, hỏi trước.
2. **Stage transition chỉ được tiến, đúng 1 bước kế tiếp**, validate ở server (không chỉ ở UI) — theo đúng `STAGE_ORDER` trong architecture.md §5.
3. **Xóa đơn hàng luôn là soft-delete** (`deletedAt`) — không bao giờ chạy `DELETE FROM` thật trên bảng `Order`.
4. **Mọi output từ Gemini phải qua zod validate trước khi ghi DB** — không insert thẳng JSON model trả về. Nếu validate fail 2 lần → lưu `status: "needs_review"`, không drop đơn hàng.
5. **Không tự bịa tên model hay cú pháp Gemini API.** Dùng đúng những gì trong ai-prompts.md. Nếu khi code thật thấy API thực tế khác với tài liệu (rất có thể, vì Gemini đổi API nhanh) — cập nhật lại ai-prompts.md ngay lúc đó, đừng để code và tài liệu lệch nhau.
6. **Không hardcode API key/token.** Chỉ đọc từ `.env`. Thêm `.gitignore` ngay ở commit đầu tiên, đảm bảo `.env` không bao giờ lên Git.
7. **Không chạy lệnh phá hủy dữ liệu hoặc lịch sử** (drop database, `git push --force`, `git reset --hard` trên nhánh chính) mà không dừng lại hỏi trước — kể cả ở Autopilot.
8. **Thiếu biến môi trường bắt buộc** (`GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `DATABASE_URL`) → dừng lại, báo cho người dùng. Không bịa giá trị giả để code "chạy được cho có".
9. **Không hardcode raw emoji trong code UI hay chuỗi thông báo frontend** (`✅`, `🔴`, `⚠️`, `🔥`...) — luôn dùng component từ thư viện icons như `lucide-react` (hoặc shadcn) để đảm bảo đồng bộ thiết kế, chuẩn màu sắc Tailwind và hiển thị đa nền tảng.

## Thứ tự build — bám đúng trọng số chấm điểm, không làm tắt

1. `schema.prisma` + `docker compose up -d` + `prisma migrate dev` — DB chạy được trước tiên.
2. Stage-transition logic + `stage_logs` (thuần TypeScript, test được độc lập với web server).
3. `ai.service.ts` đúng theo ai-prompts.md. **Bắt buộc chạy `scripts/test-ai-extraction.ts`** (8 case ở ai-prompts.md §8) trước khi coi bước này là xong — không chuyển bước tiếp nếu có case fail mà chưa giải thích được lý do.
4. Express routes nối service ở trên (`orders.routes.ts`, `alerts.routes.ts`).
5. `telegram.service.ts` — 2 template đúng business-spec.md §5. Gửi thử 1 tin nhắn thật vào group trước khi coi là xong, đừng chỉ tin vào response 200 OK.
6. Frontend Kanban (Astro + 2 island `.tsx`) — chỉ làm sau khi bước 1–5 chạy ổn định qua API thật, không dựng UI trên dữ liệu giả. UI theo [`docs/ui-guidelines.md`](docs/ui-guidelines.md) (brand gomthuduc.vn, gọn và mượt).
7. README.md + quay video demo — làm **song song** với các bước trên, cập nhật README sau mỗi bước lớn, không dồn hết vào cuối.

## Definition of done

Một bước chỉ "xong" khi: chạy được bằng lệnh thật (không phải "về lý thuyết sẽ chạy"), không có phần mock thay cho DB/Gemini/Telegram thật, và đã tự chạy workflow `/verify` (`.cursor/commands/verify.md`) ít nhất 1 lần trước khi báo cáo hoàn thành cho người dùng.
