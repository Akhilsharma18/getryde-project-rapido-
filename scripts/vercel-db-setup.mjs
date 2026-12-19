import { execSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PrismaClient, VehicleCategory } = require("@prisma/client");

const runtimeDbUrl =
  process.env.DATABASE_URL ||
  process.env.DATABASE_POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.STORAGE_URL;

const ddlDbUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_POSTGRES_URL_NON_POOLING ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.STORAGE_URL_NON_POOLING ||
  runtimeDbUrl;

function isLocalhostUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

async function seedPlatformConfig(dbUrl) {
  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    const categories = [
      {
        vehicleCategory: VehicleCategory.BIKE,
        baseFare: 30,
        perKmRate: 9,
        perMinuteRate: 1.5,
        minimumFare: 40,
        maximumFare: 800,
      },
      {
        vehicleCategory: VehicleCategory.AUTO,
        baseFare: 40,
        perKmRate: 15,
        perMinuteRate: 2.0,
        minimumFare: 60,
        maximumFare: 1500,
      },
      {
        vehicleCategory: VehicleCategory.CAR,
        baseFare: 80,
        perKmRate: 22,
        perMinuteRate: 3.0,
        minimumFare: 120,
        maximumFare: 4000,
      },
    ];

    for (const cat of categories) {
      await prisma.pricingRule.upsert({
        where: { vehicleCategory: cat.vehicleCategory },
        update: {},
        create: cat,
      });
    }

    const existingCommission = await prisma.platformCommission.findFirst({
      where: { isActive: true },
    });
    if (!existingCommission) {
      await prisma.platformCommission.create({
        data: { percentage: 15, flatFee: 0, isActive: true },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  if (!runtimeDbUrl || !ddlDbUrl) {
    console.log("[vercel-db-setup] No database URL configured; skipping schema push.");
    return;
  }

  if (!process.env.VERCEL && !process.env.FORCE_DB_SETUP && isLocalhostUrl(ddlDbUrl)) {
    console.log("[vercel-db-setup] Localhost URL outside Vercel/CI; skipping automatic db push.");
    return;
  }

  console.log("[vercel-db-setup] Ensuring Prisma schema is pushed to Postgres...");
  execSync("pnpm exec prisma db push --skip-generate", {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: ddlDbUrl,
    },
  });

  console.log("[vercel-db-setup] Ensuring baseline PricingRule and PlatformCommission exist...");
  await seedPlatformConfig(runtimeDbUrl);
  console.log("[vercel-db-setup] Database setup complete.");
}

main().catch((err) => {
  console.error("[vercel-db-setup] Failed:", err);
  process.exit(1);
});
