// Testa a regra que liga o status do chamado no GLPI ao status de trabalho (lib/status.ts).
// Uso: npx tsx scripts/testar-status.mts
import { emEspera, ehAberto, INFO_STATUS, STATUS_ABERTOS, STATUS_POR_SLUG, statusPeloGlpi } from "../src/lib/status";

let falhas = 0;
function caso(nome: string, ok: boolean) {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"}  ${nome}`);
}

// passou a Pendente (4)
caso("Em fila + chamado passa a Pendente → Aguardando retorno", statusPeloGlpi("a_fazer", 2, 4) === "aguardando");
caso("Em atendimento + chamado passa a Pendente → Aguardando retorno", statusPeloGlpi("em_curso", 2, 4) === "aguardando");
caso("chamado visto pela 1ª vez já Pendente → Aguardando retorno", statusPeloGlpi("a_fazer", null, 4) === "aguardando");
caso("Aguardando usuário não é tocado quando o chamado fica Pendente", statusPeloGlpi("aguardando_usuario", 2, 4) === null);
caso("já estava Pendente e continua: nada muda (respeita o que a pessoa fez)", statusPeloGlpi("a_fazer", 4, 4) === null);
caso("Aguardando retorno + chamado continua Pendente: nada muda", statusPeloGlpi("aguardando", 4, 4) === null);

// saiu de Pendente
caso("Aguardando retorno + chamado sai de Pendente → Em fila", statusPeloGlpi("aguardando", 4, 2) === "a_fazer");
caso("Aguardando usuário + chamado sai de Pendente: não é tocado", statusPeloGlpi("aguardando_usuario", 4, 2) === null);
caso("Em atendimento + chamado sai de Pendente: não é tocado", statusPeloGlpi("em_curso", 4, 2) === null);
caso("Aguardando retorno marcado à mão (chamado nunca foi Pendente): nada muda", statusPeloGlpi("aguardando", 2, 2) === null);

// estados fora do trabalho
caso("cumprida, sugerida e ignorada nunca mudam", (["cumprida", "sugerida", "ignorada"] as const).every((s) => statusPeloGlpi(s, 2, 4) === null && statusPeloGlpi(s, 4, 2) === null));

// definição
caso("os quatro status abertos têm rótulo, ícone e slug únicos", new Set(STATUS_ABERTOS.map((s) => INFO_STATUS[s].slug)).size === 4 && STATUS_ABERTOS.every((s) => INFO_STATUS[s].rotulo && INFO_STATUS[s].icone));
caso("slug leva ao status certo", STATUS_POR_SLUG.retorno === "aguardando" && STATUS_POR_SLUG.usuario === "aguardando_usuario" && STATUS_POR_SLUG.atendimento === "em_curso" && STATUS_POR_SLUG.fila === "a_fazer");
caso("só os dois aguardando são espera", emEspera("aguardando") && emEspera("aguardando_usuario") && !emEspera("a_fazer") && !emEspera("em_curso"));
caso("cumprida/sugerida/ignorada não são abertos", !ehAberto("cumprida") && !ehAberto("sugerida") && !ehAberto("ignorada"));

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
