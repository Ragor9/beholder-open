import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { banco, schema } from "@/db";
import { ORIGENS, RANKS, STATUS, type Missao } from "@/db/schema";
import { STATUS_ABERTOS } from "./status";
import { inicioDoDiaSP } from "./tempo";

// Regras de negócio das missões. As telas (Server Actions) e o escriba (MCP)
// passam por aqui — nenhuma das duas fala direto com o banco.

const { missoes, resumos, corvos, guildas } = schema;

// Texto vazio vira null (apaga o campo); campo ausente fica de fora (não mexe).
const texto = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

const forma = {
  titulo: z.string().trim().min(1, "Dê um nome ao item").max(200),
  rank: z.enum(RANKS),
  origem: z.enum(ORIGENS),
  vinculo: texto(),
  solicitante: texto(),
  area: texto(),
  canal: texto(),
  procedencia: texto(),
  prazo: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Prazo inválido")
    .transform((v) => (v === "" ? null : v)),
  notas: texto(5000),
  triagem: z.boolean(),
};

export const novaMissaoSchema = z.object({
  guilda: z.string().min(1),
  titulo: forma.titulo,
  rank: forma.rank.default("C"),
  origem: forma.origem.default("propria"),
  vinculo: forma.vinculo.optional(),
  solicitante: forma.solicitante.optional(),
  area: forma.area.optional(),
  canal: forma.canal.optional(),
  procedencia: forma.procedencia.optional(),
  prazo: forma.prazo.optional(),
  notas: forma.notas.optional(),
  triagem: forma.triagem.default(false),
});
export type NovaMissao = z.input<typeof novaMissaoSchema>;

/** Atualização parcial: só os campos enviados mudam. */
export const atualizarMissaoSchema = z.object({ ...forma, status: z.enum(STATUS) }).partial();

const ordemRank = sql`case ${missoes.rank} when 'S' then 0 when 'A' then 1 when 'B' then 2 else 3 end`;
const ordemStatus = sql`case ${missoes.status} when 'em_curso' then 0 when 'a_fazer' then 1 when 'aguardando' then 2 when 'aguardando_usuario' then 3 else 4 end`;

export async function listarGuildas() {
  const db = await banco();
  return db.select().from(guildas).orderBy(asc(guildas.ordem));
}

export async function obterGuilda(slug: string) {
  const db = await banco();
  const [g] = await db.select().from(guildas).where(eq(guildas.slug, slug));
  return g ?? null;
}

/** Missões abertas da guilda, na ordem do quadro: em curso, rank, prazo, chegada. */
export async function listarAbertas(guilda: string): Promise<Missao[]> {
  const db = await banco();
  return db
    .select()
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), inArray(missoes.status, [...STATUS_ABERTOS])))
    .orderBy(ordemStatus, ordemRank, sql`${missoes.prazo} asc nulls last`, asc(missoes.criadaEm));
}

/** Chamados do GLPI esperando aceite. */
export async function listarSugeridas(guilda: string): Promise<Missao[]> {
  const db = await banco();
  return db
    .select()
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.status, "sugerida")))
    .orderBy(ordemRank, asc(missoes.criadaEm));
}

/** Vínculos (números de chamado) que a guilda já conhece, em qualquer status. */
export async function vinculosGlpiConhecidos(guilda: string): Promise<Set<string>> {
  const db = await banco();
  const linhas = await db
    .select({ v: missoes.vinculo })
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.origem, "glpi")));
  return new Set(linhas.map((l) => (l.v ?? "").replace(/^#/, "")).filter(Boolean));
}

/** Para rotas que só recebem o id (anexos): a missão, sem filtrar por guilda. */
export async function obterMissaoPorId(id: number): Promise<Missao | null> {
  const db = await banco();
  const [m] = await db.select().from(missoes).where(eq(missoes.id, id));
  return m ?? null;
}

export async function listarCumpridas(guilda: string, limite = 20): Promise<Missao[]> {
  const db = await banco();
  return db
    .select()
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.status, "cumprida")))
    .orderBy(desc(missoes.cumpridaEm))
    .limit(limite);
}

export async function obterMissao(guilda: string, id: number) {
  const db = await banco();
  const [m] = await db
    .select()
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.id, id)));
  if (!m) return null;
  const [r] = await db.select().from(resumos).where(eq(resumos.missaoId, id));
  return { missao: m, resumo: r ?? null };
}

