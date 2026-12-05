// Regras de projetos e sessões de agente, num banco EM MEMÓRIA (não toca no banco de uso):
//   npx tsx --conditions=react-server scripts/testar-projetos.mts
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const pastaA = mkdtempSync(path.join(tmpdir(), "gb-proj-a-"));
const pastaB = mkdtempSync(path.join(tmpdir(), "gb-proj-b-"));
process.env.PGLITE_DIR = "memory://";
process.env.GUILDBOARD_DADOS = mkdtempSync(path.join(tmpdir(), "gb-dados-"));
// projetos iniciais saem destas variáveis
process.env.GUILDBOARD_ESCRIBA_PASTA_TRABALHO = pastaA;
process.env.GUILDBOARD_VAULT_TRABALHO = pastaB;
delete process.env.GUILDBOARD_ESCRIBA_PASTA_PESSOAL;
delete process.env.GUILDBOARD_VAULT_PESSOAL;

const P = await import("../src/lib/projetos");
let falhas = 0;
async function caso(nome: string, fn: () => Promise<boolean> | boolean) {
  let ok = false;
  try {
    ok = await fn();
  } catch (e) {
    console.log(`  erro: ${e instanceof Error ? e.message : e}`);
  }
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}`);
  if (!ok) falhas++;
}
const lanca = async (fn: () => Promise<unknown>, trecho: string) => {
  try {
    await fn();
    return false;
  } catch (e) {
    return e instanceof Error && e.message.includes(trecho);
  }
};

const iniciais = await P.listarProjetos("trabalho");
await caso("projetos iniciais saem das pastas configuradas", () => iniciais.length === 2 && iniciais[0].nome === "Workspace" && iniciais[0].pasta === path.resolve(pastaA));
await caso("guilda sem pastas configuradas fica sem projeto", async () => (await P.listarProjetos("pessoal")).length === 0);
await caso("pasta relativa é recusada", () => lanca(() => P.criarProjeto("pessoal", { nome: "X", pasta: "relativa" }), "caminho completo"));
await caso("pasta inexistente é recusada", () => lanca(() => P.criarProjeto("pessoal", { nome: "X", pasta: path.join(pastaA, "nao-existe") }), "não existe"));
const novo = await P.criarProjeto("pessoal", { nome: "  Jogo  ", pasta: pastaB, descricao: "" });
await caso("cria projeto com pasta válida", () => novo.nome === "Jogo" && novo.descricao === null && novo.guilda === "pessoal");
await caso("projeto de outra guilda não aparece", async () => (await P.obterProjeto("trabalho", novo.id)) === null);
await caso("arquivar tira da lista ativa e mantém na completa", async () => {
  await P.atualizarProjeto("pessoal", novo.id, { ativo: false });
  return (await P.listarProjetos("pessoal")).length === 0 && (await P.listarProjetos("pessoal", true)).length === 1;
});
await caso("projeto padrão é o primeiro ativo", async () => (await P.projetoPadrao("trabalho"))?.id === iniciais[0].id);

const s1 = await P.criarSessao({ projetoId: iniciais[0].id, titulo: "Primeira", usuarioId: null });
await caso("conversa sem escolha usa o modelo padrão do CLI", () => s1.modelo === null);
await caso("retomar a conversa recupera o modelo escolhido", async () => {
  const sessao = await P.criarSessao({ projetoId: iniciais[1].id, provedor: "codex", modelo: "gpt-6-luna", titulo: "Revisão", usuarioId: null });
  return (await P.obterSessao("trabalho", sessao.id))?.s.modelo === "gpt-6-luna";
});
await caso("conversa nasce no Guildboard, sem id do provedor", () => s1.idExterno === null && s1.provedor === "claude-code");
for (let i = 0; i < 7; i++) await P.criarSessao({ projetoId: iniciais[1].id, titulo: `B${i}`, usuarioId: null, idExterno: `b${i}` });
await caso("barra mostra no máximo 5 sessões por projeto", async () => {
  const r = await P.sessoesRecentes([iniciais[0].id, iniciais[1].id]);
  return r.filter((s) => s.projetoId === iniciais[1].id).length === 5 && r.filter((s) => s.projetoId === iniciais[0].id).length === 1;
});
await caso("sessão de outra guilda não é encontrada", async () => (await P.obterSessao("pessoal", s1.id)) === null && (await P.obterSessao("trabalho", s1.id)) !== null);
await caso("renomear e esquecer sessão", async () => {
  await P.renomearSessao("trabalho", s1.id, "Relatório da quinzena");
  const r = (await P.obterSessao("trabalho", s1.id))?.s.titulo === "Relatório da quinzena";
  await P.esquecerSessao("trabalho", s1.id);
  return r && (await P.obterSessao("trabalho", s1.id)) === null;
});
await caso("outra guilda não renomeia sessão alheia", () => lanca(() => P.renomearSessao("pessoal", 2, "x"), "não encontrada"));
await caso("título vem do pedido, sem o cabeçalho de anexo e curto", () => {
  const t = P.tituloDaMensagem('[O dono anexou um arquivo, já guardado]\n- "ata.pdf" (pergaminho 1)\n\nTira as tarefas desta ata e prega no quadro com a procedência de cada uma');
  return t.startsWith("Tira as tarefas") && t.length <= 60;
});
await caso("barra do visualizador tem projetos e nenhuma conversa", async () => {
  const b = await P.dadosDaBarra("visualizador");
  const vale = b.guildas.find((g) => g.slug === "trabalho")!;
  return vale.projetos.length === 2 && vale.projetos.every((p) => p.sessoes.length === 0);
});
await caso("barra do administrador traz as conversas", async () => {
  const b = await P.dadosDaBarra("administrador");
  return b.guildas.find((g) => g.slug === "trabalho")!.projetos.some((p) => p.sessoes.length === 5);
});

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
