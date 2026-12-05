import "server-only";
import { and, eq, gte, inArray, lte, or } from "drizzle-orm";
import { banco, schema } from "@/db";
import type { EtapaDev } from "@/db/schema";
import { INFO_ETAPA } from "./desenvolvimento-dados";
import type { Periodo } from "./periodo";
import { INFO_STATUS, STATUS_ABERTOS, ehAberto } from "./status";

// Consolidação do período para o relatório quinzenal (D-40). Regra: UMA entrega por trabalho.
// Um chamado/task, os feitos do diário ligados a ele, o desenvolvimento que nasceu dele e as
// sessões de IA vinculadas viram uma linha só — o resultado não aparece três vezes.

const { missoes, resumos, feitos, desenvolvimentos: devs, sessoesIa, vinculosSessaoIa: vinc } = schema;

const inicio = (dia: string) => new Date(`${dia}T00:00:00-03:00`);
const fim = (dia: string) => new Date(`${dia}T23:59:59.999-03:00`);
const diaSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

export type Entrega = {
  /** chave estável: m:<id>, d:<id> ou f:<id> */
  chave: string;
  tipo: "chamado" | "task" | "desenvolvimento" | "registro";
  titulo: string;
  /** dia da conclusão, implantação ou do último movimento no período */
  dia: string;
  situacao: "finalizado" | "em_andamento";
  /** em linguagem de gente: "chamado 5201 concluído", "em validação", "aguardando retorno" */
  estado: string;
  chamado: string | null;
  assunto: string | null;
  /** o que foi feito, vindo do resumo do item, da entrega ou dos registros do diário */
  resultado: string[];
  impedimento: string | null;
  proximoPasso: string | null;
  desenvolvimento: { id: number; etapa: EtapaDev; implantadoEm: string | null } | null;
  sessoes: number;
  registros: number;
};

export type Consolidado = {
  periodo: Periodo;
  entregas: Entrega[];
  contagem: { finalizadas: number; emAndamento: number; chamados: number; tasks: number; desenvolvimentos: number; implantados: number; impedidas: number; sessoes: number };
};

const ETAPA_ESTADO: Record<EtapaDev, string> = {
  levantamento: "em levantamento",
  desenvolvimento: "em desenvolvimento",
  validacao: "em validação",
  pronto: "pronto para implantação",
  implantado: "implantado",
};

