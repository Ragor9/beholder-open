import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { banco, schema } from "@/db";
import { EMAIL } from "./acesso";

// E-mail de trabalho de uma pessoa numa guilda (o corporativo, no Trabalho).
// Não confundir com o e-mail da conta (recuperação de senha, em usuarios.email).

export async function emailDeTrabalho(usuarioId: number, guilda: string): Promise<string | null> {
  const db = await banco();
  const [c] = await db
    .select({ email: schema.contasTrabalho.email })
    .from(schema.contasTrabalho)
    .where(and(eq(schema.contasTrabalho.usuarioId, usuarioId), eq(schema.contasTrabalho.guilda, guilda)));
  return c?.email ?? null;
}

/** Grava (ou troca) o e-mail de trabalho. Texto vazio remove. */
export async function salvarEmailDeTrabalho(usuarioId: number, guilda: string, email: string) {
  const db = await banco();
  if (!email.trim()) {
    await db.delete(schema.contasTrabalho).where(and(eq(schema.contasTrabalho.usuarioId, usuarioId), eq(schema.contasTrabalho.guilda, guilda)));
    return null;
  }
  const v = EMAIL.parse(email);
  await db
    .insert(schema.contasTrabalho)
    .values({ usuarioId, guilda, email: v })
    .onConflictDoUpdate({ target: [schema.contasTrabalho.usuarioId, schema.contasTrabalho.guilda], set: { email: v, atualizadoEm: sql`now()` } });
  return v;
}
