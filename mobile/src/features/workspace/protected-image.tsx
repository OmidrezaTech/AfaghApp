import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { apiOrigin } from "@/api/config";
import { realtimeToken, useSession } from "@/auth/session";
import { Notice } from "@/ui/native";

export function PrivatePreview({ id, orderId, resource, onLoaded, onError }: {
  id: number;
  orderId?: number;
  resource: "receipt" | "vault" | "message";
  onLoaded?: () => void;
  onError?: () => void;
}) {
  const { scope, status } = useSession();
  const [unavailable, setUnavailable] = useState(false);
  const token = scope ? realtimeToken(scope) : null;
  if (!apiOrigin || status !== "verified" || !token) return <Notice message="پیش‌نمایش به نشست آنلاین نیاز دارد." />;
  const path = resource === "receipt" ? "/wallet/charges/" + id : resource === "vault" ? "/vault/" + id
    : "/orders/" + orderId + "/messages/" + id;
  if (unavailable) return <Notice message="فایل در دسترس نیست یا قالب تصویر پشتیبانی نمی‌شود." warning />;
  return <Image source={{ uri: apiOrigin + "/api/mobile/files" + path, headers: { Authorization: "Bearer " + token } }}
    cachePolicy="none" contentFit="contain" style={styles.preview} accessibilityLabel="پیش‌نمایش تصویر"
    onLoad={onLoaded} onError={() => { setUnavailable(true); onError?.(); }} />;
}

const styles = StyleSheet.create({ preview: { width: "100%", height: 230, borderRadius: 12 } });
