// Testa a área de trabalho (etapa 8): gravação da organização com revisão, validação e
// montagem dos quadros no servidor. Uso: npx tsx scripts/testar-mesa.mts <base> <arquivo-da-sessão>
import { readFileSync } from "node:fs";

const [base = "http://localhost:3200", arquivoSessao = ""] = process.argv.slice(2);
const token = readFileSync(arquivoSessao, "utf8").trim();
const COOKIE = { Cookie: `gb-sessao=${token}` };
const ORIGEM = { Origin: base, ...COOKIE, "Content-Type": "application/json" };
const G = "trabalho";
let falhas = 0;
async function caso(nome: string, fn: () => Promise<boolean>) {
  let ok = false;
  try {
    ok = await fn();
  } catch (e) {
    console.log(`  erro: ${e instanceof Error ? e.message : e}`);
  }
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"}  ${nome}`);
}

const painel = (id: string, caminho: string) => ({ id, contentComponent: "pagina", tabComponent: "aba", title: id, params: { caminho } });
const dados = (paineis: Record<string, unknown>) => ({
  versao: 1,
  ativo: "principal",
  escritorios: [{ id: "principal", nome: "Principal", fundo: "noite", layout: { grid: { root: {}, width: 800, height: 600, orientation: "HORIZONTAL" }, panels: paineis } }],
});
const gravar = (revisao: number, d: unknown, cab: Record<string, string> = ORIGEM) =>
  fetch(`${base}/api/mesa`, { method: "PUT", headers: cab, body: JSON.stringify({ guilda: G, revisao, dados: d }) });

await caso("sem sessão não lê a mesa", async () => (await fetch(`${base}/api/mesa?guilda=${G}`)).status === 401);
await caso("mesa nova começa na revisão 0", async () => {
  const j = (await (await fetch(`${base}/api/mesa?guilda=${G}`, { headers: COOKIE })).json()) as { revisao: number; dados: unknown };
  return j.revisao === 0 && j.dados === null;
});
await caso("gravar exige pedido da própria página", async () => (await gravar(0, dados({}), { ...COOKIE, "Content-Type": "application/json" })).status === 403);
await caso("guilda desconhecida é recusada", async () => (await fetch(`${base}/api/mesa`, { method: "PUT", headers: ORIGEM, body: JSON.stringify({ guilda: "x", revisao: 0, dados: dados({}) }) })).status === 400);
await caso("caminho para fora do Guildboard é recusado", async () => (await gravar(0, dados({ a: painel("a", "//exemplo.com") }))).status === 400);
await caso("caminho com .. é recusado", async () => (await gravar(0, dados({ a: painel("a", "/../entrar") }))).status === 400);
await caso("componente desconhecido é recusado", async () => (await gravar(0, dados({ a: { id: "a", contentComponent: "iframe", params: {} } }))).status === 400);
await caso("terminal com id estranho é recusado", async () => (await gravar(0, dados({ a: { id: "a", contentComponent: "terminal", params: { inicio: "shell", terminalId: "../x" } } }))).status === 400);
await caso("organização grande demais é recusada", async () => {
  const muitos = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`p${i}`, painel(`p${i}`, `/quadro?x=${"a".repeat(60)}`)]));
  return (await gravar(0, dados(muitos))).status === 400;
});

let rev = 0;
await caso("grava a primeira organização (revisão 1)", async () => {
  const r = await gravar(0, dados({ q1: painel("q1", "/quadro?tipo=tarefas"), q2: painel("q2", "/cronica") }));
  rev = ((await r.json()) as { revisao: number }).revisao;
  return r.ok && rev === 1;
});
await caso("gravar de novo com a revisão certa avança", async () => {
  const r = await gravar(rev, dados({ q1: painel("q1", "/quadro?tipo=tarefas"), q2: painel("q2", "/cronica"), q3: painel("q3", "/pessoas") }));
  const j = (await r.json()) as { revisao: number };
  const ok = r.ok && j.revisao === rev + 1;
  rev = j.revisao;
  return ok;
});
await caso("revisão velha dá conflito e devolve a salva", async () => {
  const r = await gravar(1, dados({}));
  const j = (await r.json()) as { atual?: { revisao: number; dados: { escritorios: { layout: { panels: Record<string, unknown> } }[] } } };
  return r.status === 409 && j.atual?.revisao === rev && Object.keys(j.atual.dados.escritorios[0].layout.panels).length === 3;
});
await caso("a mesa monta no servidor os quadros abertos", async () => {
  const html = await (await fetch(`${base}/${G}/mesa`, { headers: COOKIE })).text();
  return html.includes("gb-mesa") && html.includes("Pedidos fora de chamado, reuniões") && html.includes("Relatório da quinzena");
});
await caso("o filtro do quadro vem do caminho salvo", async () => {
  const html = await (await fetch(`${base}/${G}/mesa`, { headers: COOKIE })).text();
  return html.includes("Pedidos fora de chamado, reuniões") && !html.includes("Chamados do GLPI que você aceitou");
});
await caso("a página de sempre continua de pé", async () => (await fetch(`${base}/${G}/quadro`, { headers: COOKIE })).ok);
console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
