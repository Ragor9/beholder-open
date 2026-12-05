import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { banco, schema } from "@/db";
import type { Periodo } from "./periodo";
import { STATUS_ABERTOS } from "./status";
import { hojeSP } from "./tempo";

// Crônica: o que foi feito, para lembrar e para o relatório quinzenal.
// Missões cumpridas entram sozinhas; feitos avulsos são registrados pelo dono ou pelo escriba.

const { feitos, missoes, resumos, relatorios } = schema;

const inicio = (dia: string) => new Date(`${dia}T00:00:00-03:00`);
const fim = (dia: string) => new Date(`${dia}T23:59:59.999-03:00`);

export const novoFeitoSchema = z.object({
  guilda: z.string().min(1),
  texto: z.string().trim().min(1, "Escreva o que foi feito").max(1000),
  dia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  situacao: z.enum(["finalizado", "em_andamento"]).default("finalizado"),
  assunto: z.string().trim().max(80).optional().nullable(),
  missaoId: z.number().int().positive().optional().nullable(),
});

export async function registrarFeito(dados: z.input<typeof novoFeitoSchema>) {
  const v = novoFeitoSchema.parse(dados);
  const db = await banco();
  const [f] = await db
    .insert(feitos)
    .values({ ...v, dia: v.dia ?? hojeSP(), assunto: v.assunto || null })
    .returning();
  return f;
}

export async function atualizarFeito(guilda: string, id: number, dados: { situacao?: "finalizado" | "em_andamento"; texto?: string; assunto?: string | null }) {
  const db = await banco();
  const [f] = await db
    .update(feitos)
    .set(dados)
    .where(and(eq(feitos.guilda, guilda), eq(feitos.id, id)))
    .returning();
  if (!f) throw new Error(`Feito ${id} não encontrado`);
  return f;
}

export async function removerFeito(guilda: string, id: number) {
  const db = await banco();
  await db.delete(feitos).where(and(eq(feitos.guilda, guilda), eq(feitos.id, id)));
}

export type EntradaCronica = {
  dia: string;
  tipo: "missao" | "feito";
  id: number;
  texto: string;
  situacao: "finalizado" | "em_andamento";
  assunto: string | null;
  /** missão: de onde veio e o vínculo (chamado), para o relatório */
  procedencia?: string | null;
  vinculo?: string | null;
  origem?: string;
  resumo?: { problema: string; feito: string; falta: string } | null;
};

const diaSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

/** Tudo o que foi feito no período, do mais recente para o mais antigo. */
export async function cronicaDoPeriodo(guilda: string, p: Periodo): Promise<EntradaCronica[]> {
  const db = await banco();
  const [cumpridas, avulsos] = await Promise.all([
    db
      .select({ m: missoes, r: resumos })
      .from(missoes)
      .leftJoin(resumos, eq(resumos.missaoId, missoes.id))
      .where(and(eq(missoes.guilda, guilda), eq(missoes.status, "cumprida"), gte(missoes.cumpridaEm, inicio(p.de)), lte(missoes.cumpridaEm, fim(p.ate)))),
    db
      .select()
      .from(feitos)
      .where(and(eq(feitos.guilda, guilda), gte(feitos.dia, p.de), lte(feitos.dia, p.ate)))
      .orderBy(desc(feitos.dia), desc(feitos.criadoEm)),
  ]);
  const entradas: EntradaCronica[] = [
    ...cumpridas.map(({ m, r }) => ({
      dia: diaSP(m.cumpridaEm!),
      tipo: "missao" as const,
      id: m.id,
      texto: m.titulo,
      situacao: "finalizado" as const,
      assunto: m.area,
      procedencia: m.procedencia,
      vinculo: m.vinculo,
      origem: m.origem,
      resumo: r ? { problema: r.problema, feito: r.feito, falta: r.falta } : null,
    })),
    ...avulsos.map((f) => ({ dia: f.dia, tipo: "feito" as const, id: f.id, texto: f.texto, situacao: f.situacao, assunto: f.assunto })),
  ];
  return entradas.sort((a, b) => b.dia.localeCompare(a.dia) || (a.tipo === b.tipo ? b.id - a.id : a.tipo === "missao" ? -1 : 1));
}

