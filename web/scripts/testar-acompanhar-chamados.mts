import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

delete process.env.DATABASE_URL;
process.env.PGLITE_DIR = "memory://";
process.env.GUILDBOARD_DADOS = mkdtempSync(path.join(tmpdir(), "beholder-teste-"));
process.env.GLPI_URL = "https://glpi.example.invalid";
process.env.GLPI_USER_TOKEN = "ficticio";
process.env.GLPI_GRUPO_TECNICO_ID = "1";
globalThis.fetch = async (input) => {
  const u = new URL(String(input));
  if (u.pathname.endsWith("/initSession")) return Response.json({ session_token: "ficticia" });
  if (u.pathname.endsWith("/getFullSession")) return Response.json({ session: { glpiID: 1 } });
  if (u.pathname.endsWith("/search/Ticket")) return Response.json({ data: [
    { "2": 101, "1": "Exemplo novo", "12": 1 },
    { "2": 102, "1": "Exemplo pendente", "12": 4 },
  ] });
  return Response.json([]);
};

const { acompanharDoPainel } = await import("../src/lib/chamados");
const acompanhar = () => acompanharDoPainel("trabalho", [101, 102, 103]);
const [primeira, repetida] = await Promise.all([acompanhar(), acompanhar()]);
assert.deepEqual(primeira, repetida);
assert.deepEqual(primeira.map(({ numero, status }) => [numero, status]), [[101, "em_curso"], [102, "aguardando"]]);
console.log("ok: destinos, repetição simultânea e chamado que saiu do filtro");
