# Ceramics Manufacturing Pipeline — Gốm Thủ Đức

Hệ thống điều phối & giám sát quy trình sản xuất gốm: tiếp nhận đơn (AI bóc tách JSON), Kanban 6 công đoạn, cảnh báo Telegram.

> **Trạng thái:** scaffold xong — bước tiếp: `docker compose up -d` → migrate DB → implement AI/Telegram.

## Cấu trúc repo

```
CeramicsManufacturingPipeline/
├── docker-compose.yml
├── backend/          # Express + Prisma + Gemini + Telegram
├── frontend/         # Astro + React islands + Tailwind
├── docs/             # business-spec, architecture, ai-prompts, ui-guidelines
├── AGENTS.md
└── .cursor/commands/verify.md
```

## Tài liệu

| Tài liệu                                      | Mô tả                         |
| ----------------------------------------------- | ------------------------------- |
| [docs/business-spec.md](./docs/business-spec.md) | Nghiệp vụ & yêu cầu MVP     |
| [docs/architecture.md](./docs/architecture.md)   | Kiến trúc, DB, API            |
| [docs/ai-prompts.md](./docs/ai-prompts.md)       | Prompt Gemini & test regression |
| [AGENTS.md](./AGENTS.md)                         | Hướng dẫn build cho AI agent |

## Yêu cầu môi trường

- Node.js 20+
- Docker (Postgres local)
- API keys: `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`

## Chạy local (sau khi scaffold xong)

```bash
# 1. Postgres
docker compose up -d

# 2. Backend
cd backend && npm install && npx prisma migrate dev && npm run dev

# 3. Frontend (terminal khác)
cd frontend && npm install && npm run dev
```

Chi tiết biến môi trường: [docs/architecture.md §9](./docs/architecture.md).
