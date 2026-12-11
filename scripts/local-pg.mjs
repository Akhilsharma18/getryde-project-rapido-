import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import path from "path";

const dataDir = process.env.PGLITE_DATA_DIR || path.resolve(".pglite-data");
const port = Number(process.env.PGPORT || 5432);
const host = process.env.PGHOST || "127.0.0.1";

const db = await PGlite.create({ dataDir });
const server = new PGLiteSocketServer({ db, port, host });
await server.start();

console.log(`GETRYDE local PostgreSQL (PGlite) listening on ${host}:${port} (data: ${dataDir})`);

const shutdown = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