export async function contarCumpridasHoje(guilda: string): Promise<number> {
  const db = await banco();
  const [linha] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(missoes)
    .where(
      and(
        eq(missoes.guilda, guilda),
        eq(missoes.status, "cumprida"),
        gte(missoes.cumpridaEm, inicioDoDiaSP()),
      ),
    );
  return linha?.n ?? 0;
}

export async function criarMissao(dados: NovaMissao): Promise<Missao> {
  const v = novaMissaoSchema.parse(dados);
  if (!(await obterGuilda(v.guilda))) throw new Error(`Guilda desconhecida: ${v.guilda}`);
  const db = await banco();
  const [m] = await db.insert(missoes).values(v).returning();
  return m;
}

/** Captura rápida: texto solto vira missão rank C marcada para triagem do escriba. */
export async function capturar(guilda: string, texto: string): Promise<Missao> {
  return criarMissao({ guilda, titulo: texto, origem: "captura", rank: "C", triagem: true });
}

export async function atualizarMissao(
  guilda: string,
  id: number,
  dados: z.input<typeof atualizarMissaoSchema>,
): Promise<Missao> {
  const v = atualizarMissaoSchema.parse(dados);
  const db = await banco();
  const extra: Partial<Missao> = { atualizadaEm: new Date() };
  if (v.status === "cumprida") extra.cumpridaEm = new Date();
  else if (v.status) extra.cumpridaEm = null;
  // Várias missões podem estar em atendimento ao mesmo tempo (o Salão destaca a primeira da ordem do quadro).
  const [m] = await db
    .update(missoes)
    .set({ ...v, ...extra })
    .where(and(eq(missoes.guilda, guilda), eq(missoes.id, id)))
    .returning();
  if (!m) throw new Error(`Missão ${id} não encontrada na guilda ${guilda}`);
  return m;
}

/** Apaga a missão de vez (o resumo vai junto; corvos ligados a ela ficam soltos). */
export async function apagarMissao(guilda: string, id: number): Promise<{ id: number; titulo: string }> {
  const db = await banco();
  const [m] = await db
    .delete(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.id, id)))
    .returning({ id: missoes.id, titulo: missoes.titulo });
  if (!m) throw new Error(`Missão ${id} não encontrada na guilda ${guilda}`);
  return m;
}

export async function cumprirMissao(guilda: string, id: number) {
  return atualizarMissao(guilda, id, { status: "cumprida" });
}

export async function iniciarMissao(guilda: string, id: number) {
  return atualizarMissao(guilda, id, { status: "em_curso" });
}

export const resumoSchema = z.object({
  problema: z.string().trim().min(1).max(2000),
  feito: z.string().trim().min(1).max(2000),
  falta: z.string().trim().min(1).max(2000),
});

export async function salvarResumo(guilda: string, id: number, dados: z.input<typeof resumoSchema>) {
  const v = resumoSchema.parse(dados);
  if (!(await obterMissao(guilda, id))) throw new Error(`Missão ${id} não encontrada na guilda ${guilda}`);
  const db = await banco();
  const [r] = await db
    .insert(resumos)
    .values({ missaoId: id, ...v })
    .onConflictDoUpdate({ target: resumos.missaoId, set: { ...v, geradoEm: new Date() } })
    .returning();
  return r;
}

// ---- corvos (lembretes) ----

export const novoCorvoSchema = z.object({
  guilda: z.string().min(1),
  texto: z.string().trim().min(1, "Escreva o texto do lembrete").max(300),
  quando: z.coerce.date(),
  repeticao: z.enum(["diaria", "semanal", "quinzenal", "mensal"]).optional().nullable(),
  missaoId: z.number().int().positive().optional().nullable(),
});

export async function criarCorvo(dados: z.input<typeof novoCorvoSchema>) {
  const v = novoCorvoSchema.parse(dados);
  if (!(await obterGuilda(v.guilda))) throw new Error(`Guilda desconhecida: ${v.guilda}`);
  const db = await banco();
  const [c] = await db.insert(corvos).values(v).returning();
  return c;
}

export async function listarCorvos(guilda: string) {
  const db = await banco();
  return db.select().from(corvos).where(eq(corvos.guilda, guilda)).orderBy(asc(corvos.quando));
}

export async function removerCorvo(guilda: string, id: number) {
  const db = await banco();
  await db.delete(corvos).where(and(eq(corvos.guilda, guilda), eq(corvos.id, id)));
}
