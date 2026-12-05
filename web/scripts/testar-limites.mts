// Testa a leitura dos limites que vêm dos CLIs (texto do /usage do Claude e resposta do app-server do Codex).
// Uso: npx tsx --conditions=react-server scripts/testar-limites.mts
import { dataDoReset, lerLimitesDoCodex, lerUsoDoClaude } from "../src/lib/limites";

let falhas = 0;
const caso = (nome: string, ok: boolean) => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"}  ${nome}`);
};
const agora = new Date("2026-11-11T14:00:00-03:00");
const usoClaude = `You are currently using your subscription to power your Claude Code usage

Current session: 61% used · resets Nov 11, 3pm (America/Sao_Paulo)
Current week (all models): 35% used · resets Nov 17, 12am (America/Sao_Paulo)
Current week (Fable): 0% used · resets Nov 17, 12am (America/Sao_Paulo)

Last 24h · 1078 requests · 23 sessions`;
const c = lerUsoDoClaude(usoClaude);
caso("Claude: três janelas", c.length === 3);
caso("Claude: sessão vira 5h com 0,61", c[0]?.janela === "5h" && c[0].utilizacao === 0.61);
caso("Claude: semana (all models) vira 7d", c[1]?.janela === "7d" && c[1].utilizacao === 0.35);
caso("Claude: semana por modelo fica separada", c[2]?.janela === "7d Fable" && c[2].utilizacao === 0);
caso("reset 3pm em Brasília", dataDoReset("Nov 11, 3pm (America/Sao_Paulo)", agora)?.toISOString() === "2026-11-11T18:00:00.000Z");
caso("reset 12am é meia-noite", dataDoReset("Nov 17, 12am", agora)?.toISOString() === "2026-11-17T03:00:00.000Z");
caso("reset com minutos", dataDoReset("Nov 11, 3:30pm", agora)?.toISOString() === "2026-11-11T18:30:00.000Z");
caso("reset na virada do ano", dataDoReset("Jan 2, 9am", new Date("2026-12-30T12:00:00-03:00"))?.getUTCFullYear() === 2027);
caso("texto sem limites não inventa número", lerUsoDoClaude("Not logged in").length === 0);

const codex = lerLimitesDoCodex({
  rateLimits: { limitId: "codex_bengalfox", primary: { usedPercent: 0, windowDurationMins: 300 } },
  rateLimitsByLimitId: { codex: { primary: { usedPercent: 58, windowDurationMins: 300, resetsAt: 1794411416 }, secondary: { usedPercent: 9, windowDurationMins: 10080, resetsAt: 1794998216 } } },
});
caso("Codex: usa o balde codex, não o Spark", codex.length === 2 && codex[0].janela === "5h" && codex[0].utilizacao === 0.58);
caso("Codex: semana", codex[1]?.janela === "7d" && codex[1].utilizacao === 0.09 && codex[1].renovaEm?.getTime() === 1794998216000);
caso("Codex: resposta vazia não inventa número", lerLimitesDoCodex(null).length === 0);
console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
