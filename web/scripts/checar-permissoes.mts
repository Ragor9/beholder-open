// Checagem estática das travas de acesso (roda sem servidor):
//   npx tsx scripts/checar-permissoes.mts
// - toda ação exportada de src/app/acoes.ts chama exigir(...)
// - toda rota em src/app/api chama recusaDaRota(...) em cada método, menos /api/mcp (token) e
//   /api/sessao (porta de entrada, confere a origem)
// - toda página em src/app/[guilda] chama exigirNaPagina(...)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..", "src", "app");
const falhas: string[] = [];
// ações que conferem o acesso por outro caminho, com o motivo
const EXCECOES_ACOES: Record<string, string> = {
  verComoAcao: "confere papelReal === administrador; o cookie só rebaixa",
};

function arquivos(dir: string, nome: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? arquivos(p, nome) : f === nome ? [p] : [];
  });
}

// 1. ações
// no Windows o arquivo pode estar com CRLF (autocrlf); a leitura normaliza para LF
const acoes = readFileSync(path.join(raiz, "acoes.ts"), "utf8").replace(/\r\n/g, "\n");
const blocos = acoes.split(/\nexport async function /).slice(1);
for (const b of blocos) {
  const nome = b.slice(0, b.indexOf("("));
  const corpo = b.slice(0, b.search(/\n}\n/) + 1);
  if (!/await exigir\("[a-z_.]+"\)/.test(corpo) && !EXCECOES_ACOES[nome]) falhas.push(`ação sem exigir(): ${nome}`);
}
console.log(`ações: ${blocos.length} conferidas`);

// 2. rotas
const rotas = arquivos(path.join(raiz, "api"), "route.ts");
for (const r of rotas) {
  const rel = path.relative(raiz, r).split(path.sep).join("/");
  const s = readFileSync(r, "utf8");
  // sessão: entrar, sair, primeiro acesso e troca de senha são a porta de entrada; conferem
  // origem (mesmaOrigem) e, na troca de senha, a sessão
  if (rel.startsWith("api/sessao/")) {
    if (!s.includes("mesmaOrigem(req)")) falhas.push(`${rel}: rota de sessão sem conferir a origem`);
    continue;
  }
  if (rel.startsWith("api/mcp/")) {
    if (!s.includes("MCP_TOKEN")) falhas.push(`${rel}: MCP sem conferência de token`);
    continue;
  }
  const metodos = [...s.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b/g)].length;
  const travas = [...s.matchAll(/await recusaDaRota\("[a-z_.]+"\)/g)].length;
  if (travas < metodos) falhas.push(`${rel}: ${metodos} métodos e só ${travas} recusaDaRota()`);
}
console.log(`rotas: ${rotas.length} conferidas`);

// 3. páginas
const paginas = arquivos(path.join(raiz, "[guilda]"), "page.tsx");
for (const p of paginas) {
  // a tela pode morar ao lado, em tela.tsx (a área de trabalho monta a mesma tela num quadro)
  const tela = path.join(path.dirname(p), "tela.tsx");
  const texto = readFileSync(p, "utf8") + (existsSync(tela) ? readFileSync(tela, "utf8") : "");
  if (!texto.includes("await exigirNaPagina(")) falhas.push(`página sem exigirNaPagina(): ${path.relative(raiz, p)}`);
}
console.log(`páginas: ${paginas.length} conferidas`);

if (falhas.length) {
  console.error("\nFALHAS:\n" + falhas.map((f) => `- ${f}`).join("\n"));
  process.exit(1);
}
console.log("ok: todas as travas no lugar");
