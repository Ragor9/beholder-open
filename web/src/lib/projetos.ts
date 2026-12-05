import "server-only";
import { stat } from "node:fs/promises";
import path from "node:path";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { banco, schema } from "@/db";
import { MODOS_PROJETO, PROVEDORES, type Papel, type Projeto, type Provedor } from "@/db/schema";
import { GUILDAS } from "./guildas-dados";
import { pode } from "./permissoes";
import { dataHora } from "./tempo";

// Projetos (pastas onde os agentes trabalham) e as sessões de agente de cada um.
// Quem chama confere a permissão (projetos.gerir para mexer; escriba.usar para sessões).

const { projetos, sessoesAgente } = schema;

const projetoSchema = z.object({
  nome: z.string().trim().min(1, "Dê um nome ao projeto").max(80),
  pasta: z.string().trim().min(1, "Informe a pasta").max(500),
  descricao: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null)
    .optional(),
  agentePadrao: z.enum(PROVEDORES).optional(),
  modo: z.enum(MODOS_PROJETO).optional(),
});

/** A pasta precisa existir nesta máquina e ser um caminho absoluto (o agente roda dentro dela). */
async function pastaValida(p: string): Promise<string> {
  if (!path.isAbsolute(p)) throw new Error("Use o caminho completo da pasta (ex.: C:\\projetos\\meu-repo ou /srv/projetos/meu-repo)");
  const absoluta = path.resolve(p);
  try {
    if (!(await stat(absoluta)).isDirectory()) throw new Error();
  } catch {
    throw new Error("Essa pasta não existe nesta máquina");
  }
  return absoluta;
}

export async function listarProjetos(guilda: string, incluirArquivados = false): Promise<Projeto[]> {
  const db = await banco();
  return db
    .select()
    .from(projetos)
    .where(incluirArquivados ? eq(projetos.guilda, guilda) : and(eq(projetos.guilda, guilda), eq(projetos.ativo, true)))
    .orderBy(asc(projetos.ordem), asc(projetos.nome));
}

export async function obterProjeto(guilda: string, id: number): Promise<Projeto | null> {
  const db = await banco();
  const [p] = await db.select().from(projetos).where(and(eq(projetos.guilda, guilda), eq(projetos.id, id)));
  return p ?? null;
}

/** Projeto que o escriba usa quando nada foi escolhido: o primeiro ativo da guilda. */
export async function projetoPadrao(guilda: string): Promise<Projeto | null> {
  return (await listarProjetos(guilda))[0] ?? null;
}

export async function criarProjeto(guilda: string, dados: z.input<typeof projetoSchema>): Promise<Projeto> {
  const v = projetoSchema.parse(dados);
  const db = await banco();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(projetos).where(eq(projetos.guilda, guilda));
  const [p] = await db
    .insert(projetos)
    .values({ guilda, nome: v.nome, pasta: await pastaValida(v.pasta), descricao: v.descricao ?? null, agentePadrao: v.agentePadrao ?? "claude-code", modo: v.modo ?? "leitura", ordem: n })
    .returning();
  return p;
}

export async function atualizarProjeto(
  guilda: string,
  id: number,
  dados: Partial<z.input<typeof projetoSchema>> & { ativo?: boolean },
): Promise<Projeto> {
  const v = projetoSchema.partial().parse(dados);
  const db = await banco();
  const [p] = await db
    .update(projetos)
    .set({ ...v, ...(v.pasta ? { pasta: await pastaValida(v.pasta) } : {}), ...(typeof dados.ativo === "boolean" ? { ativo: dados.ativo } : {}) })
    .where(and(eq(projetos.guilda, guilda), eq(projetos.id, id)))
    .returning();
  if (!p) throw new Error("Projeto não encontrado neste espaço de trabalho");
  return p;
}

// ---- sessões de agente ----

/** Título da sessão a partir do primeiro pedido: uma linha, curto. */
export function tituloDaMensagem(m: string): string {
  const linha = m.replace(/\[O dono anexou[^\]]*\][\s\S]*?\n\n/, "").replace(/\s+/g, " ").trim();
  return linha.length > 60 ? `${linha.slice(0, 58)}…` : linha || "Conversa";
}

