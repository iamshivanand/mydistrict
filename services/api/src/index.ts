import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import multipart from "@fastify/multipart";
import fs from "fs";

import authRoutes from "./routes/auth";
import catalogRoutes from "./routes/catalog";
import providerRoutes from "./routes/providers";
import bookingRoutes from "./routes/bookings";
import paymentRoutes from "./routes/payments";
import adminRoutes from "./routes/admin";
import notificationRoutes from "./routes/notifications";
import noticeRoutes from "./routes/notices";
import eventRoutes from "./routes/events";
import disputeRoutes from "./routes/disputes";
import subscriptionRoutes from "./routes/subscriptions";
import flyerRoutes from "./routes/flyers";
import whatsappRoutes from "./routes/whatsapp";
import jobRoutes from "./routes/jobs";
import realtimeRoutes from "./routes/realtime";
import couponRoutes from "./routes/coupons";
import platformConfigRoutes from "./routes/platformConfig";
import carePassRoutes from "./routes/carePass";
import groupPoolRoutes from "./routes/groupPools";
import { verifyFileAccess } from "./utils/fileSigning";
import { verifyAdmin } from "./utils/jwt";
import { formatApiError, logDevError } from "./utils/errors";
import { startNotificationWorker, stopNotificationWorker } from "./utils/notificationWorker";
import { startBookingSlaWorker, stopBookingSlaWorker } from "./utils/bookingSlaWorker";

const app = Fastify({ logger: true, bodyLimit: 2 * 1024 * 1024 });

async function start() {
  await app.register(helmet, { crossOriginResourcePolicy: false });
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean);
  await app.register(cors, {
    origin: allowedOrigins?.length ? allowedOrigins : process.env.NODE_ENV === "production" ? false : true,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
  await app.register(rateLimit, { max: 300, timeWindow: 60_000 });
  await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 8 } });

  // Serve public uploads (event posters, review photos, job photos). KYC files are gated via signed URLs.
  const publicUploadDir = path.join(process.cwd(), "uploads", "public");
  const kycUploadDir = path.join(process.cwd(), "uploads", "kyc");
  fs.mkdirSync(publicUploadDir, { recursive: true });
  fs.mkdirSync(kycUploadDir, { recursive: true });
  await app.register(fastifyStatic, { root: publicUploadDir, prefix: "/uploads/public/" });

  app.get("/api/v1/files/kyc/:filename", async (req, reply) => {
    const { filename } = req.params as { filename: string };
    const { exp, sig } = (req.query ?? {}) as { exp?: string; sig?: string };
    const safeName = path.basename(filename);

    let authorized = verifyFileAccess(safeName, exp, sig);
    if (!authorized) {
      const authHeader = req.headers.authorization;
      const tok = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
      if (tok) {
        try {
          const payload = verifyAdmin(tok);
          if (["ONBOARDING_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(payload.role)) {
            authorized = true;
          }
        } catch {
          // invalid admin token
        }
      }
    }
    if (!authorized) {
      return reply.code(403).send({ error: "Signed URL or staff authorization required for KYC files" });
    }
    const filePath = path.join(kycUploadDir, safeName);
    if (!fs.existsSync(filePath)) {
      return reply.code(404).send({ error: "File not found" });
    }
    const ext = path.extname(safeName).toLowerCase();
    const mime =
      ext === ".pdf" ? "application/pdf" : ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    reply.type(mime);
    return reply.send(fs.createReadStream(filePath));
  });

  app.get("/health", async () => ({
    ok: true,
    service: "mydistrict-api",
    time: new Date().toISOString(),
  }));

  await app.register(authRoutes, { prefix: "/api/v1/auth" });
  await app.register(catalogRoutes, { prefix: "/api/v1/catalog" });
  await app.register(providerRoutes, { prefix: "/api/v1/providers" });
  await app.register(bookingRoutes, { prefix: "/api/v1/bookings" });
  await app.register(paymentRoutes, { prefix: "/api/v1/payments" });
  await app.register(adminRoutes, { prefix: "/api/v1/admin" });
  await app.register(notificationRoutes, { prefix: "/api/v1/notifications" });
  await app.register(noticeRoutes, { prefix: "/api/v1/notices" });
  await app.register(eventRoutes, { prefix: "/api/v1/events" });
  await app.register(disputeRoutes, { prefix: "/api/v1/disputes" });
  await app.register(subscriptionRoutes, { prefix: "/api/v1/subscriptions" });
  await app.register(flyerRoutes, { prefix: "/api/v1/flyers" });
  await app.register(whatsappRoutes, { prefix: "/api/v1/whatsapp" });
  await app.register(jobRoutes, { prefix: "/api/v1/jobs" });
  await app.register(realtimeRoutes, { prefix: "/api/v1/realtime" });
  await app.register(couponRoutes, { prefix: "/api/v1/coupons" });
  await app.register(platformConfigRoutes, { prefix: "/api/v1/platform" });
  await app.register(carePassRoutes, { prefix: "/api/v1/care-pass" });
  await app.register(groupPoolRoutes, { prefix: "/api/v1/group-pools" });

  app.setNotFoundHandler((req, reply) => {
    reply.code(404).send({
      error: "The requested service endpoint was not found.",
      code: "NOT_FOUND",
      path: req.url,
    });
  });

  app.setErrorHandler((err, req, reply) => {
    app.log.error(err);
    const formatted = formatApiError(err);
    logDevError(err, req, formatted);
    reply.code(formatted.status).send({
      error: formatted.error,
      code: formatted.code,
    });
  });

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen({ port, host: "0.0.0.0" });
  startNotificationWorker();
  startBookingSlaWorker();
  console.log(`API listening on :${port}`);

  const shutdown = async () => {
    stopNotificationWorker();
    stopBookingSlaWorker();
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
