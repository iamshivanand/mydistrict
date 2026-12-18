import { prisma } from "./db";
import { emitToUser } from "./realtime";
import { triggerOutboxNow } from "./notificationWorker";

export type NotifyChannel = "IN_APP" | "WHATSAPP" | "PUSH" | "SMS";

export async function notifyUser(
  userId: string,
  opts: {
    title: string;
    body: string;
    payload?: Record<string, unknown>;
    channels?: NotifyChannel[];
  }
) {
  const channels: NotifyChannel[] = opts.channels ?? ["IN_APP", "PUSH"];
  if (channels.length > 0) {
    await prisma.notification.createMany({
      data: channels.map((channel) => ({
        userId,
        channel,
        title: opts.title,
        body: opts.body,
        payload: (opts.payload ?? {}) as never,
      })),
    });
  }
  emitToUser(userId, "notification", {
    title: opts.title,
    body: opts.body,
    ...(opts.payload ?? {}),
  });
  if (channels.some((c) => c === "PUSH" || c === "WHATSAPP")) {
    triggerOutboxNow();
  }
}
