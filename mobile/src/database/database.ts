import { getRandomBytesAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as SQLite from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import { migrations } from "./migrations";
import * as schema from "./schema";

const keyName = "afagh.offline.key.v1";
const storeOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function open() {
  let key = await SecureStore.getItemAsync(keyName, storeOptions);
  if (!key) {
    key = Array.from(await getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, "0")).join("");
    await SecureStore.setItemAsync(keyName, key, storeOptions);
  }
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("کلید پایگاه داده معتبر نیست.");

  const sqlite = await SQLite.openDatabaseAsync("afagh-offline.db", { useNewConnection: true });
  try {
    const cipher = await sqlite.getFirstAsync<Record<string, string>>("PRAGMA cipher_version;");
    if (!cipher || !Object.values(cipher).some(Boolean)) throw new Error("رمزنگاری ذخیره محلی در این ساخت فعال نیست.");
    await sqlite.execAsync("PRAGMA key = \"x'" + key + "'\";");
    await sqlite.getFirstAsync("SELECT count(*) FROM sqlite_master;");
    await sqlite.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;");
    const result = await sqlite.getFirstAsync<{ user_version: number }>("PRAGMA user_version;");
    const version = result?.user_version ?? 0;
    if (version > migrations.length) throw new Error("پایگاه داده به نسخه جدیدتری از اپ نیاز دارد.");
    await sqlite.withTransactionAsync(async () => {
      for (const migration of migrations) {
        if (migration.version <= version) continue;
        await sqlite.execAsync(migration.sql);
        await sqlite.execAsync("PRAGMA user_version = " + migration.version + ";");
      }
    });
    const orm = drizzle(sqlite, { schema });
    return { sqlite, orm };
  } catch (error) {
    await sqlite.closeAsync();
    throw error;
  }
}

let connection: ReturnType<typeof open> | undefined;

function database() {
  connection ??= open().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

let lastUse = Promise.resolve();

// Native exclusive transactions open a second connection without the SQLCipher key.
// Serialize reads and transactions through the initialized connection instead.
export function withDatabase<T>(task: (handle: Awaited<ReturnType<typeof open>>) => Promise<T>): Promise<T> {
  const operation = lastUse.then(async () => task(await database()));
  lastUse = operation.then(() => undefined, () => undefined);
  return operation;
}
