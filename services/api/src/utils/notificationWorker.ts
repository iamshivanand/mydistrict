import { prisma } from "./db";

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function dispatchWhatsApp(phone: string, body: string): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_ID?.trim();
  if (!token || !phoneId) {
    console.log(`[WhatsApp Outbox (mock)] -> +91${phone}: ${body.slice(0, 100)}`);
    return true;
  }
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: `91${phone}`,
      type: "text",
      text: { body },
    }),
  });
  return res.ok;
}

async function processOutboxBatch() {
  if (running) return;
  running = true;
  try {
    const pending = await prisma.notification.findMany({
      where: { sent: false },
      orderBy: { createdAt: "asc" },
      take: 25,
    });
    if (pending.length === 0) return;

    const userIds = Array.from(new Set(pending.map((n) => n.userId)));
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, phone: true },
    });
    const phoneMap = new Map(users.map((u) => [u.id, u.phone]));

    for (const n of pending) {
      let ok = true;
      const phone = phoneMap.get(n.userId);
      if (n.channel === "WHATSAPP" && phone) {
        ok = await dispatchWhatsApp(phone, n.body).catch(() => false);
      } else if (n.channel === "SMS" && phone) {
        console.log(`[SMS Outbox] -> +91${phone}: ${n.body.slice(0, 100)}`);
      }
      if (ok) {
        await prisma.notification.update({
          where: { id: n.id },
          data: { sent: true },
        });
      }
    }
  } catch (err) {
    console.error("[NotificationWorker] batch error:", err);
  } finally {
    running = false;
  }
}

export function startNotificationWorker() {
  if (timer) return;
  timer = setInterval(() => {
    void processOutboxBatch();
  }, 10_000);
}

export function stopNotificationWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
