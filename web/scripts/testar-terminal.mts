// Testa os terminais de verdade (PowerShell no servidor) contra um servidor de teste.
// Uso: npx tsx scripts/testar-terminal.mts <base> <arquivo-da-sessão>
import { readFileSync } from "node:fs";

const [base = "http://localhost:3200", arquivoSessao = ""] = process.argv.slice(2);
const token = readFileSync(arquivoSessao, "utf8").trim();
const COOKIE = { Cookie: `gb-sessao=${token}` };
const ORIGEM = { Origin: base, ...COOKIE, "Content-Type": "application/json" };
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
const tirarCores = (s: string) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\x1b\][^\x07]*\x07/g, "");

/** Lê a saída do terminal por `ms` ou até achar `procura`. */
async function ler(id: string, procura: string | null, ms = 15_000, desde = 0): Promise<{ texto: string; fim: number | null }> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  let texto = "";
  let fim: number | null = null;
  try {
    const r = await fetch(`${base}/api/terminais/${id}/saida?desde=${desde}`, { headers: COOKIE, signal: ac.signal });
    if (!r.ok || !r.body) return { texto: `HTTP ${r.status}`, fim };
    const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let resto = "";
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      resto += value;
      const blocos = resto.split("\n\n");
      resto = blocos.pop() ?? "";
      for (const b of blocos) {
        const ev = b.split("\n").find((l) => l.startsWith("event: "))?.slice(7);
        const d = b.split("\n").find((l) => l.startsWith("data: "));
        if (!d) continue;
        const o = JSON.parse(d.slice(6));
        if (ev === "fim") fim = o.codigo;
        else texto += o.dados;
      }
      if ((procura && tirarCores(texto).includes(procura)) || fim !== null) break;
    }
  } catch {}
  clearTimeout(t);
  ac.abort();
  return { texto: tirarCores(texto), fim };
}
const criar = (corpo: Record<string, unknown>, cab: Record<string, string> = ORIGEM) =>
  fetch(`${base}/api/terminais`, { method: "POST", headers: cab, body: JSON.stringify({ guilda: "trabalho", cols: 100, rows: 30, ...corpo }) });
const digitar = (id: string, dados: string) => fetch(`${base}/api/terminais/${id}/entrada`, { method: "POST", headers: ORIGEM, body: JSON.stringify({ dados }) });

await caso("sem sessão não abre terminal", async () => (await criar({}, { Origin: base, "Content-Type": "application/json" })).status === 401);
await caso("abrir exige pedido da própria página", async () => (await criar({}, { ...COOKIE, "Content-Type": "application/json" })).status === 403);

const r = await criar({});
const j = (await r.json()) as { terminal?: { id: string; titulo: string; pasta: string } };
const id = j.terminal?.id ?? "";
await caso("abre um PowerShell na pasta do projeto", async () => r.ok && Boolean(id) && j.terminal!.titulo.startsWith("PowerShell"));
await caso("o que se digita roda e a saída volta", async () => {
  await new Promise((x) => setTimeout(x, 1500));
  await digitar(id, "Write-Output ('gb-' + 'ok')\r");
  return (await ler(id, "gb-ok")).texto.includes("gb-ok");
});
await caso("o shell não herda os segredos do Guildboard", async () => {
  await digitar(id, "Write-Output ('segredos=' + [bool]$env:MCP_TOKEN + [bool]$env:GUILDBOARD_DADOS + ' term=' + $env:TERM)\r");
  const t = (await ler(id, "term=xterm")).texto;
  return t.includes("segredos=FalseFalse term=xterm-256color");
});
await caso("o shell não herda as marcas de uma sessão do Claude Code", async () => {
  await digitar(id, "Write-Output ('marcas=' + [bool]$env:CLAUDECODE + [bool]$env:CLAUDE_CODE_CHILD_SESSION + [bool]$env:CLAUDE_CODE_MESSAGING_TOKEN + ' fim')\r");
  return (await ler(id, "marcas=")).texto.includes("marcas=FalseFalseFalse fim");
});
await caso("reabrir a saída traz o histórico guardado", async () => (await ler(id, "gb-ok", 5000)).texto.includes("gb-ok"));
await caso("pedir a partir de um ponto não repete o que veio antes", async () => {
  const tudo = await fetch(`${base}/api/terminais/${id}`, { headers: COOKIE }).then((x) => x.json() as Promise<{ terminal: { fim: number } }>);
  const t = await ler(id, null, 1500, tudo.terminal.fim);
  return !t.texto.includes("gb-ok");
});
await caso("mudar o tamanho funciona", async () => (await fetch(`${base}/api/terminais/${id}/tamanho`, { method: "POST", headers: ORIGEM, body: JSON.stringify({ cols: 140, rows: 40 }) })).ok);
await caso("entrada vazia é recusada", async () => (await digitar(id, "")).status === 400);
await caso("digitar exige pedido da própria página", async () => (await fetch(`${base}/api/terminais/${id}/entrada`, { method: "POST", headers: { ...COOKIE, "Content-Type": "application/json" }, body: JSON.stringify({ dados: "x" }) })).status === 403);
await caso("lista mostra o terminal aberto", async () => {
  const l = (await (await fetch(`${base}/api/terminais`, { headers: COOKIE })).json()) as { terminais: { id: string }[] };
  return l.terminais.some((t) => t.id === id);
});
await caso("sair do shell avisa o fim", async () => {
  await digitar(id, "exit\r");
  return (await ler(id, null, 8000)).fim !== null;
});
const extras: string[] = [];
await caso("há um limite de terminais abertos", async () => {
  for (let i = 0; i < 6; i++) {
    const x = await criar({});
    if (!x.ok) return false; // os 6 primeiros cabem (o que saiu não conta)
    extras.push(((await x.json()) as { terminal: { id: string } }).terminal.id);
  }
  return (await criar({})).status === 400;
});
await caso("fechar encerra e some", async () => {
  let ok = true;
  for (const e of extras) ok = ok && (await fetch(`${base}/api/terminais/${e}`, { method: "DELETE", headers: ORIGEM })).ok;
  const depois = await digitar(extras[0], "x");
  const saida = await fetch(`${base}/api/terminais/${extras[0]}/saida`, { headers: COOKIE });
  return ok && (depois.status === 410 || depois.status === 404) && saida.status === 404;
});
console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
