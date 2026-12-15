import { PrismaClient } from "@prisma/client";
import { withConnectionRetry } from "./db-retry";
import { log } from "./log";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const client = new PrismaClient();
  // Transient connection failures (a Neon compute waking up) are retried briefly instead of failing the request
  // (src/lib/db-retry.ts). Never inside an interactive transaction: the transaction as a whole is the caller's.
  client.$use((params, next) =>
    params.runInTransaction
      ? next(params)
      : withConnectionRetry(() => next(params), params.action, {
          onRetry: ({ attempt, code, delayMs }) => log.warn("db.connection_retry", { attempt, code, delayMs, model: params.model }),
        }),
  );
  return client;
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
