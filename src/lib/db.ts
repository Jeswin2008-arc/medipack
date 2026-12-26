import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { SCHEMA_SQL } from "./schema";
import { seedDemoData, seedDemoFiles } from "./seed";
import type { Settings } from "./types";

export interface AppEnv {
  DB: D1Database;
  FILES: R2Bucket;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  [key: string]: unknown;
}

let initPromise: Promise<void> | null = null;
let filesSeeded = false;

export async function getEnv(): Promise<AppEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as AppEnv;
}

async function ensureDb(env: AppEnv) {
  if (!initPromise) {
    initPromise = (async () => {
      const statements = SCHEMA_SQL.split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);
      await env.DB.batch(statements.map((statement) => env.DB.prepare(statement)));
      const claim = await env.DB.prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('seeded', '1')").run();
      if ((claim.meta.changes ?? 0) === 1) {
        try {
          await seedDemoData(env.DB);
          await env.DB.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_version', '1')").run();
        } catch (error) {
          await env.DB.prepare("DELETE FROM app_meta WHERE key = 'seeded'").run();
          throw error;
        }
      }
      if (!filesSeeded) {
        await seedDemoFiles(env.FILES);
        filesSeeded = true;
      }
    })();
  }
  try {
    await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

export async function getDb(): Promise<D1Database> {
  const env = await getEnv();
  await ensureDb(env);
  return env.DB;
}

export async function getFiles(): Promise<R2Bucket> {
  const env = await getEnv();
  await ensureDb(env);
  return env.FILES;
}

export async function getSettings(db: D1Database): Promise<Settings> {
  const rows = (await db.prepare("SELECT key, value FROM platform_settings").all<{ key: string; value: string }>()).results;
  const settings: Settings = {
    support_phone: "+91 1800 123 4567",
    support_email: "support@medipack.in",
    packaging_fee_per_30_days: "49",
    delivery_fee: "40",
    free_delivery_from_days: "60",
    tablet_rate: "3",
    platform_name: "MediPack",
    support_hours: "Mon–Sat, 8:00 AM – 8:00 PM IST",
    refill_reminder_days: "7",
  };
  for (const row of rows) settings[row.key] = row.value;
  return settings;
}

export async function writeAudit(db: D1Database, actorUserId: string | null, action: string, entityType: string, entityId: string | null, details: string) {
  await db
    .prepare("INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), actorUserId, action, entityType, entityId, details)
    .run();
}

export async function createNotification(db: D1Database, userId: string, title: string, message: string, type: string, link: string | null = null) {
  await db
    .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, ?, 0, ?)")
    .bind(crypto.randomUUID(), userId, title, message, type, link)
    .run();
}
