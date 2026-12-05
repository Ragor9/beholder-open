import "server-only";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { ESTANTE, ESTANTE_ANTIGA, listarPergaminhos, textoDaNota } from "./pergaminhos";

// Vault do Obsidian de cada guilda, SOMENTE LEITURA.
// Configurado por variável: GUILDBOARD_VAULT_TRABALHO, GUILDBOARD_VAULT_PESSOAL…
// O índice (título, pasta, texto) fica em memória e é refeito a cada 5 minutos.

const IGNORAR = new Set([".obsidian", ".trash", ".git", "node_modules", "_anexos"]);
const VALIDADE_MS = 5 * 60_000;

export function pastaDoVault(guilda: string): string | null {
  const v = process.env[`GUILDBOARD_VAULT_${guilda.toUpperCase().replace(/-/g, "_")}`];
  return v ? path.resolve(v) : null;
}

export type Nota = {
  /** caminho relativo ao vault, com "/" (ex.: "Áreas/Financeiro/….md") */
  caminho: string;
  titulo: string;
  pasta: string;
  texto: string;
  modificadaEm: Date;
  /** id do pergaminho, quando a nota é um arquivo enviado ao escriba (não está no Obsidian) */
  pergaminho?: string;
};

type Indice = { quando: number; notas: Nota[]; porTitulo: Map<string, Nota> };
// No processo há mais de uma cópia deste módulo (páginas e rotas de API são empacotadas à parte):
// o índice fica no globalThis para que "esquecerIndice" valha para todas.
const global = globalThis as unknown as { __gbIndices?: Map<string, Indice> };
const indices = (global.__gbIndices ??= new Map<string, Indice>());

async function varrer(raiz: string, rel = ""): Promise<string[]> {
  const saida: string[] = [];
  for (const e of await readdir(path.join(raiz, rel), { withFileTypes: true })) {
    if (e.name.startsWith(".") || IGNORAR.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) saida.push(...(await varrer(raiz, r)));
    else if (e.isFile() && e.name.toLowerCase().endsWith(".md")) saida.push(r);
  }
  return saida;
}

async function indice(guilda: string): Promise<Indice | null> {
  const raiz = pastaDoVault(guilda);
  if (!raiz) return null;
  const atual = indices.get(guilda);
  if (atual && Date.now() - atual.quando < VALIDADE_MS) return atual;

  const caminhos = await varrer(raiz);
  const notas: Nota[] = await Promise.all(
    caminhos.map(async (c) => {
      const abs = path.join(raiz, c);
      const [texto, s] = await Promise.all([readFile(abs, "utf8"), stat(abs)]);
      const partes = c.split("/");
      return {
        caminho: c,
        titulo: partes[partes.length - 1].replace(/\.md$/i, ""),
        pasta: partes.slice(0, -1).join(" / "),
        texto,
        modificadaEm: s.mtime,
      };
    }),
  );
  // a estante de pergaminhos (arquivos enviados ao escriba) entra junto, como notas à parte
  for (const p of await listarPergaminhos(guilda)) {
    notas.push({ caminho: `${ESTANTE}/${p.id}.md`, titulo: p.titulo, pasta: ESTANTE, texto: await textoDaNota(guilda, p), modificadaEm: new Date(p.enviadoEm), pergaminho: p.id });
  }
  const porTitulo = new Map(notas.map((n) => [n.titulo.toLowerCase(), n]));
  const novo = { quando: Date.now(), notas, porTitulo };
  indices.set(guilda, novo);
  return novo;
}

/** Força a releitura na próxima consulta (um pergaminho chegou ou mudou). */
export function esquecerIndice(guilda: string): void {
  indices.delete(guilda);
}

export async function vaultDisponivel(guilda: string): Promise<boolean> {
  const raiz = pastaDoVault(guilda);
  if (!raiz) return false;
  try {
    return (await stat(raiz)).isDirectory();
  } catch {
    return false;
  }
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type Achado = { caminho: string; titulo: string; pasta: string; trecho: string; modificadaEm: Date };

/**
 * Busca por termos (todos precisam aparecer, sem diferenciar acento e caixa).
 * Título vale mais que corpo; empate vai para a nota mais recente.
 */
export async function buscarNotas(guilda: string, consulta: string, limite = 20): Promise<Achado[]> {
  const ind = await indice(guilda);
  if (!ind) return [];
  const termos = semAcento(consulta)
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!termos.length) return [];

  const pontuadas: { n: Nota; pontos: number; pos: number }[] = [];
  for (const n of ind.notas) {
    const titulo = semAcento(`${n.pasta} ${n.titulo}`);
    const corpo = semAcento(n.texto);
    let pontos = 0;
    let pos = -1;
    let todos = true;
    for (const t of termos) {
      const noTitulo = titulo.includes(t);
      const i = corpo.indexOf(t);
      if (!noTitulo && i < 0) {
        todos = false;
        break;
      }
      pontos += noTitulo ? 10 : 0;
      if (i >= 0) {
        pontos += Math.min(5, corpo.split(t).length - 1);
        if (pos < 0) pos = i;
      }
    }
    if (todos) pontuadas.push({ n, pontos, pos });
  }
  pontuadas.sort((a, b) => b.pontos - a.pontos || b.n.modificadaEm.getTime() - a.n.modificadaEm.getTime());
  return pontuadas.slice(0, limite).map(({ n, pos }) => ({
    caminho: n.caminho,
    titulo: n.titulo,
    pasta: n.pasta,
    trecho: trecho(n.texto, pos),
    modificadaEm: n.modificadaEm,
  }));
}

