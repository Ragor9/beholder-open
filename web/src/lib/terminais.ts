import "server-only";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import path from "node:path";
import type { IPty } from "node-pty";
import { ambienteLimpo } from "./ambiente";
import { ambienteExtra, arquivoMcpDoTerminal, comandoDoAgente } from "./terminal-mcp";

// Terminais de verdade (PowerShell) no servidor, mostrados no console do escriba (xterm.js).
// Saída: Server-Sent Events com o deslocamento de cada pedaço (reabrir a aba retoma do ponto
// certo, com o histórico guardado). Entrada e tamanho: POST. Tudo no mesmo servidor e na mesma
// trava de sessão do resto do Guildboard; só o administrador (permissão terminal.usar).
//
// O terminal NÃO herda os segredos do Guildboard: as variáveis do .env.local (tokens do MCP,
// GLPI, SMTP, banco) ficam de fora do ambiente do shell.

export type Inicio = "shell" | "claude" | "codex";
export type InfoTerminal = { id: string; titulo: string; pasta: string; inicio: Inicio; criadoEm: string; ativo: boolean; codigoSaida: number | null; fim: number };

type Terminal = InfoTerminal & { pty: IPty | null; buffer: string; inicioBuffer: number; usuarioId: number };

const g = globalThis as unknown as { __gbTerminais?: Map<string, Terminal>; __gbTerminaisEmissor?: EventEmitter; __gbTerminaisN?: number };
const terminais = (g.__gbTerminais ??= new Map());
const emissor = (g.__gbTerminaisEmissor ??= (() => {
  const e = new EventEmitter();
  e.setMaxListeners(100);
  return e;
})());

const MAX_TERMINAIS = () => Math.max(1, Number(process.env.GUILDBOARD_TERMINAIS_MAX) || 6);
const MAX_BUFFER = 400_000; // caracteres guardados por terminal (o resto rola para fora)

/** Variáveis do Guildboard que nunca vão para o shell. */
const SEGREDO = /^(GUILDBOARD_|MCP_|GB_|GLPI|METABASE|SMTP|DATABASE|POSTGRES|PG|AUTH_|NEXT_|__NEXT|NODE_ENV$|VAPID|WEB_PUSH|CLAUDE_CODE_OAUTH_TOKEN$|ANTHROPIC_API_KEY$|OPENAI_API_KEY$)/i;
function ambiente(inicio: Inicio = "shell"): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(ambienteLimpo())) if (v !== undefined && !SEGREDO.test(k)) env[k] = v;
  env.TERM = "xterm-256color";
  env.COLORTERM = "truecolor";
  // só os terminais das IAs levam o token do MCP (para elas falarem com o Guildboard)
  Object.assign(env, ambienteExtra(inicio));
  return env;
}

function shell(): { bin: string; args: string[] } {
  if (process.platform !== "win32") return { bin: process.env.SHELL || "bash", args: ["-l"] };
  const pwsh = ["C:\\Program Files\\PowerShell\\7\\pwsh.exe"].find((p) => existsSync(p));
  return pwsh ? { bin: pwsh, args: ["-NoLogo"] } : { bin: "powershell.exe", args: ["-NoLogo"] };
}

function info(t: Terminal): InfoTerminal {
  return { id: t.id, titulo: t.titulo, pasta: t.pasta, inicio: t.inicio, criadoEm: t.criadoEm, ativo: t.ativo, codigoSaida: t.codigoSaida, fim: t.fim };
}

export function listarTerminais(): InfoTerminal[] {
  return [...terminais.values()].map(info).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}

export function obterTerminal(id: string): InfoTerminal | null {
  const t = terminais.get(id);
  return t ? info(t) : null;
}

