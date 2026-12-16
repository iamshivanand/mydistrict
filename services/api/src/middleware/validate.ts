import { FastifyRequest, FastifyReply } from "fastify";
import { ZodTypeAny } from "zod";

export const validate =
  (schema: ZodTypeAny, src: "body" | "query" | "params" = "body") =>
  async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = schema.safeParse(req[src]);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    }
    (req as unknown as Record<string, unknown>)[src] = parsed.data;
  };
