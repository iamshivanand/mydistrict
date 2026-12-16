import { Platform } from "react-native";
import { api, getTokenSync } from "./api";

export async function registerPushToken(token: string) {
  if (!getTokenSync() || !token.trim()) return;
  try {
    await api.post("/auth/push-token", {
      token: token.trim(),
      platform: Platform.OS,
    });
  } catch {
    // ignore background push registration failure
  }
}
