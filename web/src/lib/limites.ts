import "server-only";
import { spawn } from "node:child_process";
import { sql } from "drizzle-orm";
import { banco, schema } from "@/db";
import type { Provedor } from "@/db/schema";
import { ambienteLimpo } from "./ambiente";

// Limites da assinatura lidos dos PRÓPRIOS CLIs, com o login que eles já têm, sem o Guildboard
// tocar em credencial nenhuma (mesmo método do codenotch, sem a parte de token):
// - Claude: `claude --print --no-session-persistence --strict-mcp-config "/usage"` (texto).
// - Codex: `codex app-server`, JSON-RPC initialize + account/rateLimits/read.
// O que rodou fora do Guildboard (CLI, app, outra máquina) entra, porque o número é da conta.
// Guarda em `limites` como fração (0..1).

type Leitura = { janela: string; utilizacao: number; renovaEm: Date | null };

const g = globalThis as unknown as { __gbLimites?: { em: number; rodando: Promise<void> | null } };
const estado = (g.__gbLimites ??= { em: 0, rodando: null });
const INTERVALO = 90_000;

function rodar(bin: string, args: string[], ms: number, entrada?: (escrever: (s: string) => void, linha: (fn: (l: string) => boolean) => void) => void): Promise<string> {
  return new Promise((resolve) => {
    const p = spawn(bin, args, { windowsHide: true, stdio: ["pipe", "pipe", "ignore"], env: ambienteLimpo() });
    let saida = "";
    let fim = false;
    const acabar = () => {
      if (fim) return;
      fim = true;
      clearTimeout(t);
      p.kill();
      resolve(saida);
    };
    const t = setTimeout(acabar, ms);
    p.on("error", acabar);
    p.on("close", acabar);
    p.stdout.setEncoding("utf8");
    let ouvinte: ((l: string) => boolean) | null = null;
    let resto = "";
    p.stdout.on("data", (d: string) => {
      saida += d;
      if (!ouvinte) return;
      resto += d;
      const linhas = resto.split("\n");
      resto = linhas.pop() ?? "";
      for (const l of linhas) if (ouvinte(l)) return acabar();
    });
    if (entrada) entrada((s) => p.stdin.write(s), (fn) => (ouvinte = fn));
    else p.stdin.end();
  });
}

const MESES: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** "Nov 11, 3pm (America/Sao_Paulo)" / "Nov 17, 12am" / "Nov 11, 3:30pm" → data (horário de Brasília). */
export function dataDoReset(texto: string, agora = new Date()): Date | null {
  const m = /([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(texto);
  if (!m) return null;
  const mes = MESES[m[1].toLowerCase()];
  if (mes === undefined) return null;
  let h = Number(m[3]) % 12;
  if (m[5].toLowerCase() === "pm") h += 12;
  const ano = agora.getUTCFullYear();
  const montar = (a: number) => new Date(`${a}-${String(mes + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}T${String(h).padStart(2, "0")}:${m[4] ?? "00"}:00-03:00`);
  let d = montar(ano);
  if (d.getTime() < agora.getTime() - 32 * 24 * 3600_000) d = montar(ano + 1); // virada do ano
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Linhas do /usage do Claude Code → janelas. */
export function lerUsoDoClaude(texto: string): Leitura[] {
  const out: Leitura[] = [];
  for (const l of texto.split(/\r?\n/)) {
    const m = /^\s*Current (session|week)(?:\s*\(([^)]+)\))?:\s*(\d+(?:\.\d+)?)%\s*used(?:\s*·\s*resets\s+(.+))?/i.exec(l);
    if (!m) continue;
    const janela = m[1].toLowerCase() === "session" ? "5h" : !m[2] || /all models/i.test(m[2]) ? "7d" : `7d ${m[2]}`;
    out.push({ janela, utilizacao: Number(m[3]) / 100, renovaEm: m[4] ? dataDoReset(m[4]) : null });
  }
  return out;
}

async function lerClaude(): Promise<Leitura[]> {
  const texto = await rodar(process.env.CLAUDE_BIN ?? "claude", ["--print", "--no-session-persistence", "--strict-mcp-config", "/usage"], 25_000);
  return lerUsoDoClaude(texto);
}

type JanelaCodex = { usedPercent?: number; windowDurationMins?: number; resetsAt?: number } | null;
export function lerLimitesDoCodex(r: unknown): Leitura[] {
  const o = (r ?? {}) as { rateLimits?: { primary?: JanelaCodex; secondary?: JanelaCodex }; rateLimitsByLimitId?: Record<string, { primary?: JanelaCodex; secondary?: JanelaCodex }> };
  const base = o.rateLimitsByLimitId?.codex ?? o.rateLimits;
  const out: Leitura[] = [];
  for (const w of [base?.primary, base?.secondary]) {
    if (!w || typeof w.usedPercent !== "number") continue;
    const min = w.windowDurationMins ?? 0;
    const janela = min === 300 ? "5h" : min === 10080 ? "7d" : min ? `${Math.round(min / 60)}h` : "?";
    out.push({ janela, utilizacao: Math.min(Math.max(w.usedPercent, 0), 100) / 100, renovaEm: typeof w.resetsAt === "number" ? new Date(w.resetsAt * 1000) : null });
  }
  return out;
}

async function lerCodex(): Promise<Leitura[]> {
  let resultado: unknown = null;
  await rodar(process.env.CODEX_BIN ?? "codex", ["app-server"], 20_000, (escrever, linha) => {
    linha((l) => {
      let o: { id?: number; result?: unknown };
      try {
        o = JSON.parse(l);
      } catch {
        return false;
      }
      if (o.id === 1) {
        escrever(JSON.stringify({ method: "initialized", params: {} }) + "\n");
        escrever(JSON.stringify({ id: 2, method: "account/rateLimits/read" }) + "\n");
      }
      if (o.id === 2) {
        resultado = o.result ?? null;
        return true;
      }
      return false;
    });
    escrever(JSON.stringify({ id: 1, method: "initialize", params: { clientInfo: { name: "guildboard", version: "1" } } }) + "\n");
  });
  return lerLimitesDoCodex(resultado);
}

async function gravar(provedor: Provedor, ls: Leitura[]) {
  if (!ls.length) return;
  const db = await banco();
  for (const l of ls) {
    await db
      .insert(schema.limites)
      .values({ provedor, janela: l.janela, utilizacao: l.utilizacao, renovaEm: l.renovaEm, estado: "lido do CLI" })
      .onConflictDoUpdate({ target: [schema.limites.provedor, schema.limites.janela], set: { utilizacao: l.utilizacao, renovaEm: l.renovaEm, estado: "lido do CLI", atualizadoEm: sql`now()` } });
  }
}

/** Atualiza os limites lendo os dois CLIs (no máximo a cada 90 s). Devolve se começou agora. */
export function atualizarLimites(forcar = false): { atualizando: boolean; espera: Promise<void> } {
  if (process.env.GUILDBOARD_AGENTE_FALSO === "1") return { atualizando: false, espera: Promise.resolve() };
  if (estado.rodando) return { atualizando: true, espera: estado.rodando };
  if (!forcar && Date.now() - estado.em < INTERVALO) return { atualizando: false, espera: Promise.resolve() };
  estado.em = Date.now();
  estado.rodando = Promise.all([
    lerClaude().then((l) => gravar("claude-code", l)).catch(() => {}),
    lerCodex().then((l) => gravar("codex", l)).catch(() => {}),
  ])
    .then(() => {})
    .finally(() => {
      estado.rodando = null;
    });
  return { atualizando: true, espera: estado.rodando };
}
