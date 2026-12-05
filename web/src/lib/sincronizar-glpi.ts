import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { banco, schema } from "@/db";
import { GUILDA_GLPI, glpiConfigurado, statusDosChamados } from "./glpi";
import { STATUS_ABERTOS, statusPeloGlpi } from "./status";

/** `acompanhados` = cards conferidos; `encerrados` = desses, quantos estão solucionados/fechados no GLPI. */
export type ResultadoSincronia = { quando: Date; acompanhados: number; encerrados: number; erro?: string };

const estado = globalThis as unknown as { __gbUltimaSincronia?: ResultadoSincronia; __gbSincronizando?: Promise<ResultadoSincronia> };

export function ultimaSincronia(): ResultadoSincronia | null {
  return estado.__gbUltimaSincronia ?? null;
}

/**
 * Atualiza os cards de chamado que a pessoa ESCOLHEU acompanhar (D-37): guarda o status atual do
 * GLPI em cada um e aplica a regra de Pendente ↔ Aguardando retorno (D-34). Não cria card nem
 * sugestão: card só nasce da escolha em "Trazer do GLPI". Sugestões antigas de chamado que não
 * está mais aberto saem.
 */
export async function sincronizarChamados(): Promise<ResultadoSincronia> {
  if (!glpiConfigurado()) return { quando: new Date(), acompanhados: 0, encerrados: 0, erro: "GLPI não configurado" };
  if (estado.__gbSincronizando) return estado.__gbSincronizando;

  estado.__gbSincronizando = (async () => {
    try {
      const db = await banco();
      const cards = await db
        .select({ id: schema.missoes.id, status: schema.missoes.status, vinculo: schema.missoes.vinculo, glpiStatus: schema.missoes.glpiStatus })
        .from(schema.missoes)
        .where(and(eq(schema.missoes.guilda, GUILDA_GLPI), eq(schema.missoes.origem, "glpi"), inArray(schema.missoes.status, [...STATUS_ABERTOS, "sugerida"])));
      const numero = (v: string | null) => Number((v ?? "").replace(/^#/, ""));
      const noGlpi = await statusDosChamados(cards.map((c) => numero(c.vinculo)));
      let acompanhados = 0;
      let encerrados = 0;
      for (const m of cards) {
        const agora = noGlpi.get(numero(m.vinculo));
        if (agora === undefined) continue;
        if (m.status === "sugerida") {
          if (agora >= 5) await db.delete(schema.missoes).where(eq(schema.missoes.id, m.id));
          continue;
        }
        acompanhados++;
        if (agora >= 5) encerrados++;
        const novo = statusPeloGlpi(m.status, m.glpiStatus, agora);
        if (novo) await db.update(schema.missoes).set({ status: novo, glpiStatus: agora, atualizadaEm: new Date() }).where(eq(schema.missoes.id, m.id));
        else if (m.glpiStatus !== agora) await db.update(schema.missoes).set({ glpiStatus: agora }).where(eq(schema.missoes.id, m.id));
      }
      const r = { quando: new Date(), acompanhados, encerrados };
      estado.__gbUltimaSincronia = r;
      return r;
    } catch (e) {
      const r = { quando: new Date(), acompanhados: 0, encerrados: 0, erro: e instanceof Error ? e.message : "falha na sincronia" };
      estado.__gbUltimaSincronia = r;
      return r;
    } finally {
      estado.__gbSincronizando = undefined;
    }
  })();
  return estado.__gbSincronizando;
}
