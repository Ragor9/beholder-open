import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { banco, schema } from "@/db";
import { GUILDA_GLPI, buscarPorCriterios, chamadosDoPainel, criteriosDoLink, rankDaPrioridade, type ChamadoResumo, type GrupoPainel } from "./glpi";
import { GLPI_PENDENTE } from "./status";
import type { Status } from "@/db/schema";

export type DestinoChamado = { numero: number; id: number; status: Status };

// Fluxo de chamados (D-37): abrir o GLPI real → filtrar lá → colar o link aqui → escolher quais
// chamados acompanhar → só então nascem os cards. Nada é criado sem a escolha da pessoa.

const { filtrosGlpi, missoes } = schema;

function exigirGuildaGlpi(guilda: string) {
  if (guilda !== GUILDA_GLPI) throw new Error(`O GLPI só existe na guilda ${GUILDA_GLPI}`);
}

export async function listarFiltros(usuarioId: number, guilda: string) {
  const db = await banco();
  return db
    .select({ id: filtrosGlpi.id, nome: filtrosGlpi.nome })
    .from(filtrosGlpi)
    .where(and(eq(filtrosGlpi.usuarioId, usuarioId), eq(filtrosGlpi.guilda, guilda)))
    .orderBy(asc(filtrosGlpi.nome));
}

export async function salvarFiltro(usuarioId: number, guilda: string, nome: string, link: string) {
  exigirGuildaGlpi(guilda);
  const n = nome.trim().slice(0, 80);
  if (!n) throw new Error("Dê um nome ao filtro");
  const criterios = criteriosDoLink(link);
  const db = await banco();
  const [f] = await db.insert(filtrosGlpi).values({ usuarioId, guilda, nome: n, criterios }).returning({ id: filtrosGlpi.id });
  return f.id;
}

export async function apagarFiltro(usuarioId: number, id: number) {
  const db = await banco();
  await db.delete(filtrosGlpi).where(and(eq(filtrosGlpi.id, id), eq(filtrosGlpi.usuarioId, usuarioId)));
}

async function criteriosDoFiltro(usuarioId: number, guilda: string, id: number) {
  const db = await banco();
  const [f] = await db
    .select({ criterios: filtrosGlpi.criterios })
    .from(filtrosGlpi)
    .where(and(eq(filtrosGlpi.id, id), eq(filtrosGlpi.usuarioId, usuarioId), eq(filtrosGlpi.guilda, guilda)));
  if (!f) throw new Error("Filtro não encontrado");
  return f.criterios;
}

export type ChamadoEncontrado = Omit<ChamadoResumo, "abertoEm" | "atualizadoEm"> & { abertoEm?: undefined; atualizadoEm: string | null; jaAcompanha: boolean };

/** Roda o filtro salvo no GLPI (só leitura) e marca os chamados que já têm card. */
export async function buscarComFiltro(usuarioId: number, guilda: string, id: number): Promise<{ total: number; chamados: ChamadoEncontrado[] }> {
  exigirGuildaGlpi(guilda);
  const [r, conhecidos] = await Promise.all([buscarPorCriterios(await criteriosDoFiltro(usuarioId, guilda, id)), vinculosAtivos(guilda)]);
  return {
    total: r.total,
    chamados: r.chamados.map((c) => ({
      ...c,
      abertoEm: undefined,
      atualizadoEm: c.atualizadoEm?.toISOString() ?? null,
      jaAcompanha: conhecidos.has(String(c.numero)),
    })),
  };
}

