import { EventEmitter } from "events";

export type RealtimeEventType =
  | "booking_update"
  | "chat_message"
  | "location_update"
  | "notification"
  | "job_bid"
  | "call_signal";

export interface RealtimePayload {
  type: RealtimeEventType;
  data: unknown;
  at: string;
}

const bus = new EventEmitter();
bus.setMaxListeners(500);

export function emitToUser(userId: string, type: RealtimeEventType, data: unknown) {
  const payload: RealtimePayload = {
    type,
    data,
    at: new Date().toISOString(),
  };
  bus.emit(`user:${userId}`, payload);
}

export function subscribeUser(userId: string, listener: (payload: RealtimePayload) => void): () => void {
  const channel = `user:${userId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}

export function getRealtimeMode(): "REDIS_PUBSUB" | "IN_MEMORY_SSE" {
  return process.env.REDIS_URL ? "REDIS_PUBSUB" : "IN_MEMORY_SSE";
}
