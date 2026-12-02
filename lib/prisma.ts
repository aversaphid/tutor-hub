import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { createClient } from "@libsql/client";

import { getEnv } from "./env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  const tursoUrl = getEnv("TURSO_DATABASE_URL");
  const tursoAuthToken = getEnv("TURSO_AUTH_TOKEN");

  // If Turso credentials are provided, connect via libSQL adapter
  if (tursoUrl && tursoAuthToken) {
    console.log("[Prisma] Connecting to Turso with adapter-libsql...");
    const libsql = createClient({
      url: tursoUrl,
      authToken: tursoAuthToken,
      fetch: async (input: any, init: any) => {
        const maxAttempts = 2;
        let lastErr: any;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          try {
            const reqInput = input instanceof Request ? input.clone() : input;
            const res = await fetch(reqInput, {
              ...init,
              signal: init?.signal ?? AbortSignal.timeout(4500),
              keepalive: false, // Prevents dead TCP socket reuse after serverless isolate sleep/freeze
            });
            if (res.status >= 502 && res.status <= 504 && attempt < maxAttempts - 1) {
              await new Promise((r) => setTimeout(r, 150));
              continue;
            }
            return res;
          } catch (err) {
            lastErr = err;
            if (attempt < maxAttempts - 1) {
              await new Promise((r) => setTimeout(r, 150));
              continue;
            }
          }
        }
        throw lastErr;
      },
    });
    const adapter = new PrismaLibSQL(libsql);
    return new PrismaClient({
      adapter,
      log: getEnv("NODE_ENV") === "development" ? ["warn", "error"] : ["error"],
    });
  }

  console.warn(
    "[Prisma] Warning: TURSO_DATABASE_URL or TURSO_AUTH_TOKEN not detected. Falling back to local SQLite client."
  );

  // Fallback to standard local client (e.g. SQLite via DATABASE_URL)
  return new PrismaClient({
    log: getEnv("NODE_ENV") === "development" ? ["warn", "error"] : ["error"],
  });
}

/**
 * Returns the cached PrismaClient instance or lazily initializes it.
 * This prevents eager database instantiation during cold start / module evaluation,
 * drastically reducing isolate boot time and memory spikes on serverless runtimes.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

/**
 * Transparent proxy that delegates all property/method access to the lazily initialized PrismaClient.
 * This keeps cold starts instant and prevents gateway timeouts on serverless platforms.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, _receiver) {
    const client = getPrisma();
    const value = Reflect.get(client, prop, client);
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});
export default prisma;