function trecho(texto: string, pos: number): string {
  const limpo = (s: string) => s.replace(/^---[\s\S]*?---/, "").replace(/[#>*_`|[\]]/g, " ").replace(/\s+/g, " ").trim();
  if (pos < 0) return limpo(texto).slice(0, 180);
  const ini = Math.max(0, pos - 80);
  return `${ini > 0 ? "…" : ""}${limpo(texto.slice(ini, pos + 160))}…`;
}

export async function notasRecentes(guilda: string, limite = 12): Promise<Achado[]> {
  const ind = await indice(guilda);
  if (!ind) return [];
  return [...ind.notas]
    .sort((a, b) => b.modificadaEm.getTime() - a.modificadaEm.getTime())
    .slice(0, limite)
    .map((n) => ({ caminho: n.caminho, titulo: n.titulo, pasta: n.pasta, trecho: trecho(n.texto, -1), modificadaEm: n.modificadaEm }));
}

/** Notas com data no nome ("2026-11-05 — …") dentro do período: o diário das sessões. */
export async function notasDatadas(guilda: string, de: string, ate: string): Promise<{ caminho: string; titulo: string; dia: string }[]> {
  const ind = await indice(guilda);
  if (!ind) return [];
  return ind.notas
    .filter((n) => !n.pergaminho)
    .map((n) => ({ caminho: n.caminho, titulo: n.titulo, dia: n.titulo.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? "" }))
    .filter((n) => n.dia && n.dia >= de && n.dia <= ate)
    .sort((a, b) => a.dia.localeCompare(b.dia));
}

/** Lê uma nota pelo caminho relativo. Recusa qualquer caminho fora do vault. */
export async function lerNota(guilda: string, caminho: string): Promise<Nota | null> {
  const ind = await indice(guilda);
  if (!ind) return null;
  let alvo = caminho.replace(/\\/g, "/").replace(/^\/+/, "");
  // nome antigo da estante (antes do rebranding): links salvos continuam abrindo
  if (alvo.startsWith(`${ESTANTE_ANTIGA}/`)) alvo = `${ESTANTE}/${alvo.slice(ESTANTE_ANTIGA.length + 1)}`;
  return ind.notas.find((n) => n.caminho === alvo) ?? null;
}

/** [[Título]] ou [[Título|rótulo]] → caminho da nota, quando existe. */
export async function resolverLink(guilda: string, alvo: string): Promise<string | null> {
  const ind = await indice(guilda);
  if (!ind) return null;
  const nome = alvo.split("#")[0].split("/").pop()?.trim().toLowerCase() ?? "";
  return ind.porTitulo.get(nome.replace(/\.md$/i, ""))?.caminho ?? null;
}

export type NoGrafo = { id: string; titulo: string; grupo: string; grau: number };
export type Grafo = { nos: NoGrafo[]; arestas: [string, string][] };

const grafos = new Map<string, { quando: number; grafo: Grafo }>();

/** Grupo de cor de uma nota: a primeira pasta (as Áreas descem um nível). */
function grupoDa(caminho: string): string {
  const p = caminho.split("/");
  if (p.length === 1) return "Raiz";
  if (p[0] === "Áreas" && p.length > 2) return p[1];
  return p[0].replace(/^\d+\s*[—-]\s*/, "");
}

/** Grafo do vault inteiro: notas e ligações [[…]] que apontam para notas existentes. */
export async function grafoDoVault(guilda: string): Promise<Grafo> {
  const ind = await indice(guilda);
  if (!ind) return { nos: [], arestas: [] };
  const guardado = grafos.get(guilda);
  if (guardado && guardado.quando === ind.quando) return guardado.grafo;

  const pares = new Set<string>();
  const arestas: [string, string][] = [];
  const grau = new Map<string, number>();
  for (const n of ind.notas) {
    for (const m of n.texto.matchAll(/(?<!!)\[\[([^\]|#]+)/g)) {
      const alvo = ind.porTitulo.get(m[1].split("/").pop()?.trim().toLowerCase().replace(/\.md$/i, "") ?? "");
      if (!alvo || alvo.caminho === n.caminho) continue;
      const chave = [n.caminho, alvo.caminho].sort().join("\u0000");
      if (pares.has(chave)) continue;
      pares.add(chave);
      arestas.push([n.caminho, alvo.caminho]);
      grau.set(n.caminho, (grau.get(n.caminho) ?? 0) + 1);
      grau.set(alvo.caminho, (grau.get(alvo.caminho) ?? 0) + 1);
    }
  }
  const grafo = {
    nos: ind.notas.map((n) => ({ id: n.caminho, titulo: n.titulo, grupo: grupoDa(n.caminho), grau: grau.get(n.caminho) ?? 0 })),
    arestas,
  };
  grafos.set(guilda, { quando: ind.quando, grafo });
  return grafo;
}

/** Grafo local: a nota e as vizinhas (profundidade 1; 2 quando há poucas vizinhas). */
export async function grafoLocal(guilda: string, caminho: string): Promise<Grafo> {
  const g = await grafoDoVault(guilda);
  const viz = (ids: Set<string>) => {
    const s = new Set(ids);
    for (const [a, b] of g.arestas) {
      if (ids.has(a)) s.add(b);
      if (ids.has(b)) s.add(a);
    }
    return s;
  };
  let ids = viz(new Set([caminho]));
  if (ids.size < 6) ids = viz(ids);
  return {
    nos: g.nos.filter((n) => ids.has(n.id)),
    arestas: g.arestas.filter(([a, b]) => ids.has(a) && ids.has(b)),
  };
}

/** Mapa título → caminho, para transformar wikilinks em links na tela. */
export async function mapaDeTitulos(guilda: string): Promise<Record<string, string>> {
  const ind = await indice(guilda);
  if (!ind) return {};
  return Object.fromEntries([...ind.porTitulo.entries()].map(([t, n]) => [t, n.caminho]));
}
