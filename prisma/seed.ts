import { PrismaClient, VehicleCategory } from "@prisma/client";

const prisma = new PrismaClient();

const LEGACY_DEMO_PHONES = ["+919876543210", "+919845012345", "+919999900000"];
const LEGACY_DEMO_EMAILS = ["aarav@example.com", "rajesh.driver@example.com", "admin@getryde.in"];

async function main() {
  console.log("Initializing GETRYDE platform configuration...");

  // 1. Ensure baseline Pricing Rules exist (platform config only)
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

  // 2. Ensure default Platform Commission (15% flat) exists
  const existingCommission = await prisma.platformCommission.findFirst({
    where: { isActive: true },
  });
  if (!existingCommission) {
    await prisma.platformCommission.create({
      data: { percentage: 15, flatFee: 0, isActive: true },
    });
  }

  // 3. Clean up only legacy hardcoded demo identities without affecting real users
  const demoUsers = await prisma.user.findMany({
    where: {
      OR: [
        { phone: { in: LEGACY_DEMO_PHONES } },
        { email: { in: LEGACY_DEMO_EMAILS } },
      ],
    },
    select: { id: true, phone: true },
  });

  if (demoUsers.length > 0) {
    const demoUserIds = demoUsers.map((u) => u.id);
    await prisma.ride.deleteMany({
      where: {
        OR: [{ riderId: { in: demoUserIds } }, { driverId: { in: demoUserIds } }],
      },
    });
    await prisma.payment.deleteMany({
      where: { userId: { in: demoUserIds } },
    });
    await prisma.scheduledRide.deleteMany({
      where: { userId: { in: demoUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: demoUserIds } },
    });
    console.log(`Removed ${demoUsers.length} legacy demo account(s).`);
  }

  console.log("GETRYDE platform initialization complete (zero demo users created).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
