import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __getrydePrisma?: PrismaClient;
};

function resolveDbUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.DATABASE_POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.STORAGE_URL
  );
}

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.__getrydePrisma) {
    const dbUrl = resolveDbUrl();
    globalForPrisma.__getrydePrisma = new PrismaClient(
      dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
    );
  }
  return globalForPrisma.__getrydePrisma;
}
