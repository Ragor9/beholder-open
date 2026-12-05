import "server-only";
import { createReadStream } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Provedor } from "@/db/schema";

// Leitor dos históricos locais do Claude Code e do Codex (D-39). Regras:
// - só olha sessões cuja pasta (cwd) é a de um projeto cadastrado; o resto nem é aberto quando o
//   nome da pasta já diz (Claude) ou é descartado logo na primeira linha (Codex);
// - para a lista, lê só o começo do arquivo; o conteúdo inteiro só quando alguém abre a sessão;
// - nunca lê credenciais nem configuração dos CLIs: só os .jsonl de conversa;
// - o texto das conversas é dado, não instrução: vai para a tela como texto puro.

const raizClaude = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
const raizCodex = () => path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "sessions");

/** Pasta normalizada para comparar (Windows não diferencia maiúsculas nem barras). */
export const normalizar = (p: string) => path.resolve(p).replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
const dentroDe = (pasta: string, raiz: string) => pasta === raiz || pasta.startsWith(`${raiz}/`);
/** Como o Claude Code nomeia a pasta do histórico: todo caractere fora de [A-Za-z0-9] vira "-". */
const nomeClaude = (pasta: string) => path.resolve(pasta).replace(/[^A-Za-z0-9]/g, "-").toLowerCase();

export type SessaoNoDisco = {
  provedor: Provedor;
  idExterno: string;
  arquivo: string;
  pasta: string;
  titulo: string;
  inicio: Date | null;
  fim: Date;
  tamanho: number;
};

const LIMITE_DIAS = 90;
const CABECA = 256 * 1024;

async function cabeca(arquivo: string, bytes = CABECA): Promise<string[]> {
  const f = await open(arquivo, "r");
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await f.read(buf, 0, bytes, 0);
    const linhas = buf.subarray(0, bytesRead).toString("utf8").split("\n");
    if (bytesRead === bytes) linhas.pop(); // a última pode estar cortada
    return linhas;
  } finally {
    await f.close();
  }
}

