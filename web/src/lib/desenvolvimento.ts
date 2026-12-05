import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { banco, schema } from "@/db";
import { ETAPAS_DEV, type EtapaDev } from "@/db/schema";
import { BRANCH, ehChaveSecao, normalizarCommits, normalizarRepo } from "./desenvolvimento-dados";
import { obterMissao } from "./missoes";

// Área Desenvolvimento (D-38): entregas técnicas documentadas, separadas da Task.

const { desenvolvimentos: dev } = schema;

export async function listarDesenvolvimentos(guilda: string) {
  const db = await banco();
  return db.select().from(dev).where(eq(dev.guilda, guilda)).orderBy(desc(dev.atualizadoEm));
}

export async function obterDesenvolvimento(guilda: string, id: number) {
  const db = await banco();
  const [d] = await db.select().from(dev).where(and(eq(dev.guilda, guilda), eq(dev.id, id)));
  return d ?? null;
}

/** O desenvolvimento que nasceu desta task, se houver (para não duplicar). */
export async function desenvolvimentoDaMissao(guilda: string, missaoId: number) {
  const db = await banco();
  const [d] = await db.select({ id: dev.id, titulo: dev.titulo, etapa: dev.etapa }).from(dev).where(and(eq(dev.guilda, guilda), eq(dev.missaoId, missaoId)));
  return d ?? null;
}

export async function criarDesenvolvimento(guilda: string, titulo: string, objetivo?: string): Promise<number> {
  const t = titulo.trim().slice(0, 200);
  if (!t) throw new Error("Dê um nome à entrega");
  const db = await banco();
  const secoes: Record<string, string> = {};
  if (objetivo?.trim()) secoes.objetivo = objetivo.trim().slice(0, 20_000);
  const [d] = await db.insert(dev).values({ guilda, titulo: t, secoes }).returning({ id: dev.id });
  return d.id;
}

/** Cria (ou devolve, se já existe) o desenvolvimento originado por uma task, levando o vínculo. */
export async function desenvolvimentoDeTask(guilda: string, missaoId: number): Promise<number> {
  const ja = await desenvolvimentoDaMissao(guilda, missaoId);
  if (ja) return ja.id;
  const achado = await obterMissao(guilda, missaoId);
  if (!achado) throw new Error("Task não encontrada");
  const m = achado.missao;
  const quem = [m.solicitante, m.canal].filter(Boolean).join(", ");
  const origem = [`Task #${m.id}: ${m.titulo}`, quem && `Pedido de ${quem}`, m.procedencia].filter(Boolean).join("\n");
  const db = await banco();
  const [d] = await db
    .insert(dev)
    .values({ guilda, titulo: m.titulo.slice(0, 200), missaoId: m.id, secoes: { origem, ...(achado.resumo?.problema ? { objetivo: achado.resumo.problema } : {}) } })
    .returning({ id: dev.id });
  return d.id;
}

async function alterar(guilda: string, id: number, campos: Partial<typeof dev.$inferInsert>) {
  const db = await banco();
  const r = await db.update(dev).set({ ...campos, atualizadoEm: new Date() }).where(and(eq(dev.guilda, guilda), eq(dev.id, id))).returning({ id: dev.id });
  if (!r.length) throw new Error("Desenvolvimento não encontrado");
}

export async function mudarEtapa(guilda: string, id: number, etapa: EtapaDev) {
  if (!ETAPAS_DEV.includes(etapa)) throw new Error("Etapa inválida");
  await alterar(guilda, id, { etapa, implantadoEm: etapa === "implantado" ? new Date() : null });
}

export async function salvarSecao(guilda: string, id: number, chave: string, texto: string) {
  if (!ehChaveSecao(chave)) throw new Error("Seção inválida");
  const d = await obterDesenvolvimento(guilda, id);
  if (!d) throw new Error("Desenvolvimento não encontrado");
  const secoes = { ...d.secoes };
  const t = texto.trim().slice(0, 20_000);
  if (t) secoes[chave] = t;
  else delete secoes[chave];
  await alterar(guilda, id, { secoes });
}

export async function salvarDados(guilda: string, id: number, v: { titulo: string; impedimento: string }) {
  const titulo = v.titulo.trim().slice(0, 200);
  if (!titulo) throw new Error("Dê um nome à entrega");
  await alterar(guilda, id, { titulo, impedimento: v.impedimento.trim().slice(0, 2000) || null });
}

export async function salvarGithub(guilda: string, id: number, v: { repositorio: string; branch: string; pr: string; commits: string }) {
  const branch = v.branch.trim() || null;
  if (branch && (!BRANCH.test(branch) || branch.includes(".."))) throw new Error("Nome de branch inválido");
  const pr = v.pr.trim().replace(/^#/, "");
  if (pr && !/^\d{1,7}$/.test(pr)) throw new Error("PR é o número (ex.: 12)");
  await alterar(guilda, id, { repositorio: normalizarRepo(v.repositorio), branch, pr: pr ? Number(pr) : null, commits: normalizarCommits(v.commits) });
}

export async function apagarDesenvolvimento(guilda: string, id: number) {
  const db = await banco();
  await db.delete(dev).where(and(eq(dev.guilda, guilda), eq(dev.id, id)));
}
