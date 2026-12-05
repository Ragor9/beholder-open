// Simula uma conexão ainda aberta pelo servidor anterior ao seletor de modelos.
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import journal from "../drizzle/meta/_journal.json" with { type: "json" };
import * as schema from "../src/db/schema";
import { banco } from "../src/db";

delete process.env.DATABASE_URL;
const cliente = new PGlite("memory://");
const db = drizzle({ client: cliente, schema });
try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const migracao = journal.entries.find((m) => m.tag === "0021_modelo_escriba")!;
  await cliente.exec("ALTER TABLE sessoes_agente DROP COLUMN modelo");
  await cliente.query("DELETE FROM drizzle.__drizzle_migrations WHERE created_at = $1", [migracao.when]);
  Object.assign(globalThis, { __guildboardDb: { db, pronto: Promise.resolve() } });
  const conexoes = await Promise.all([banco(), banco()]);
  assert.ok(conexoes.every((conexao) => conexao === db));
  await db.select({ modelo: schema.sessoesAgente.modelo }).from(schema.sessoesAgente).limit(1);
  console.log("ok: conexão anterior migrada antes de atender pedidos simultâneos");
} finally {
  await cliente.close();
}
