import { prisma } from "../db/prisma.js";

export type TelegramRole = "ADMIN" | "STAFF";

export interface TelegramUserData {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  role: TelegramRole;
  createdAt: Date;
  updatedAt: Date;
}

// Memory cache for quick lookup
const userCache = new Map<string, TelegramUserData>();

function getAdminIdsFromEnv(): Set<string> {
  const raw = process.env.TELEGRAM_ADMIN_IDS || "";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(ids);
}

/**
 * Get or register a Telegram user.
 * - If user ID is in TELEGRAM_ADMIN_IDS, auto-promotes to ADMIN.
 * - If no users exist yet, the first user is auto-promoted to ADMIN.
 * - Otherwise defaults to STAFF.
 */
export async function getOrRegisterTelegramUser(params: {
  telegramId: string | number;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): Promise<TelegramUserData> {
  const telegramIdStr = String(params.telegramId);

  // Check env admin list
  const adminIds = getAdminIdsFromEnv();
  const isEnvAdmin = adminIds.has(telegramIdStr);

  try {
    const existing = (await (prisma as any).$queryRawUnsafe(
      `SELECT * FROM "TelegramUser" WHERE "telegramId" = $1 LIMIT 1`,
      telegramIdStr
    )) as TelegramUserData[];

    if (existing && existing.length > 0) {
      let user = existing[0]!;
      // Auto promote if listed in env
      if (isEnvAdmin && user.role !== "ADMIN") {
        await (prisma as any).$executeRawUnsafe(
          `UPDATE "TelegramUser" SET "role" = 'ADMIN', "username" = $2, "firstName" = $3, "lastName" = $4, "updatedAt" = NOW() WHERE "telegramId" = $1`,
          telegramIdStr,
          params.username ?? user.username,
          params.firstName ?? user.firstName,
          params.lastName ?? user.lastName
        );
        user = { ...user, role: "ADMIN" };
      } else if (params.username || params.firstName) {
        // Update profile info
        await (prisma as any).$executeRawUnsafe(
          `UPDATE "TelegramUser" SET "username" = COALESCE($2, "username"), "firstName" = COALESCE($3, "firstName"), "lastName" = COALESCE($4, "lastName"), "updatedAt" = NOW() WHERE "telegramId" = $1`,
          telegramIdStr,
          params.username ?? null,
          params.firstName ?? null,
          params.lastName ?? null
        );
      }
      userCache.set(telegramIdStr, user);
      return user;
    }

    // Check if this is the very first user
    const countRes = (await (prisma as any).$queryRawUnsafe(
      `SELECT COUNT(*)::text as count FROM "TelegramUser"`
    )) as { count: string }[];
    const isFirstUser = parseInt(countRes[0]?.count || "0", 10) === 0;

    const initialRole: TelegramRole = isEnvAdmin || isFirstUser ? "ADMIN" : "STAFF";

    await (prisma as any).$executeRawUnsafe(
      `INSERT INTO "TelegramUser" ("id", "telegramId", "username", "firstName", "lastName", "role", "createdAt", "updatedAt")
       VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5::"TelegramRole", NOW(), NOW())`,
      telegramIdStr,
      params.username ?? null,
      params.firstName ?? null,
      params.lastName ?? null,
      initialRole
    );

    const created = (await (prisma as any).$queryRawUnsafe(
      `SELECT * FROM "TelegramUser" WHERE "telegramId" = $1 LIMIT 1`,
      telegramIdStr
    )) as TelegramUserData[];

    const user = created[0]!;
    userCache.set(telegramIdStr, user);
    return user;
  } catch (err) {
    console.error("[telegram-user] Database error, using fallback in-memory:", err);
    const fallbackRole: TelegramRole = isEnvAdmin ? "ADMIN" : "STAFF";
    const fallbackUser: TelegramUserData = {
      id: "fallback-" + telegramIdStr,
      telegramId: telegramIdStr,
      username: params.username ?? null,
      firstName: params.firstName ?? null,
      lastName: params.lastName ?? null,
      role: fallbackRole,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    userCache.set(telegramIdStr, fallbackUser);
    return fallbackUser;
  }
}

export async function isTelegramAdmin(telegramId: string | number): Promise<boolean> {
  const telegramIdStr = String(telegramId);
  const adminIds = getAdminIdsFromEnv();
  if (adminIds.has(telegramIdStr)) return true;

  const user = await getOrRegisterTelegramUser({ telegramId });
  return user.role === "ADMIN";
}

export async function setTelegramUserRole(
  identifier: string,
  newRole: TelegramRole
): Promise<{ success: boolean; message: string; user?: TelegramUserData }> {
  const clean = identifier.replace("@", "").trim();

  try {
    const existing = (await (prisma as any).$queryRawUnsafe(
      `SELECT * FROM "TelegramUser" WHERE "telegramId" = $1 OR LOWER("username") = LOWER($1) LIMIT 1`,
      clean
    )) as TelegramUserData[];

    if (!existing || existing.length === 0) {
      return {
        success: false,
        message: `Không tìm thấy người dùng "${identifier}" trong hệ thống. Người này cần tương tác với Bot trong nhóm ít nhất 1 lần trước khi gán quyền.`,
      };
    }

    const user = existing[0]!;
    await (prisma as any).$executeRawUnsafe(
      `UPDATE "TelegramUser" SET "role" = $2::"TelegramRole", "updatedAt" = NOW() WHERE "telegramId" = $1`,
      user.telegramId,
      newRole
    );

    const updated = { ...user, role: newRole };
    userCache.set(user.telegramId, updated);

    return {
      success: true,
      message: `✅ Đã gán quyền **${newRole}** cho ${user.firstName || user.username || user.telegramId} (@${user.username || "n/a"}).`,
      user: updated,
    };
  } catch (err) {
    return {
      success: false,
      message: `Lỗi khi cập nhật quyền: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function listTelegramUsers(): Promise<TelegramUserData[]> {
  try {
    return (await (prisma as any).$queryRawUnsafe(
      `SELECT * FROM "TelegramUser" ORDER BY "role" ASC, "createdAt" ASC`
    )) as TelegramUserData[];
  } catch {
    return Array.from(userCache.values());
  }
}
