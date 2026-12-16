import { FastifyInstance } from "fastify";
import { verifyAccess, verifyAdmin } from "../utils/jwt";
import { subscribeUser } from "../utils/realtime";

export default async function realtimeRoutes(app: FastifyInstance) {
  app.get("/stream", async (req, reply) => {
    const query = (req.query ?? {}) as { token?: string };
    const authHeader = req.headers.authorization;
    const token =
      (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null) ??
      query.token?.trim() ??
      null;

    if (!token) {
      return reply.code(401).send({ error: "Missing token" });
    }

    let userId: string | null = null;
    try {
      userId = verifyAccess(token).sub;
    } catch {
      try {
        userId = verifyAdmin(token).sub;
      } catch {
        return reply.code(401).send({ error: "Invalid token" });
      }
    }

    const origin = req.headers.origin;
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      ...(origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" } : {}),
    });

    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ userId, ok: true })}\n\n`);

    const unsubscribe = subscribeUser(userId, (payload) => {
      try {
        reply.raw.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`);
      } catch {
        // ignore write to closed socket
      }
    });

    const keepAlive = setInterval(() => {
      try {
        reply.raw.write(`: ping ${Date.now()}\n\n`);
      } catch {
        // ignore
      }
    }, 25_000);

    req.raw.on("close", () => {
      clearInterval(keepAlive);
      unsubscribe();
    });

    return reply;
  });
}
