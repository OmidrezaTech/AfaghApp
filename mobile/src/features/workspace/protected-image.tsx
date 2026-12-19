import { Image } from "expo-image";
import { EncodingType, StorageAccessFramework } from "expo-file-system/legacy";
import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { apiOrigin } from "@/api/config";
import { authenticatedImage, realtimeToken, useSession } from "@/auth/session";
import { Action, Notice } from "@/ui/native";

export function PrivatePreview({ id, orderId, resource, onLoaded, onError }: {
  id: number;
  orderId?: number;
  resource: "receipt" | "vault" | "message";
  onLoaded?: () => void;
  onError?: () => void;
}) {
  const { scope, status } = useSession();
  const [unavailable, setUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; warning?: boolean }>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), [scope, resource, id, orderId]);
  const token = scope ? realtimeToken(scope) : null;
  const path = "/api/mobile/files" + (resource === "receipt" ? "/wallet/charges/" + id : resource === "vault" ? "/vault/" + id
    : "/orders/" + orderId + "/messages/" + id);
  if (!apiOrigin || !scope || status !== "verified" || !token) return <Notice message="پیش‌نمایش به نشست آنلاین نیاز دارد." />;

  async function saveImage(account: string) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setFeedback(undefined);
    try {
      const directory = await StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!directory.granted || controller.signal.aborted) return;
      const image = await authenticatedImage(account, path, controller.signal);
      if (controller.signal.aborted || !realtimeToken(account)) return;
      const target = await StorageAccessFramework.createFileAsync(directory.directoryUri, `afagh-${resource}-${id}`, image.mimeType);
      try {
        if (controller.signal.aborted || !realtimeToken(account)) throw new Error("نشست تغییر کرده است.");
        await StorageAccessFramework.writeAsStringAsync(target, image.base64, { encoding: EncodingType.Base64 });
      } catch (error) {
        await StorageAccessFramework.deleteAsync(target, { idempotent: true }).catch(() => undefined);
        throw error;
      }
      setFeedback({ message: "تصویر در پوشهٔ انتخابی ذخیره شد." });
    } catch (error) {
      if (!controller.signal.aborted) setFeedback({ message: error instanceof Error ? error.message : "ذخیرهٔ تصویر انجام نشد.", warning: true });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return <>
    {unavailable ? <><Notice message="فایل در دسترس نیست یا قالب تصویر پشتیبانی نمی‌شود." warning />
      <Action label="تلاش دوبارهٔ پیش‌نمایش" variant="secondary" onPress={() => setUnavailable(false)} /></> :
      <Image source={{ uri: apiOrigin + path, headers: { Authorization: "Bearer " + token } }}
        cachePolicy="none" contentFit="contain" style={styles.preview} accessibilityLabel="پیش‌نمایش تصویر"
        onLoad={onLoaded} onError={() => { setUnavailable(true); onError?.(); }} />}
    <Action label="ذخیرهٔ تصویر" variant="secondary" pending={saving} onPress={() => void saveImage(scope)} />
    {feedback ? <Notice {...feedback} /> : null}
  </>;
}

const styles = StyleSheet.create({ preview: { width: "100%", height: 230, borderRadius: 12 } });