/** Chamados que já têm card em andamento ou concluído (os ignorados podem voltar se a pessoa escolher). */
async function vinculosAtivos(guilda: string): Promise<Map<string, number>> {
  const db = await banco();
  const linhas = await db
    .select({ id: missoes.id, v: missoes.vinculo, status: missoes.status })
    .from(missoes)
    .where(and(eq(missoes.guilda, guilda), eq(missoes.origem, "glpi")));
  return new Map(linhas.filter((l) => l.v && l.status !== "ignorada" && l.status !== "sugerida").map((l) => [l.v!.replace(/^#/, ""), l.id]));
}

/**
 * Cria os cards dos chamados escolhidos. Os dados vêm de uma nova busca no GLPI com o mesmo
 * filtro — o navegador só manda os números, nunca título ou status.
 */
export async function acompanharChamados(usuarioId: number, guilda: string, filtroId: number, numeros: number[]): Promise<DestinoChamado[]> {
  exigirGuildaGlpi(guilda);
  const escolhidos = new Set(numeros.filter((n) => Number.isInteger(n) && n > 0).slice(0, 200));
  if (!escolhidos.size) return [];
  const { chamados } = await buscarPorCriterios(await criteriosDoFiltro(usuarioId, guilda, filtroId));
  return criarCards(guilda, chamados, escolhidos);
}

export type ChamadoDoPainel = Omit<ChamadoEncontrado, "abertoEm"> & { cardId: number | null };
export type PainelChamados = Record<GrupoPainel, { total: number; chamados: ChamadoDoPainel[] }>;

/** Os três grupos do painel (Novos, Em atendimento, Pendentes), marcando os que já têm card. */
export async function painelDeChamados(guilda: string): Promise<PainelChamados> {
  exigirGuildaGlpi(guilda);
  const [p, conhecidos] = await Promise.all([chamadosDoPainel(), vinculosAtivos(guilda)]);
  const conv = (g: GrupoPainel) => ({
    total: p[g].total,
    chamados: p[g].chamados.map((c) => ({ ...c, abertoEm: undefined, atualizadoEm: c.atualizadoEm?.toISOString() ?? null, jaAcompanha: conhecidos.has(String(c.numero)), cardId: conhecidos.get(String(c.numero)) ?? null })),
  });
  return { novos: conv("novos"), atendimento: conv("atendimento"), pendentes: conv("pendentes") };
}

/** Cria cards para chamados escolhidos no painel; título e status vêm de nova busca, não do navegador. */
export async function acompanharDoPainel(guilda: string, numeros: number[]): Promise<DestinoChamado[]> {
  exigirGuildaGlpi(guilda);
  const escolhidos = new Set(numeros.filter((n) => Number.isInteger(n) && n > 0).slice(0, 200));
  if (!escolhidos.size) return [];
  const p = await chamadosDoPainel();
  return criarCards(guilda, [...p.novos.chamados, ...p.atendimento.chamados, ...p.pendentes.chamados], escolhidos);
}

async function criarCards(guilda: string, chamados: ChamadoResumo[], escolhidos: Set<number>): Promise<DestinoChamado[]> {
  const db = await banco();
  const encontrados = new Map(chamados.map((c) => [c.numero, c]));
  return db.transaction(async (tx) => {
    await tx.execute(sql`LOCK TABLE missoes IN SHARE ROW EXCLUSIVE MODE`);
    const destinos: DestinoChamado[] = [];
    for (const numero of escolhidos) {
      const [anterior] = await tx.select({ id: missoes.id, status: missoes.status }).from(missoes)
        .where(and(eq(missoes.guilda, guilda), eq(missoes.origem, "glpi"), inArray(missoes.vinculo, [String(numero), "#" + numero])));
      if (anterior && anterior.status !== "ignorada" && anterior.status !== "sugerida") {
        destinos.push({ numero, ...anterior });
        continue;
      }
      const c = encontrados.get(numero);
      if (!c) continue;
      const campos = {
        titulo: c.titulo.slice(0, 200) || `Chamado ${c.numero}`,
        rank: rankDaPrioridade(c.prioridade),
        solicitante: c.requerente?.slice(0, 500) ?? null,
        area: c.categoria?.slice(0, 200) ?? null,
        status: c.status === GLPI_PENDENTE ? ("aguardando" as const) : ("em_curso" as const),
        glpiStatus: c.status,
        triagem: false,
        atualizadaEm: new Date(),
      };
      const [card] = anterior
        ? await tx.update(missoes).set(campos).where(eq(missoes.id, anterior.id)).returning({ id: missoes.id })
        : await tx.insert(missoes).values({ guilda, origem: "glpi", vinculo: String(numero), ...campos }).returning({ id: missoes.id });
      destinos.push({ numero, id: card.id, status: campos.status });
    }
    return destinos;
  });
}
