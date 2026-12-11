import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const TS_NODE = path.resolve("apps/api/node_modules/.bin/ts-node.cmd");
const TEST_PG_PORT = 5439;
const TEST_API_PORT = 4099;
const TEST_DB_URL = `postgresql://postgres:postgres@127.0.0.1:${TEST_PG_PORT}/postgres?sslmode=disable&pgbouncer=true&connection_limit=1`;
const API_BASE = `http://127.0.0.1:${TEST_API_PORT}/api`;
const SCRATCH_DIR = path.resolve("scratch-e2e-pg");

if (fs.existsSync(SCRATCH_DIR)) {
  fs.rmSync(SCRATCH_DIR, { recursive: true, force: true });
}

// Run PGlite in its own child process so synchronous CLI steps never block its event loop
const pgProc = spawn("node", ["scripts/local-pg.mjs"], {
  env: {
    ...process.env,
    PGPORT: String(TEST_PG_PORT),
    PGHOST: "127.0.0.1",
    PGLITE_DATA_DIR: SCRATCH_DIR,
  },
  stdio: ["ignore", "pipe", "pipe"],
});

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("PGlite start timeout")), 20000);
  pgProc.stdout.on("data", (chunk) => {
    const s = chunk.toString();
    process.stdout.write(s);
    if (s.includes("listening on")) {
      clearTimeout(timer);
      resolve();
    }
  });
  pgProc.stderr.on("data", (chunk) => process.stderr.write(chunk));
});

let apiProc;
const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

async function req(method, urlPath, body, token) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json };
}

