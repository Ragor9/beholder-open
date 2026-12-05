// Teste da próxima ocorrência dos corvos que se repetem.
// Rodar: npx tsx --conditions=react-server scripts/testar-avisos.mts
import assert from "node:assert/strict";

const { proximaOcorrencia } = await import("../src/lib/repeticao");
const agora = new Date("2026-11-10T21:30:00-03:00");
const iso = (d: Date) => d.toISOString();

// diária às 9h que venceu hoje: próxima é amanhã às 9h
assert.equal(iso(proximaOcorrencia(new Date("2026-11-10T09:00:00-03:00"), "diaria", agora)), "2026-11-11T12:00:00.000Z");
// semanal parada há 3 semanas (servidor desligado): pula as perdidas, não dispara três vezes
assert.equal(iso(proximaOcorrencia(new Date("2026-10-20T09:00:00-03:00"), "semanal", agora)), "2026-11-17T12:00:00.000Z");
// quinzenal
assert.equal(iso(proximaOcorrencia(new Date("2026-11-01T08:00:00-03:00"), "quinzenal", agora)), "2026-11-15T11:00:00.000Z");
// mensal no dia 30: vira 30 do mês seguinte
assert.equal(iso(proximaOcorrencia(new Date("2026-10-30T17:00:00-03:00"), "mensal", agora)), "2026-11-30T20:00:00.000Z");
console.log("repetições: ok");
