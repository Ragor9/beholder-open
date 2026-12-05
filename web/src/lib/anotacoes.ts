import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { banco } from "@/db";
import { AUTORES_ANOTACAO, anotacoes, missoes, type TipoAutorAnotacao } from "@/db/schema";

// Acompanhamento da task/chamado no estilo do GLPI (D-47): mensagens com autor, data e hora.

export const textoAnotacao = z.string().trim().min(1, "Escreva a anotação").max(20_000, "Anotação longa demais (máx. 20 mil caracteres)");

export type Anotacao = typeof anotacoes.$inferSelect;

/** Anotações de uma task, da mais antiga para a mais nova (como a linha do tempo do GLPI). */
export async function listarAnotacoes(guilda: string, missaoId: number): Promise<Anotacao[]> {
  const db = await banco();
  return db
    .select()
    .from(anotacoes)
    .where(and(eq(anotacoes.guilda, guilda), eq(anotacoes.missaoId, missaoId)))
    .orderBy(asc(anotacoes.criadaEm), asc(anotacoes.id));
}

export async function criarAnotacao(dados: {
  guilda: string;
  missaoId: number;
  texto: string;
  tipoAutor: TipoAutorAnotacao;
  autor: string;
  usuarioId?: number | null;
}): Promise<Anotacao> {
  const texto = textoAnotacao.parse(dados.texto);
  if (!AUTORES_ANOTACAO.includes(dados.tipoAutor)) throw new Error("Autor inválido");
  const db = await banco();
  // a task precisa ser do mesmo espaço: um espaço não escreve no outro
  const [m] = await db
    .select({ id: missoes.id })
    .from(missoes)
    .where(and(eq(missoes.guilda, dados.guilda), eq(missoes.id, dados.missaoId)));
  if (!m) throw new Error(`Task ${dados.missaoId} não encontrada neste espaço`);
  const [a] = await db
    .insert(anotacoes)
    .values({ guilda: dados.guilda, missaoId: dados.missaoId, texto, tipoAutor: dados.tipoAutor, autor: dados.autor.trim() || "?", usuarioId: dados.usuarioId ?? null })
    .returning();
  await db.update(missoes).set({ atualizadaEm: new Date() }).where(eq(missoes.id, dados.missaoId));
  return a;
}

/** Apaga uma anotação. Pessoa: só a própria; `qualquer` = administrador. */
export async function apagarAnotacao(guilda: string, id: number, quem: { usuarioId: number; qualquer: boolean }): Promise<void> {
  const db = await banco();
  const [a] = await db.select().from(anotacoes).where(and(eq(anotacoes.guilda, guilda), eq(anotacoes.id, id)));
  if (!a) throw new Error("Anotação não encontrada");
  if (!quem.qualquer && a.usuarioId !== quem.usuarioId) throw new Error("Só quem escreveu pode apagar esta anotação");
  await db.delete(anotacoes).where(eq(anotacoes.id, id));
}
