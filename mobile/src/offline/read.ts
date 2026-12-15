import { ApiError, ConnectionError } from "@/api/client";
import { useConnectivity } from "@/core/network";
import { readSnapshot, removeSnapshot, saveSnapshot, type Snapshot } from "@/database/storage";

export async function offlineRead<T>(
  scope: string,
  resource: string,
  ttl: number,
  load: () => Promise<T>,
  isCurrent: () => boolean = () => true,
  project: (value: T) => T = (value) => value,
): Promise<Snapshot<T>> {
  try {
    if (useConnectivity.getState().available === false) throw new ConnectionError();
    const value = await load();
    const result = { value, savedAt: Date.now(), cached: false };
    if (isCurrent()) await saveSnapshot(scope, resource, { ...result, value: project(value) }, ttl, isCurrent).catch(() => undefined);
    return result;
  } catch (error) {
    if (!isCurrent()) throw error;
    if (error instanceof ApiError && [401, 403, 404, 410].includes(error.status)) {
      await removeSnapshot(scope, resource).catch(() => undefined);
    }
    if (error instanceof ConnectionError || (error instanceof ApiError && error.status >= 500)) {
      const saved = await readSnapshot<T>(scope, resource).catch(() => null);
      if (saved && isCurrent()) return saved;
    }
    throw error;
  }
}