/** Cria a conversa no Guildboard (o id do provedor chega na primeira resposta do agente). */
export async function criarSessao(d: { projetoId: number; provedor?: Provedor; modelo?: string | null; titulo: string; usuarioId: number | null; idExterno?: string | null }) {
  const db = await banco();
  const [s] = await db
    .insert(sessoesAgente)
    .values({ projetoId: d.projetoId, provedor: d.provedor ?? "claude-code", modelo: d.modelo ?? null, idExterno: d.idExterno ?? null, titulo: d.titulo, criadaPor: d.usuarioId })
    .returning();
  return s;
}

export type SessaoNaBarra = { id: number; projetoId: number; provedor: Provedor; idExterno: string | null; titulo: string; ultimoUsoEm: Date };

/** As sessões mais recentes de cada projeto (para a barra lateral). */
export async function sessoesRecentes(projetoIds: number[], porProjeto = 5): Promise<SessaoNaBarra[]> {
  if (!projetoIds.length) return [];
  const db = await banco();
  const todas = await db
    .select({ id: sessoesAgente.id, projetoId: sessoesAgente.projetoId, provedor: sessoesAgente.provedor, idExterno: sessoesAgente.idExterno, titulo: sessoesAgente.titulo, ultimoUsoEm: sessoesAgente.ultimoUsoEm })
    .from(sessoesAgente)
    .where(inArray(sessoesAgente.projetoId, projetoIds))
    .orderBy(desc(sessoesAgente.ultimoUsoEm));
  const conta = new Map<number, number>();
  return todas.filter((s) => {
    const n = conta.get(s.projetoId) ?? 0;
    conta.set(s.projetoId, n + 1);
    return n < porProjeto;
  });
}

/** Sessão de uma guilda (confere que o projeto é dela). */
export async function obterSessao(guilda: string, id: number) {
  const db = await banco();
  const [r] = await db
    .select({ s: sessoesAgente, p: projetos })
    .from(sessoesAgente)
    .innerJoin(projetos, eq(projetos.id, sessoesAgente.projetoId))
    .where(and(eq(sessoesAgente.id, id), eq(projetos.guilda, guilda)));
  return r ?? null;
}

/** Conversa desta guilda que já continua a sessão externa (para o /resume não duplicar). */
export async function sessaoPorIdExterno(guilda: string, provedor: Provedor, idExterno: string) {
  const db = await banco();
  const [r] = await db
    .select({ s: sessoesAgente, p: projetos })
    .from(sessoesAgente)
    .innerJoin(projetos, eq(projetos.id, sessoesAgente.projetoId))
    .where(and(eq(sessoesAgente.provedor, provedor), eq(sessoesAgente.idExterno, idExterno), eq(projetos.guilda, guilda)));
  return r ?? null;
}

export async function renomearSessao(guilda: string, id: number, titulo: string) {
  const t = z.string().trim().min(1, "Dê um nome").max(80).parse(titulo);
  if (!(await obterSessao(guilda, id))) throw new Error("Sessão não encontrada");
  const db = await banco();
  await db.update(sessoesAgente).set({ titulo: t }).where(eq(sessoesAgente.id, id));
}

/** Tira a sessão da lista (o histórico interno do provedor não é apagado). */
export async function esquecerSessao(guilda: string, id: number) {
  if (!(await obterSessao(guilda, id))) throw new Error("Sessão não encontrada");
  const db = await banco();
  await db.delete(sessoesAgente).where(eq(sessoesAgente.id, id));
}

/** Tudo o que a barra lateral mostra, já filtrado pelo papel: projetos (projetos.ver) e conversas (escriba.usar). */
export async function dadosDaBarra(papel: Papel) {
  const verProjetos = pode(papel, "projetos.ver");
  const verConversas = pode(papel, "escriba.usar");
  const porGuilda = await Promise.all(GUILDAS.map(async (g) => ({ g, projetos: verProjetos ? await listarProjetos(g.slug) : [] })));
  const sessoes = verConversas ? await sessoesRecentes(porGuilda.flatMap((x) => x.projetos.map((p) => p.id))) : [];
  return {
    guildas: porGuilda.map(({ g, projetos: lista }) => ({
      slug: g.slug,
      nome: g.nome,
      brasao: g.brasao,
      projetos: lista.map((p) => ({
        id: p.id,
        nome: p.nome,
        modo: p.modo,
        agentePadrao: p.agentePadrao,
        descricao: p.descricao,
        sessoes: sessoes
          .filter((s) => s.projetoId === p.id)
          .map((s) => ({ id: s.id, titulo: s.titulo, provedor: s.provedor, ultimoUso: dataHora(s.ultimoUsoEm) })),
      })),
    })),
  };
}
