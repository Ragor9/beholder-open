import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { banco, schema } from "@/db";
import { FINALIDADES_ARTEFATO, type FinalidadeArtefato } from "@/db/schema";
import { pastaDeDados } from "./dados";

// HTMLs de trabalho ligados a uma task/chamado ou a um desenvolvimento (D-43). Conteúdo NÃO
// confiável: nunca roda no endereço do painel; o preview é um iframe com sandbox, sem scripts
// (a rota /api/artefato também manda CSP sandbox). Não muda o status do chamado nem fala com o GLPI.

const { artefatos, missoes, desenvolvimentos } = schema;
export const LIMITE_ARTEFATO = 2 * 1024 * 1024;
export const PROVEDORES_ARTEFATO = ["manual", "claude", "codex"] as const;

export type Ligacao = { missaoId: number } | { desenvolvimentoId: number };

const pasta = (guilda: string) => path.join(pastaDeDados(), "artefatos", guilda);
const arquivo = (guilda: string, id: number) => path.join(pasta(guilda), `${Math.trunc(id)}.html`);

export async function listarArtefatos(guilda: string, lig: Ligacao) {
  const db = await banco();
  const onde = "missaoId" in lig ? eq(artefatos.missaoId, lig.missaoId) : eq(artefatos.desenvolvimentoId, lig.desenvolvimentoId);
  return db.select().from(artefatos).where(and(eq(artefatos.guilda, guilda), onde)).orderBy(desc(artefatos.criadoEm));
}

export async function criarArtefato(
  guilda: string,
  lig: Ligacao,
  dados: { titulo: string; finalidade: string; provedor: string; html: string },
) {
  const titulo = dados.titulo.trim().slice(0, 160);
  if (!titulo) throw new Error("Dê um título ao HTML");
  const bytes = Buffer.from(dados.html, "utf8");
  if (!bytes.length) throw new Error("O arquivo está vazio");
  if (bytes.length > LIMITE_ARTEFATO) throw new Error("O HTML passa de 2 MB");
  if (!/<\s*(html|body|div|p|h1|table|main|section)\b/i.test(dados.html)) throw new Error("Isso não parece um HTML");
  const finalidade = (FINALIDADES_ARTEFATO as readonly string[]).includes(dados.finalidade) ? (dados.finalidade as FinalidadeArtefato) : "outro";
  const provedor = (PROVEDORES_ARTEFATO as readonly string[]).includes(dados.provedor) ? dados.provedor : "manual";
  const db = await banco();
  // a ligação tem de ser do mesmo espaço de trabalho (o navegador só manda números)
  const [dono] =
    "missaoId" in lig
      ? await db.select({ id: missoes.id }).from(missoes).where(and(eq(missoes.id, lig.missaoId), eq(missoes.guilda, guilda)))
      : await db.select({ id: desenvolvimentos.id }).from(desenvolvimentos).where(and(eq(desenvolvimentos.id, lig.desenvolvimentoId), eq(desenvolvimentos.guilda, guilda)));
  if (!dono) throw new Error("Item não encontrado neste espaço de trabalho");
  const mesmos = await listarArtefatos(guilda, lig);
  const versao = mesmos.filter((a) => a.titulo === titulo).length + 1;
  const [novo] = await db
    .insert(artefatos)
    .values({
      guilda,
      missaoId: "missaoId" in lig ? lig.missaoId : null,
      desenvolvimentoId: "desenvolvimentoId" in lig ? lig.desenvolvimentoId : null,
      titulo,
      finalidade,
      provedor,
      versao,
      tamanho: bytes.length,
    })
    .returning();
  await mkdir(pasta(guilda), { recursive: true });
  await writeFile(arquivo(guilda, novo.id), bytes);
  return novo;
}

export async function lerArtefato(guilda: string, id: number) {
  const db = await banco();
  const [a] = await db.select().from(artefatos).where(and(eq(artefatos.guilda, guilda), eq(artefatos.id, id)));
  if (!a) return null;
  return { ...a, html: await readFile(arquivo(guilda, a.id)).catch(() => null) };
}

export async function removerArtefato(guilda: string, id: number) {
  const db = await banco();
  await db.delete(artefatos).where(and(eq(artefatos.guilda, guilda), eq(artefatos.id, id)));
  await rm(arquivo(guilda, id), { force: true });
}