export async function consolidarPeriodo(guilda: string, p: Periodo): Promise<Consolidado> {
  const db = await banco();
  const de = inicio(p.de);
  const ate = fim(p.ate);

  // missões com algo no período: concluídas nele, ou abertas que se mexeram nele
  const ms = await db
    .select({ m: missoes, r: resumos })
    .from(missoes)
    .leftJoin(resumos, eq(resumos.missaoId, missoes.id))
    .where(
      and(
        eq(missoes.guilda, guilda),
        or(
          and(eq(missoes.status, "cumprida"), gte(missoes.cumpridaEm, de), lte(missoes.cumpridaEm, ate)),
          and(inArray(missoes.status, [...STATUS_ABERTOS]), lte(missoes.criadaEm, ate), gte(missoes.atualizadaEm, de)),
        ),
      ),
    );
  const fs = await db.select().from(feitos).where(and(eq(feitos.guilda, guilda), gte(feitos.dia, p.de), lte(feitos.dia, p.ate)));
  // desenvolvimentos que se mexeram no período (ou foram implantados nele)
  const ds = await db
    .select()
    .from(devs)
    .where(and(eq(devs.guilda, guilda), lte(devs.criadoEm, ate), or(gte(devs.atualizadoEm, de), and(gte(devs.implantadoEm, de), lte(devs.implantadoEm, ate)))));
  // sessões do período e seus vínculos
  const ss = await db.select({ id: sessoesIa.id, feitoId: sessoesIa.feitoId }).from(sessoesIa).where(and(eq(sessoesIa.guilda, guilda), gte(sessoesIa.fim, de), lte(sessoesIa.fim, ate)));
  const vs = ss.length ? await db.select().from(vinc).where(inArray(vinc.sessaoId, ss.map((s) => s.id))) : [];
  const sessoesDe = (tipo: "missao" | "desenvolvimento", id: number) => new Set(vs.filter((v) => v.tipo === tipo && v.alvoId === id).map((v) => v.sessaoId));

  const entregas: Entrega[] = [];
  const feitosUsados = new Set<number>();
  const devsUsados = new Set<number>();
  // feito que veio de uma sessão ligada a uma entrega também é dessa entrega
  const feitoDaSessao = new Map(ss.filter((s) => s.feitoId).map((s) => [s.feitoId!, s.id]));
  const feitosDa = (missaoId: number | null, sessoes: Set<number>) =>
    fs.filter((f) => !feitosUsados.has(f.id) && ((missaoId != null && f.missaoId === missaoId) || sessoes.has(feitoDaSessao.get(f.id) ?? -1)));

  const comDev = (d: (typeof ds)[number] | undefined) =>
    d ? { id: d.id, etapa: d.etapa, implantadoEm: d.implantadoEm ? diaSP(d.implantadoEm) : null } : null;

  for (const { m, r } of ms) {
    const d = ds.find((x) => x.missaoId === m.id);
    const sessoes = new Set([...sessoesDe("missao", m.id), ...(d ? sessoesDe("desenvolvimento", d.id) : [])]);
    const meus = feitosDa(m.id, sessoes);
    meus.forEach((f) => feitosUsados.add(f.id));
    if (d) devsUsados.add(d.id);
    const concluida = m.status === "cumprida";
    const chamado = m.origem === "glpi" && m.vinculo ? m.vinculo.replace(/^#/, "") : null;
    const resultado = [d?.secoes.resumo, d?.secoes.resultado, r?.feito, ...meus.map((f) => f.texto)].filter((x): x is string => Boolean(x && x.trim()));
    entregas.push({
      chave: `m:${m.id}`,
      tipo: m.origem === "glpi" ? "chamado" : d ? "desenvolvimento" : "task",
      titulo: m.titulo,
      dia: concluida ? diaSP(m.cumpridaEm!) : diaSP(m.atualizadaEm),
      situacao: concluida && (!d || d.etapa === "implantado") ? "finalizado" : "em_andamento",
      estado: concluida ? (chamado ? `chamado ${chamado} concluído` : "concluída") : d ? ETAPA_ESTADO[d.etapa] : ehAberto(m.status) ? INFO_STATUS[m.status].rotulo.toLowerCase() : m.status,
      chamado,
      assunto: m.area,
      resultado: [...new Set(resultado)],
      impedimento: d?.impedimento ?? null,
      proximoPasso: concluida ? null : (r?.falta ?? null),
      desenvolvimento: comDev(d),
      sessoes: sessoes.size,
      registros: meus.length,
    });
  }

  for (const d of ds) {
    if (devsUsados.has(d.id)) continue;
    const sessoes = sessoesDe("desenvolvimento", d.id);
    const meus = feitosDa(d.missaoId, sessoes);
    meus.forEach((f) => feitosUsados.add(f.id));
    const implantadoNoPeriodo = d.implantadoEm && d.implantadoEm >= de && d.implantadoEm <= ate;
    entregas.push({
      chave: `d:${d.id}`,
      tipo: "desenvolvimento",
      titulo: d.titulo,
      dia: diaSP(implantadoNoPeriodo ? d.implantadoEm! : d.atualizadoEm),
      situacao: d.etapa === "implantado" ? "finalizado" : "em_andamento",
      estado: ETAPA_ESTADO[d.etapa],
      chamado: null,
      assunto: null,
      resultado: [...new Set([d.secoes.resumo, d.secoes.resultado, ...meus.map((f) => f.texto)].filter((x): x is string => Boolean(x && x.trim())))],
      impedimento: d.impedimento,
      proximoPasso: d.etapa === "implantado" ? null : `próxima etapa depois de ${INFO_ETAPA[d.etapa].rotulo.toLowerCase()}`,
      desenvolvimento: comDev(d),
      sessoes: sessoes.size,
      registros: meus.length,
    });
  }

  for (const f of fs) {
    if (feitosUsados.has(f.id)) continue;
    entregas.push({
      chave: `f:${f.id}`,
      tipo: "registro",
      titulo: f.texto,
      dia: f.dia,
      situacao: f.situacao,
      estado: f.situacao === "finalizado" ? "feito" : "em andamento",
      chamado: null,
      assunto: f.assunto,
      resultado: [],
      impedimento: null,
      proximoPasso: null,
      desenvolvimento: null,
      sessoes: feitoDaSessao.has(f.id) ? 1 : 0,
      registros: 1,
    });
  }

  entregas.sort((a, b) => a.dia.localeCompare(b.dia) || a.titulo.localeCompare(b.titulo));
  return {
    periodo: p,
    entregas,
    contagem: {
      finalizadas: entregas.filter((e) => e.situacao === "finalizado").length,
      emAndamento: entregas.filter((e) => e.situacao === "em_andamento").length,
      chamados: entregas.filter((e) => e.tipo === "chamado").length,
      tasks: entregas.filter((e) => e.tipo === "task").length,
      desenvolvimentos: entregas.filter((e) => e.desenvolvimento).length,
      implantados: entregas.filter((e) => e.desenvolvimento?.implantadoEm && e.desenvolvimento.implantadoEm >= p.de && e.desenvolvimento.implantadoEm <= p.ate).length,
      impedidas: entregas.filter((e) => e.impedimento).length,
      sessoes: ss.length,
    },
  };
}
