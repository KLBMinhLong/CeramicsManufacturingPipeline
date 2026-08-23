import { processTelegramUpdate, type TelegramUpdate } from "./telegram-bot.service.js";

let isPolling = false;
let currentOffset = 0;
let abortController: AbortController | null = null;

const TELEGRAM_API_BASE = "https://api.telegram.org/bot";

/**
 * Start Telegram Long-Polling in development mode or when enabled.
 * Uses native fetch with timeout.
 */
export async function startTelegramPolling(): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log("[telegram-polling] No TELEGRAM_BOT_TOKEN found — polling disabled.");
    return;
  }

  if (isPolling) {
    console.log("[telegram-polling] Already running.");
    return;
  }

  isPolling = true;
  abortController = new AbortController();

  console.log("🤖 [telegram-polling] Starting Telegram Long-Polling engine...");

  // Verify bot identity
  try {
    const meRes = await fetch(`${TELEGRAM_API_BASE}${token}/getMe`);
    if (meRes.ok) {
      const meJson = (await meRes.json()) as { ok: boolean; result: { username: string; first_name: string } };
      console.log(`✅ [telegram-bot] Connected as @${meJson.result.username} (${meJson.result.first_name})`);
    } else {
      console.warn(`⚠️ [telegram-bot] Could not verify bot token (${meRes.status})`);
    }
  } catch (err) {
    console.warn(`⚠️ [telegram-bot] getMe error:`, err);
  }

  // Polling loop
  (async () => {
    while (isPolling) {
      try {
        const url = `${TELEGRAM_API_BASE}${token}/getUpdates?offset=${currentOffset}&timeout=25&allowed_updates=["message","callback_query"]`;
        const res = await fetch(url, {
          signal: abortController?.signal,
        });

        if (!res.ok) {
          const errBody = await res.text();
          console.error(`[telegram-polling] getUpdates failed (${res.status}):`, errBody);
          // Backoff before retry
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }

        const data = (await res.json()) as {
          ok: boolean;
          result: TelegramUpdate[];
        };

        if (data.ok && Array.isArray(data.result)) {
          for (const update of data.result) {
            currentOffset = Math.max(currentOffset, update.update_id + 1);
            // Process update asynchronously without blocking loop
            processTelegramUpdate(update).catch((e) => {
              console.error("[telegram-polling] Update processing error:", e);
            });
          }
        }
      } catch (err: any) {
        if (err.name === "AbortError") {
          console.log("[telegram-polling] Aborted.");
          break;
        }
        console.error("[telegram-polling] Network error in polling loop:", err.message);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  })();
}

export function stopTelegramPolling(): void {
  isPolling = false;
  abortController?.abort();
  console.log("[telegram-polling] Stopped.");
}
