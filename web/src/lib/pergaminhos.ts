import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDeDados } from "./dados";
import { htmlParaTexto } from "./html-texto";

// Pergaminhos: arquivos que o dono manda ao escriba (ata de reunião, PDF, print, planilha).
// Ficam no próprio Beholder, em data/pergaminhos/<guilda>/<id>/, e entram no grimório
// numa estante própria. O vault do Obsidian continua somente leitura: ele tem protocolo
// de auditoria para toda escrita, e quem promove um pergaminho a nota é o dono.
//
//   meta.json      nome, tipo, tamanho, quando chegou
//   original.<ext> o arquivo como veio
//   texto.md       o texto: extraído na chegada (md, txt, csv, docx) ou transcrito pelo escriba (pdf, imagem)

export const ESTANTE = "Anexos do Beholder";
/** Nome antigo da estante (antes do rebranding, D-36): links salvos com ele ainda abrem. */
export const ESTANTE_ANTIGA = "Pergaminhos do Guildboard";
export const LIMITE_BYTES = 15 * 1024 * 1024;

export const TIPOS: Record<string, { mime: string; texto: "direto" | "docx" | "html" | "escriba" }> = {
  md: { mime: "text/markdown; charset=utf-8", texto: "direto" },
  txt: { mime: "text/plain; charset=utf-8", texto: "direto" },
  csv: { mime: "text/csv; charset=utf-8", texto: "direto" },
  html: { mime: "text/html; charset=utf-8", texto: "html" },
  htm: { mime: "text/html; charset=utf-8", texto: "html" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", texto: "docx" },
  pdf: { mime: "application/pdf", texto: "escriba" },
  png: { mime: "image/png", texto: "escriba" },
  jpg: { mime: "image/jpeg", texto: "escriba" },
  jpeg: { mime: "image/jpeg", texto: "escriba" },
  webp: { mime: "image/webp", texto: "escriba" },
};

export type Pergaminho = {
  id: string;
  guilda: string;
  nome: string;
  ext: string;
  tamanho: number;
  enviadoEm: string;
  titulo: string;
  /** já tem texto.md (extraído ou transcrito) */
  temTexto: boolean;
};

const ID = /^\d{8}-\d{6}-[0-9a-f]{6}$/;

export function pastaDosPergaminhos(guilda: string): string {
  return path.join(pastaDeDados(), "pergaminhos", guilda);
}

function pastaDo(guilda: string, id: string): string {
  if (!ID.test(id)) throw new Error("Pergaminho inválido");
  return path.join(pastaDosPergaminhos(guilda), id);
}

function novoId(agora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const d = `${agora.getFullYear()}${p(agora.getMonth() + 1)}${p(agora.getDate())}-${p(agora.getHours())}${p(agora.getMinutes())}${p(agora.getSeconds())}`;
  return `${d}-${randomBytes(3).toString("hex")}`;
}

/** Nome seguro para mostrar e para o título da nota: sem caminho, sem caracteres de controle. */
function limparNome(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? "arquivo";
  return base.replace(/[\u0000-\u001f<>:"|?*]/g, "").trim().slice(0, 120) || "arquivo";
}

export function extensaoDe(nome: string): string {
  return (nome.split(".").pop() ?? "").toLowerCase();
}

async function extrairTexto(arquivo: string, ext: string): Promise<string | null> {
  const tipo = TIPOS[ext]?.texto;
  if (tipo === "direto") return (await readFile(arquivo, "utf8")).replace(/^﻿/, "");
  if (tipo === "html") return htmlParaTexto(await readFile(arquivo, "utf8")) || null;
  if (tipo === "docx") {
    const mammoth = await import("mammoth");
    const r = await mammoth.extractRawText({ path: arquivo });
    return r.value.trim();
  }
  return null;
}

export async function guardarPergaminho(guilda: string, nomeOriginal: string, dados: Buffer): Promise<Pergaminho> {
  const nome = limparNome(nomeOriginal);
  const ext = extensaoDe(nome);
  if (!TIPOS[ext]) throw new Error(`Tipo de arquivo não aceito (.${ext}). Aceitos: ${Object.keys(TIPOS).join(", ")}`);
  if (dados.length === 0) throw new Error("Arquivo vazio");
  if (dados.length > LIMITE_BYTES) throw new Error("Arquivo maior que 15 MB");

  const id = novoId();
  const pasta = pastaDo(guilda, id);
  await mkdir(pasta, { recursive: true });
  const original = path.join(pasta, `original.${ext}`);
  await writeFile(original, dados);

  let texto: string | null = null;
  try {
    texto = await extrairTexto(original, ext);
  } catch {
    texto = null; // docx corrompido etc.: o escriba ainda pode tentar ler o original
  }
  if (texto) await writeFile(path.join(pasta, "texto.md"), texto, "utf8");

  const meta = { id, guilda, nome, ext, tamanho: dados.length, enviadoEm: new Date().toISOString(), titulo: nome.replace(/\.[^.]+$/, "") };
  await writeFile(path.join(pasta, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
  return { ...meta, temTexto: Boolean(texto) };
}

export async function lerPergaminho(guilda: string, id: string): Promise<(Pergaminho & { pasta: string }) | null> {
  try {
    const pasta = pastaDo(guilda, id);
    const meta = JSON.parse(await readFile(path.join(pasta, "meta.json"), "utf8")) as Omit<Pergaminho, "temTexto">;
    const temTexto = await stat(path.join(pasta, "texto.md")).then(() => true, () => false);
    return { ...meta, temTexto, pasta };
  } catch {
    return null;
  }
}

/** Caminho do arquivo que o escriba deve ler: o texto, quando existe; senão o original. */
export function arquivoParaLer(p: Pergaminho & { pasta: string }): string {
  return path.join(p.pasta, p.temTexto ? "texto.md" : `original.${p.ext}`);
}

export async function caminhoDoOriginal(guilda: string, id: string): Promise<{ arquivo: string; p: Pergaminho } | null> {
  const p = await lerPergaminho(guilda, id);
  return p ? { arquivo: path.join(p.pasta, `original.${p.ext}`), p } : null;
}

/** O escriba grava aqui o que leu de um PDF ou imagem (transcrição ou resumo fiel). */
export async function gravarTexto(guilda: string, id: string, texto: string, titulo?: string): Promise<Pergaminho> {
  const p = await lerPergaminho(guilda, id);
  if (!p) throw new Error("Pergaminho não encontrado");
  await writeFile(path.join(p.pasta, "texto.md"), texto.slice(0, 200_000), "utf8");
  const novoTitulo = titulo?.trim() ? limparNome(titulo.trim()) : p.titulo;
  const { pasta, temTexto: _t, ...meta } = p;
  await writeFile(path.join(pasta, "meta.json"), JSON.stringify({ ...meta, titulo: novoTitulo }, null, 2), "utf8");
  return { ...meta, titulo: novoTitulo, temTexto: true };
}

export async function listarPergaminhos(guilda: string): Promise<Pergaminho[]> {
  let ids: string[] = [];
  try {
    ids = (await readdir(pastaDosPergaminhos(guilda))).filter((i) => ID.test(i));
  } catch {
    return [];
  }
  const todos = await Promise.all(ids.map((i) => lerPergaminho(guilda, i)));
  return todos
    .filter((p): p is Pergaminho & { pasta: string } => p !== null)
    .map(({ pasta: _p, ...resto }) => resto)
    .sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm));
}

export async function removerPergaminho(guilda: string, id: string): Promise<void> {
  await rm(pastaDo(guilda, id), { recursive: true, force: true });
}

/** Texto da "nota" do pergaminho no grimório. */
export async function textoDaNota(guilda: string, p: Pergaminho): Promise<string> {
  const cabeca = `> Pergaminho enviado ao escriba em ${new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(p.enviadoEm))} · arquivo **${p.nome}**`;
  if (!p.temTexto) {
    return `${cabeca}\n\nAinda sem texto. No escriba, peça: "transcreve o pergaminho ${p.titulo}".`;
  }
  const texto = await readFile(path.join(pastaDo(guilda, p.id), "texto.md"), "utf8");
  return `${cabeca}\n\n${texto}`;
}