/** Missões ainda abertas que tiveram movimento no período: entram no relatório como "em andamento". */
export async function emAndamentoNoPeriodo(guilda: string, p: Periodo) {
  const db = await banco();
  return db
    .select({ id: missoes.id, titulo: missoes.titulo, status: missoes.status, vinculo: missoes.vinculo, origem: missoes.origem, procedencia: missoes.procedencia, notas: missoes.notas, atualizadaEm: missoes.atualizadaEm })
    .from(missoes)
    .where(
      and(
        eq(missoes.guilda, guilda),
        inArray(missoes.status, [...STATUS_ABERTOS]),
        lte(missoes.criadaEm, fim(p.ate)),
        gte(missoes.atualizadaEm, inicio(p.de)),
      ),
    )
    .orderBy(asc(missoes.atualizadaEm));
}

// ---- relatórios ----

export const relatorioSchema = z.object({
  guilda: z.string().min(1),
  de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  titulo: z.string().trim().min(1).max(200),
  texto: z.string().trim().min(1).max(200_000),
});

/**
 * Grava (ou substitui) o RASCUNHO do relatório do período (D-40). Relatório fechado não é
 * sobrescrito: a pessoa precisa reabrir antes, de propósito.
 */
export async function salvarRelatorio(dados: z.input<typeof relatorioSchema>) {
  const v = relatorioSchema.parse(dados);
  const ja = await relatorioDoPeriodo(v.guilda, { de: v.de, ate: v.ate });
  if (ja?.estado === "fechado") throw new Error("O relatório deste período já foi revisado e fechado. Reabra no Diário para refazer.");
  const db = await banco();
  const [r] = await db
    .insert(relatorios)
    .values({ ...v, estado: "rascunho" })
    .onConflictDoUpdate({ target: [relatorios.guilda, relatorios.de, relatorios.ate], set: { titulo: v.titulo, texto: v.texto, estado: "rascunho", fechadoEm: null, atualizadoEm: sql`now()` } })
    .returning();
  return r;
}

/** Revisão da pessoa: edita título e texto do rascunho. */
export async function editarRelatorio(guilda: string, id: number, titulo: string, texto: string) {
  const r = await obterRelatorio(guilda, id);
  if (!r) throw new Error("Relatório não encontrado");
  if (r.estado === "fechado") throw new Error("Reabra o relatório para editar");
  const v = relatorioSchema.parse({ guilda, de: r.de, ate: r.ate, titulo, texto });
  const db = await banco();
  await db.update(relatorios).set({ titulo: v.titulo, texto: v.texto, atualizadoEm: sql`now()` }).where(eq(relatorios.id, id));
}

export async function fecharRelatorio(guilda: string, id: number, fechar: boolean) {
  const r = await obterRelatorio(guilda, id);
  if (!r) throw new Error("Relatório não encontrado");
  const db = await banco();
  await db
    .update(relatorios)
    .set(fechar ? { estado: "fechado", fechadoEm: new Date() } : { estado: "rascunho", fechadoEm: null })
    .where(eq(relatorios.id, id));
}

export async function relatorioDoPeriodo(guilda: string, p: Periodo) {
  const db = await banco();
  const [r] = await db.select().from(relatorios).where(and(eq(relatorios.guilda, guilda), eq(relatorios.de, p.de), eq(relatorios.ate, p.ate)));
  return r ?? null;
}

export async function obterRelatorio(guilda: string, id: number) {
  const db = await banco();
  const [r] = await db.select().from(relatorios).where(and(eq(relatorios.guilda, guilda), eq(relatorios.id, id)));
  return r ?? null;
}

export async function listarRelatorios(guilda: string, limite = 12) {
  const db = await banco();
  return db
    .select({ id: relatorios.id, de: relatorios.de, ate: relatorios.ate, titulo: relatorios.titulo, estado: relatorios.estado, atualizadoEm: relatorios.atualizadoEm })
    .from(relatorios)
    .where(eq(relatorios.guilda, guilda))
    .orderBy(desc(relatorios.de))
    .limit(limite);
}
