// Consolidação do relatório (D-40) e rascunho/fechado, num banco DESCARTÁVEL (dados fictícios):
//   GUILDBOARD_DADOS=<pasta vazia> npx tsx --conditions=react-server scripts/testar-consolidacao.mts
import { eq } from "drizzle-orm";

if (!process.env.GUILDBOARD_DADOS) throw new Error("Defina GUILDBOARD_DADOS com uma pasta vazia: este teste grava no banco");
const { banco, schema } = await import("../src/db/index");
const M = await import("../src/lib/missoes");
const C = await import("../src/lib/cronica");
const D = await import("../src/lib/desenvolvimento");
const { consolidarPeriodo } = await import("../src/lib/consolidacao");
const { quinzenaDe } = await import("../src/lib/periodo");
const { hojeSP } = await import("../src/lib/tempo");

let falhas = 0;
function caso(nome: string, ok: boolean) {
  console.log(`${ok ? "ok   " : "FALHA"}  ${nome}`);
  if (!ok) falhas++;
}
const g = "trabalho";
const p = quinzenaDe(hojeSP());
const db = await banco();

// uma task que virou desenvolvimento implantado, com registro no diário e uma sessão de IA ligada
const task = await M.criarMissao({ guilda: g, titulo: "Boleto por e-mail no cadastro (fictício)", origem: "demanda", rank: "B" } as never);
const devId = await D.desenvolvimentoDeTask(g, task.id);
await D.salvarSecao(g, devId, "resumo", "Envio de boleto por e-mail ativado no cadastro.");
await D.mudarEtapa(g, devId, "implantado");
await C.registrarFeito({ guilda: g, texto: "Ajustado o envio de boleto por e-mail", missaoId: task.id });
const [s] = await db
  .insert(schema.sessoesIa)
  .values({ guilda: g, provedor: "claude-code", idExterno: "teste-1", arquivo: "x.jsonl", pasta: "/tmp", titulo: "Sessão fictícia", fim: new Date() })
  .returning();
const feitoSessao = await C.registrarFeito({ guilda: g, texto: "Sessão: descoberto o parâmetro do envio" });
await db.update(schema.sessoesIa).set({ feitoId: feitoSessao.id }).where(eq(schema.sessoesIa.id, s.id));
await db.insert(schema.vinculosSessaoIa).values({ sessaoId: s.id, tipo: "desenvolvimento", alvoId: devId });
await M.atualizarMissao(g, task.id, { status: "cumprida" });
// um registro avulso e um desenvolvimento impedido, sem task
await C.registrarFeito({ guilda: g, texto: "Orientação avulsa a um usuário" });
const outro = await D.criarDesenvolvimento(g, "Desmembramento de jazigo (fictício)");
await D.salvarDados(g, outro, { titulo: "Desmembramento de jazigo (fictício)", impedimento: "Aguardando regra do jurídico" });

const c = await consolidarPeriodo(g, p);
const daTask = c.entregas.filter((e) => e.chave === `m:${task.id}`);
caso("task + desenvolvimento + registros + sessão viram UMA entrega", daTask.length === 1 && c.entregas.filter((e) => e.chave === `d:${devId}`).length === 0);
caso("a entrega junta os dois registros e a sessão", daTask[0]?.registros === 2 && daTask[0]?.sessoes === 1);
caso("o registro ligado não aparece de novo sozinho", !c.entregas.some((e) => e.tipo === "registro" && e.titulo.includes("boleto")) && !c.entregas.some((e) => e.titulo.startsWith("Sessão:")));
caso("entrega implantada sai finalizada, com o resumo da entrega", daTask[0]?.situacao === "finalizado" && daTask[0]?.resultado[0]?.includes("ativado"));
caso("registro avulso continua", c.entregas.some((e) => e.tipo === "registro" && e.titulo.includes("Orientação")));
caso("desenvolvimento impedido aparece com o impedimento", c.entregas.some((e) => e.chave === `d:${outro}` && e.impedimento?.includes("jurídico") && e.situacao === "em_andamento"));
caso("contagem de implantações e impedimentos", c.contagem.implantados === 1 && c.contagem.impedidas === 1);

// rascunho → fechado → escriba recusado → reaberto
const r = await C.salvarRelatorio({ guilda: g, de: p.de, ate: p.ate, titulo: "Relatório fictício", texto: "corpo" });
caso("escriba grava como rascunho", r.estado === "rascunho");
await C.editarRelatorio(g, r.id, "Relatório fictício", "corpo revisado");
await C.fecharRelatorio(g, r.id, true);
let recusou = false;
try {
  await C.salvarRelatorio({ guilda: g, de: p.de, ate: p.ate, titulo: "x", texto: "y" });
} catch {
  recusou = true;
}
caso("relatório fechado não é sobrescrito", recusou && (await C.obterRelatorio(g, r.id))?.texto === "corpo revisado");
let naoEdita = false;
try {
  await C.editarRelatorio(g, r.id, "x", "y");
} catch {
  naoEdita = true;
}
caso("fechado também não é editado sem reabrir", naoEdita);
await C.fecharRelatorio(g, r.id, false);
caso("reaberto volta a rascunho", (await C.obterRelatorio(g, r.id))?.estado === "rascunho");

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);