function json(l: string): Record<string, unknown> | null {
  try {
    const o = JSON.parse(l);
    return o && typeof o === "object" ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Texto de uma mensagem de pessoa (string ou blocos), sem os blocos de sistema que os CLIs injetam. */
function textoDePessoa(conteudo: unknown): string | null {
  const partes: string[] = [];
  if (typeof conteudo === "string") partes.push(conteudo);
  else if (Array.isArray(conteudo))
    for (const b of conteudo as Record<string, unknown>[]) if ((b.type === "text" || b.type === "input_text") && typeof b.text === "string") partes.push(b.text);
  const t = partes.join("\n").trim();
  if (!t || /^<[a-z_-]+[\s>]/i.test(t) || t.startsWith("# AGENTS.md") || t.startsWith("Caveat:")) return null;
  return t;
}

const tituloDe = (t: string | null) => (t ? t.replace(/\s+/g, " ").slice(0, 140) : "(sem mensagem)");

async function arquivosRecentes(dir: string, profundidade: number, filtro: (nome: string) => boolean): Promise<string[]> {
  const desde = Date.now() - LIMITE_DIAS * 86_400_000;
  const saida: string[] = [];
  const andar = async (d: string, nivel: number) => {
    let itens;
    try {
      itens = await readdir(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const it of itens) {
      const p = path.join(d, it.name);
      if (it.isDirectory() && nivel < profundidade) await andar(p, nivel + 1);
      else if (it.isFile() && it.name.endsWith(".jsonl") && filtro(it.name)) {
        const s = await stat(p).catch(() => null);
        if (s && s.mtimeMs >= desde) saida.push(p);
      }
    }
  };
  await andar(dir, 0);
  return saida;
}

/**
 * Sessões no disco cujas pastas estão dentro de `pastas` (as dos projetos). `conhecidas` diz o
 * tamanho já indexado de cada arquivo: o que não mudou não é relido.
 */
export async function sessoesNoDisco(pastas: string[], conhecidas: Map<string, number>): Promise<{ novas: SessaoNoDisco[]; inalteradas: Set<string> }> {
  const raizes = [...new Set(pastas.filter(Boolean).map(normalizar))];
  const novas: SessaoNoDisco[] = [];
  const inalteradas = new Set<string>();
  if (!raizes.length) return { novas, inalteradas };

  // Claude: projects/<pasta codificada>/<id>.jsonl — só entra nas pastas que batem com um projeto
  const nomes = raizes.map((r) => nomeClaude(r));
  let dirs: string[] = [];
  try {
    dirs = (await readdir(raizClaude(), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    // sem Claude Code nesta máquina
  }
  const doClaude = dirs.filter((d) => nomes.some((n) => d.toLowerCase() === n || d.toLowerCase().startsWith(`${n}-`)));
  const arquivosClaude = (await Promise.all(doClaude.map((d) => arquivosRecentes(path.join(raizClaude(), d), 0, () => true)))).flat();
  const arquivosCodex = await arquivosRecentes(raizCodex(), 3, (n) => n.startsWith("rollout-"));

  for (const [arquivo, provedor] of [...arquivosClaude.map((a) => [a, "claude-code"] as const), ...arquivosCodex.map((a) => [a, "codex"] as const)]) {
    const s = await stat(arquivo).catch(() => null);
    if (!s) continue;
    if (conhecidas.get(arquivo) === s.size) {
      inalteradas.add(arquivo);
      continue;
    }
    const linhas = await cabeca(arquivo, provedor === "codex" ? 64 * 1024 : CABECA).catch(() => []);
    let id: string | null = null;
    let pasta: string | null = null;
    let inicio: Date | null = null;
    let primeira: string | null = null;
    let tituloProprio: string | null = null;
    for (const l of linhas) {
      const o = json(l);
      if (!o) continue;
      if (provedor === "claude-code") {
        if (!id && typeof o.sessionId === "string") id = o.sessionId;
        if (!pasta && typeof o.cwd === "string") pasta = o.cwd;
        if (!inicio && typeof o.timestamp === "string") inicio = new Date(o.timestamp);
        if (o.type === "custom-title" && typeof o.customTitle === "string") tituloProprio = o.customTitle;
        if (!primeira && o.type === "user" && !o.isSidechain && !o.toolUseResult) primeira = textoDePessoa((o.message as Record<string, unknown> | undefined)?.content);
      } else {
        const p = (o.payload ?? {}) as Record<string, unknown>;
        if (o.type === "session_meta") {
          id = typeof p.id === "string" ? p.id : null;
          pasta = typeof p.cwd === "string" ? p.cwd : null;
          inicio = typeof p.timestamp === "string" ? new Date(p.timestamp) : null;
          // pasta fora dos projetos: descarta sem ler o resto
          if (!pasta || !raizes.some((r) => dentroDe(normalizar(pasta!), r))) break;
        } else if (!primeira && o.type === "response_item" && p.type === "message" && p.role === "user") primeira = textoDePessoa(p.content);
      }
      if (id && pasta && primeira && (provedor === "codex" || tituloProprio)) break;
    }
    if (!id || !pasta || !raizes.some((r) => dentroDe(normalizar(pasta!), r))) continue;
    novas.push({ provedor, idExterno: id, arquivo, pasta, titulo: tituloDe(tituloProprio ?? primeira), inicio: inicio && !Number.isNaN(inicio.getTime()) ? inicio : null, fim: s.mtime, tamanho: s.size });
  }
  return { novas, inalteradas };
}

/** O arquivo ainda está dentro de uma das raízes de histórico? (defesa: o caminho vem do banco) */
export function arquivoPermitido(arquivo: string): boolean {
  const a = normalizar(arquivo);
  return a.endsWith(".jsonl") && (dentroDe(a, normalizar(raizClaude())) || dentroDe(a, normalizar(raizCodex())));
}

export type Fala = { quem: "pessoa" | "ia"; texto: string; quando: string | null };

/** As falas da conversa (só texto de pessoa e de IA; sem ferramentas, raciocínio nem anexos). */
export async function lerConversa(arquivo: string, provedor: Provedor, max = 400): Promise<{ falas: Fala[]; cortada: boolean }> {
  if (!arquivoPermitido(arquivo)) throw new Error("Arquivo fora do histórico dos CLIs");
  const falas: Fala[] = [];
  let resto = "";
  const tratar = (l: string) => {
    const o = json(l);
    if (!o) return;
    const quando = typeof o.timestamp === "string" ? o.timestamp : null;
    if (provedor === "claude-code") {
      if (o.isSidechain) return;
      const msg = o.message as Record<string, unknown> | undefined;
      if (o.type === "user" && !o.toolUseResult) {
        const t = textoDePessoa(msg?.content);
        if (t) falas.push({ quem: "pessoa", texto: t, quando });
      } else if (o.type === "assistant" && Array.isArray(msg?.content)) {
        const t = (msg.content as Record<string, unknown>[]).filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text as string).join("\n").trim();
        if (t) falas.push({ quem: "ia", texto: t, quando });
      }
    } else if (o.type === "response_item") {
      const p = (o.payload ?? {}) as Record<string, unknown>;
      if (p.type !== "message") return;
      if (p.role === "user") {
        const t = textoDePessoa(p.content);
        if (t) falas.push({ quem: "pessoa", texto: t, quando });
      } else if (p.role === "assistant" && Array.isArray(p.content)) {
        const t = (p.content as Record<string, unknown>[]).filter((b) => b.type === "output_text" && typeof b.text === "string").map((b) => b.text as string).join("\n").trim();
        if (t) falas.push({ quem: "ia", texto: t, quando });
      }
    }
  };
  await new Promise<void>((ok, falha) => {
    const fluxo = createReadStream(arquivo, { encoding: "utf8" });
    fluxo.on("data", (pedaco) => {
      resto += pedaco;
      const linhas = resto.split("\n");
      resto = linhas.pop() ?? "";
      for (const l of linhas) tratar(l);
    });
    fluxo.on("end", () => {
      if (resto) tratar(resto);
      ok();
    });
    fluxo.on("error", falha);
  });
  // fala gigante (colagem de log) não precisa ir inteira para a tela
  const cortadas = falas.map((f) => (f.texto.length > 6000 ? { ...f, texto: `${f.texto.slice(0, 6000)}\n… (cortado)` } : f));
  return { falas: cortadas.length > max ? cortadas.slice(-max) : cortadas, cortada: cortadas.length > max };
}
