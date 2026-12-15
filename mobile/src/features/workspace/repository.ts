import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, ConnectionError } from "@/api/client";
import { authenticatedRequest, useSession } from "@/auth/session";
import { useConnectivity } from "@/core/network";
import { readDraft, removeDraft, saveDraft } from "@/database/storage";
import { offlineRead } from "@/offline/read";

type Options<T> = {
  enabled?: boolean;
  cache?: (data: T) => T;
};

const privateTtl = 8 * 60 * 60 * 1000;

export function useAccountResource<T>(path: string, options: Options<T> = {}) {
  const { scope, status, user } = useSession();
  const project = options.cache;
  const cacheable = !!project && user?.role === "customer";
  const result = useQuery({
    queryKey: ["account", scope, path],
    queryFn: async ({ signal }) => {
      if (!scope) throw new ApiError(401, "ابتدا وارد حساب شوید.");
      const load = () => {
        if (useSession.getState().status !== "verified") throw new ConnectionError();
        return authenticatedRequest<T>(scope, path, { signal });
      };
      if (cacheable) {
        return offlineRead(scope, path, privateTtl, load,
          () => !signal.aborted && useSession.getState().scope === scope, project);
      }
      return { value: await load(), cached: false, savedAt: Date.now() };
    },
    enabled: !!scope && (status === "verified" || (status === "offline" && cacheable)) && options.enabled !== false,
    networkMode: "always",
    refetchOnReconnect: "always",
  });
  if (result.error instanceof ApiError && [401, 403, 404, 410].includes(result.error.status)) {
    return { ...result, data: undefined };
  }
  return result;
}

export function useOnlineAction<T = unknown>() {
  const scope = useSession((state) => state.scope);
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: ({ path, method, body }: {
      path: string;
      method?: "POST" | "PATCH" | "DELETE" | "PUT";
      body?: FormData | Record<string, unknown>;
    }) => {
      if (!scope || scope !== useSession.getState().scope) throw new ApiError(401, "ابتدا وارد حساب شوید.");
      if (useSession.getState().status !== "verified" || useConnectivity.getState().available === false) {
        throw new ConnectionError();
      }
      return authenticatedRequest<T>(scope, path, { method: method ?? "POST", body });
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["account", scope] }); },
  });
}

export function readMyDraft<T>(scope: string, resource: string) {
  return readDraft<T>(scope, resource);
}

export function writeMyDraft<T>(scope: string, resource: string, data: T) {
  if (scope !== useSession.getState().scope) throw new ApiError(401, "نشست تغییر کرده است.");
  return saveDraft(scope, resource, data, () => scope === useSession.getState().scope);
}

export function deleteMyDraft(scope: string, resource: string) {
  return removeDraft(scope, resource);
}