export async function criarTerminal(d: { pasta: string; titulo: string; inicio: Inicio; cols: number; rows: number; usuarioId: number; guilda?: string }): Promise<InfoTerminal> {
  // limpa os que já terminaram antes de contar
  for (const [id, t] of terminais) if (!t.ativo) terminais.delete(id);
  if (terminais.size >= MAX_TERMINAIS()) throw new Error(`Já há ${terminais.size} terminais abertos. Feche um antes.`);
  if (!path.isAbsolute(d.pasta) || !existsSync(d.pasta)) throw new Error("A pasta do projeto não existe nesta máquina");
  const { spawn } = await import("node-pty");
  const { bin, args } = shell();
  const n = (g.__gbTerminaisN = (g.__gbTerminaisN ?? 0) + 1);
  const id = `t${Date.now().toString(36)}${n}`;
  const cols = Math.min(Math.max(Math.round(d.cols) || 100, 20), 400);
  const rows = Math.min(Math.max(Math.round(d.rows) || 30, 5), 200);
  const pty = spawn(bin, args, { name: "xterm-256color", cols, rows, cwd: d.pasta, env: ambiente(d.inicio), useConpty: true });
  const t: Terminal = { id, titulo: d.titulo, pasta: d.pasta, inicio: d.inicio, criadoEm: new Date().toISOString(), ativo: true, codigoSaida: null, fim: 0, pty, buffer: "", inicioBuffer: 0, usuarioId: d.usuarioId };
  terminais.set(id, t);
  pty.onData((dados) => {
    const de = t.fim;
    t.buffer += dados;
    t.fim += dados.length;
    if (t.buffer.length > MAX_BUFFER) {
      const corte = t.buffer.length - MAX_BUFFER;
      t.buffer = t.buffer.slice(corte);
      t.inicioBuffer += corte;
    }
    emissor.emit(`t:${id}`, { de, dados });
  });
  pty.onExit(({ exitCode }) => {
    t.ativo = false;
    t.codigoSaida = exitCode;
    t.pty = null;
    emissor.emit(`t:${id}:fim`, exitCode);
  });
  // abrir já com o agente: digita o comando como se fosse o dono
  // (com o MCP do Guildboard ligado quando há token e guilda; senão a IA abre sozinha)
  if (d.inicio !== "shell") {
    const linha = d.guilda && process.env.MCP_TOKEN ? comandoDoAgente(d.inicio, d.guilda, await arquivoMcpDoTerminal()) : d.inicio;
    setTimeout(() => t.pty?.write(`${linha}\r`), 700);
  }
  return info(t);
}

/** O que está guardado a partir de `desde` (ou do começo do histórico, se `desde` já rolou para fora). */
export function saidaDesde(id: string, desde: number): { de: number; dados: string; fim: number } | null {
  const t = terminais.get(id);
  if (!t) return null;
  const de = Math.max(desde, t.inicioBuffer);
  return { de, dados: t.buffer.slice(de - t.inicioBuffer), fim: t.fim };
}

export function assinarTerminal(id: string, fn: (p: { de: number; dados: string }) => void, aoFim: (codigo: number) => void): () => void {
  emissor.on(`t:${id}`, fn);
  emissor.on(`t:${id}:fim`, aoFim);
  return () => {
    emissor.off(`t:${id}`, fn);
    emissor.off(`t:${id}:fim`, aoFim);
  };
}

export function escreverNoTerminal(id: string, dados: string): boolean {
  const t = terminais.get(id);
  if (!t?.pty) return false;
  t.pty.write(dados);
  return true;
}

export function redimensionarTerminal(id: string, cols: number, rows: number): boolean {
  const t = terminais.get(id);
  if (!t?.pty) return false;
  try {
    t.pty.resize(Math.min(Math.max(Math.round(cols), 20), 400), Math.min(Math.max(Math.round(rows), 5), 200));
  } catch {}
  return true;
}

export function fecharTerminal(id: string): boolean {
  const t = terminais.get(id);
  if (!t) return false;
  try {
    t.pty?.kill();
  } catch {}
  terminais.delete(id);
  emissor.emit(`t:${id}:fim`, -1);
  return true;
}