try {
  // 1. Push schema to fresh Postgres
  execSync("pnpm exec prisma db push --accept-data-loss", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
  });

  // 2. Insert a legacy demo user directly to verify seed cleans demo without touching real users
  await prisma.user.create({
    data: {
      phone: "+919876543210",
      email: "aarav@example.com",
      name: "Aarav Sharma",
      role: "RIDER",
    },
  });
  await prisma.$disconnect();

  execSync(`"${TS_NODE}" prisma/seed.ts`, {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
  });

  const legacyLeft = await prisma.user.findUnique({
    where: { phone: "+919876543210" },
  });
  assert.equal(legacyLeft, null, "Legacy demo user must be removed by seed");
  await prisma.$disconnect();

  // 3. Start compiled NestJS API
  apiProc = spawn("node", ["apps/api/dist/apps/api/src/main.js"], {
    env: {
      ...process.env,
      DATABASE_URL: TEST_DB_URL,
      PORT: String(TEST_API_PORT),
      JWT_SECRET: "e2e-test-secret",
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("API start timeout")), 20000);
    apiProc.stdout.on("data", (chunk) => {
      const s = chunk.toString();
      if (s.includes("GETRYDE API running")) {
        clearTimeout(timer);
        resolve();
      }
    });
    apiProc.stderr.on("data", (chunk) => {
      process.stderr.write(chunk);
    });
  });

  // 4. Verify initial public nearby drivers count is 0 (honest empty state)
  const initialNearby = await req("GET", "/rides/nearby-drivers");
  assert.equal(initialNearby.status, 200);
  assert.equal(initialNearby.json.data.count, 0);

  // 5. Verify unauthenticated access is blocked
  const unauthDash = await req("GET", "/rider/dashboard");
  assert.equal(unauthDash.status, 401);

  // 6. Validate registration & role restrictions
  const adminSelfReg = await req("POST", "/auth/register", {
    name: "Bad Actor",
    phone: "+919000099999",
    password: "password123",
    role: "ADMIN",
  });
  assert.equal(adminSelfReg.status, 403);

  const weakPassReg = await req("POST", "/auth/register", {
    name: "Meera Kapoor",
    phone: "9111111111",
    password: "123",
    role: "RIDER",
  });
  assert.equal(weakPassReg.status, 400);

  // 7. Register Rider A
  const riderAReg = await req("POST", "/auth/register", {
    name: "Meera Kapoor",
    phone: "9111111111",
    email: "meera@test.local",
    password: "Password123!",
    role: "RIDER",
  });
  assert.equal(riderAReg.status, 201);
  const riderA = riderAReg.json.data.user;
  const riderAToken = riderAReg.json.data.accessToken;
  const riderARefresh = riderAReg.json.data.refreshToken;
  assert.equal(riderA.name, "Meera Kapoor");
  assert.equal(riderA.role, "RIDER");

  // Duplicate phone must fail cleanly
  const dupReg = await req("POST", "/auth/register", {
    name: "Clone User",
    phone: "9111111111",
    password: "Password123!",
    role: "RIDER",
  });
  assert.equal(dupReg.status, 409);

  // 8. Verify fresh Rider A account is 100% empty & zeroed
  const riderADash1 = await req("GET", "/rider/dashboard", undefined, riderAToken);
  assert.equal(riderADash1.status, 200);
  assert.equal(riderADash1.json.data.stats.totalTripsTaken, 0);
  assert.equal(riderADash1.json.data.stats.walletBalance, 0);
  assert.equal(riderADash1.json.data.stats.safetyContactsCount, 0);
  assert.equal(riderADash1.json.data.recentRides.length, 0);
  assert.equal(riderADash1.json.data.savedLocations.length, 0);
  assert.equal(riderADash1.json.data.notifications.length, 0);

  const riderAPools = await req("GET", "/pooling/search", undefined, riderAToken);
  assert.equal(riderAPools.status, 200);
  assert.equal(riderAPools.json.data.length, 0);

  // 9. Register Rider B & verify distinct ID + empty account
  const riderBReg = await req("POST", "/auth/register", {
    name: "Kabir Verma",
    phone: "9222222222",
    password: "Password123!",
    role: "RIDER",
  });
  assert.equal(riderBReg.status, 201);
  const riderB = riderBReg.json.data.user;
  const riderBToken = riderBReg.json.data.accessToken;
  assert.notEqual(riderA.id, riderB.id);

  // 10. Register Driver 1 & verify fresh zeroed driver account
  const driver1Reg = await req("POST", "/auth/register", {
    name: "Imran Sheikh",
    phone: "9333333333",
    password: "Password123!",
    role: "DRIVER",
  });
  assert.equal(driver1Reg.status, 201);
  const driver1 = driver1Reg.json.data.user;
  const driver1Token = driver1Reg.json.data.accessToken;
  assert.notEqual(driver1.id, riderA.id);

  const driverDash1 = await req("GET", "/driver/dashboard", undefined, driver1Token);
  assert.equal(driverDash1.status, 200);
  assert.equal(driverDash1.json.data.metrics.todayNetEarnings, 0);
  assert.equal(driverDash1.json.data.metrics.weeklyNetEarnings, 0);
  assert.equal(driverDash1.json.data.profile.totalRides, 0);
  assert.equal(driverDash1.json.data.incomingRequests.length, 0);
  assert.equal(driverDash1.json.data.recentTrips.length, 0);
  assert.equal(driverDash1.json.data.activeVehicle, null);

  // 11. Role separation checks
  assert.equal((await req("GET", "/driver/dashboard", undefined, riderAToken)).status, 403);
  assert.equal((await req("GET", "/rider/dashboard", undefined, driver1Token)).status, 403);
  assert.equal((await req("GET", "/admin/stats", undefined, riderAToken)).status, 403);
  assert.equal(
    (
      await req(
        "POST",
        "/auth/login",
        { identifier: "9111111111", password: "Password123!", role: "DRIVER" }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await req(
        "POST",
        "/auth/login",
        { identifier: "9111111111", password: "WrongPassword!" }
      )
    ).status,
    401
  );

  // 12. Rider A creates saved location, emergency contact, assistant chat, and ride
  const locRes = await req(
    "POST",
    "/rider/saved-locations",
    { label: "Home", address: "12 MG Road" },
    riderAToken
  );
  assert.equal(locRes.status, 201);
  const riderALocId = locRes.json.data.id;

  await req(
    "POST",
    "/rider/emergency-contacts",
    { name: "Sibling", phone: "+919444444444" },
    riderAToken
  );

  const chatHistoryRes = await req(
    "POST",
    "/assistant/chat",
    { query: "Show my last trip details" },
    riderAToken
  );
  assert.equal(chatHistoryRes.status, 201);
  assert.match(chatHistoryRes.json.reply, /have not booked any rides/i);

  const createRideRes = await req(
    "POST",
    "/rides",
    {
      pickupAddress: "Central Metro",
      dropoffAddress: "City Tech Park",
      vehicleCategory: "AUTO",
    },
    riderAToken
  );
  assert.equal(createRideRes.status, 201);
  const rideA = createRideRes.json.data;
  assert.equal(rideA.riderId, riderA.id);
  assert.ok(rideA.startOtp && rideA.startOtp.length === 4);

  // 13. Strict cross-user isolation checks (Rider B cannot see or mutate Rider A's data)
  const riderBRides = await req("GET", "/rider/rides", undefined, riderBToken);
  assert.equal(riderBRides.status, 200);
  assert.equal(riderBRides.json.data.length, 0);

  const riderBCrossRide = await req("GET", `/rides/${rideA.id}`, undefined, riderBToken);
  assert.equal(riderBCrossRide.status, 403);

  const riderBCrossLoc = await req(
    "DELETE",
    `/rider/saved-locations/${riderALocId}`,
    undefined,
    riderBToken
  );
  assert.equal(riderBCrossLoc.status, 403);

  const riderBCrossPay = await req(
    "POST",
    "/payments/create-order",
    { rideId: rideA.id, amount: 100, method: "CASH" },
    riderBToken
  );
  assert.equal(riderBCrossPay.status, 403);

  const riderBAssistant = await req("GET", "/assistant/history", undefined, riderBToken);
  assert.equal(riderBAssistant.json.data.length, 0);

  // 14. Driver 1 vehicle onboarding, going online, accepting, chatting, OTP & completing ride
  const goOnlineEarly = await req(
    "PATCH",
    "/driver/availability",
    { availability: "ONLINE" },
    driver1Token
  );
  assert.equal(goOnlineEarly.status, 400);

  const vehRes = await req(
    "POST",
    "/driver/vehicle",
    {
      category: "AUTO",
      make: "Bajaj",
      model: "RE",
      year: 2024,
      color: "Yellow",
      plateNumber: "DL-01-XY-1001",
    },
    driver1Token
  );
  assert.equal(vehRes.status, 201);

  const goOnlineOk = await req(
    "PATCH",
    "/driver/availability",
    { availability: "ONLINE" },
    driver1Token
  );
  assert.equal(goOnlineOk.status, 200);

  const onlineCount = await req("GET", "/rides/nearby-drivers");
  assert.equal(onlineCount.json.data.count, 1);

  const driverReqs = await req("GET", "/driver/requests", undefined, driver1Token);
  assert.equal(driverReqs.json.data.requests.length, 1);
  assert.equal(driverReqs.json.data.requests[0].id, rideA.id);

  const acceptRes = await req("POST", `/rides/${rideA.id}/accept`, undefined, driver1Token);
  assert.equal(acceptRes.status, 201);
  assert.equal(acceptRes.json.data.driverId, driver1.id);

  // Driver & Rider chat; Rider B blocked
  assert.equal(
    (
      await req(
        "POST",
        `/rides/${rideA.id}/messages`,
        { content: "I am at the gate" },
        driver1Token
      )
    ).status,
    201
  );
  assert.equal(
    (await req("GET", `/rides/${rideA.id}/messages`, undefined, riderBToken)).status,
    403
  );

  // Ride state machine + OTP verification
  assert.equal(
    (
      await req(
        "PATCH",
        `/rides/${rideA.id}/status`,
        { status: "DRIVER_ARRIVING" },
        driver1Token
      )
    ).status,
    200
  );
  assert.equal(
    (
      await req(
        "PATCH",
        `/rides/${rideA.id}/status`,
        { status: "DRIVER_ARRIVED" },
        driver1Token
      )
    ).status,
    200
  );
  assert.equal(
    (
      await req(
        "PATCH",
        `/rides/${rideA.id}/status`,
        { status: "TRIP_STARTED", otp: "0000" },
        driver1Token
      )
    ).status,
    400
  );
  assert.equal(
    (
      await req(
        "PATCH",
        `/rides/${rideA.id}/status`,
        { status: "TRIP_STARTED", otp: rideA.startOtp },
        driver1Token
      )
    ).status,
    200
  );
  const completeRes = await req(
    "PATCH",
    `/rides/${rideA.id}/status`,
    { status: "TRIP_COMPLETED" },
    driver1Token
  );
  assert.equal(completeRes.status, 200);

  // 15. Verify Driver 1 & Rider A updated records, while Rider B remains untouched
  const driverDashAfter = await req("GET", "/driver/dashboard", undefined, driver1Token);
  assert.equal(driverDashAfter.json.data.profile.totalRides, 1);
  assert.ok(driverDashAfter.json.data.metrics.todayNetEarnings > 0);

  const riderADashAfter = await req("GET", "/rider/dashboard", undefined, riderAToken);
  assert.equal(riderADashAfter.json.data.stats.totalTripsTaken, 1);

  const riderBDashAfter = await req("GET", "/rider/dashboard", undefined, riderBToken);
  assert.equal(riderBDashAfter.json.data.stats.totalTripsTaken, 0);
  assert.equal(riderBDashAfter.json.data.recentRides.length, 0);

  // 16. Logout invalidates refresh token, and fresh login restores existing user's own data
  const logoutRes = await req(
    "POST",
    "/auth/logout",
    { refreshToken: riderARefresh },
    riderAToken
  );
  assert.equal(logoutRes.status, 201);

  const reuseRefresh = await req("POST", "/auth/refresh", {
    refreshToken: riderARefresh,
  });
  assert.equal(reuseRefresh.status, 401);

  const reloginRes = await req("POST", "/auth/login", {
    identifier: "meera@test.local",
    password: "Password123!",
    role: "RIDER",
  });
  assert.equal(reloginRes.status, 201);
  const restoredToken = reloginRes.json.data.accessToken;
  assert.equal(reloginRes.json.data.user.name, "Meera Kapoor");

  const restoredRides = await req("GET", "/rider/rides", undefined, restoredToken);
  assert.equal(restoredRides.json.data.length, 1);
  assert.equal(restoredRides.json.data[0].id, rideA.id);

  // 17. Verify re-running seed preserves registered users (Rider A, Rider B, Driver 1)
  if (apiProc) {
    apiProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
  }
  execSync(`"${TS_NODE}" prisma/seed.ts`, {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
  });
  const preservedCount = await prisma.user.count();
  assert.equal(preservedCount, 3, "Legitimate registered users must survive demo cleanup/seed");

  console.log("ALL 17 E2E AUTH, ISOLATION, RIDER/DRIVER LIFECYCLE & DB TESTS PASSED!");
} finally {
  if (apiProc) apiProc.kill("SIGTERM");
  await prisma.$disconnect();
  if (pgProc) pgProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  if (fs.existsSync(SCRATCH_DIR)) {
    fs.rmSync(SCRATCH_DIR, { recursive: true, force: true });
  }
}
