import "server-only";
import { EventEmitter } from "node:events";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { banco, schema } from "@/db";
import type { EstadoExecucao, Execucao, Provedor } from "@/db/schema";
import { claudeCode } from "./agentes/claude-code";
import { codex } from "./agentes/codex";
import { agenteFalso } from "./agentes/falso";
import type { EventoAgente, ProvedorAgente } from "./agentes/tipos";
import { criarSessao, tituloDaMensagem } from "./projetos";

// Runtime de agentes (PLANO-V2, etapa 3).
//
// - O pedido vira uma EXECUÇÃO na fila (tabela execucoes). O trabalhador deste processo pega,
//   roda o agente e grava cada evento em eventos_execucao com número de sequência.
// - O navegador só acompanha (/api/execucoes/<id>/eventos) e pode fechar e voltar de qualquer
//   aparelho: a execução continua e o que perdeu vem do banco, a partir do último número.
// - Uma execução por conversa de cada vez; no máximo GUILDBOARD_AGENTES_SIMULTANEOS (padrão 2)
//   ao mesmo tempo. Parar mata o processo do agente.
// - Hoje o trabalhador roda dentro do servidor Next (instrumentation.ts). Na hospedagem ele vai
//   para o container runner sem mudar este contrato: a fila e os eventos já estão no banco.

const { execucoes, eventosExecucao, sessoesAgente, projetos, consumo, limites, aprovacoes } = schema;

type Anotador = (tipo: string, dados: Record<string, unknown>) => Promise<void>;
type Global = {
  __gbAnotadores?: Map<number, Anotador>;
  __gbEmissor?: EventEmitter;
  __gbControles?: Map<number, AbortController>;
  __gbDespachando?: boolean;
};
const g = globalThis as unknown as Global;
const emissor = (g.__gbEmissor ??= (() => {
  const e = new EventEmitter();
  e.setMaxListeners(200);
  return e;
})());
const controles = (g.__gbControles ??= new Map<number, AbortController>());
/** Quem grava eventos de cada execução em andamento (mantém a sequência única). */
const anotadores = (g.__gbAnotadores ??= new Map<number, Anotador>());

const LIMITE = () => Math.max(1, Number(process.env.GUILDBOARD_AGENTES_SIMULTANEOS) || 2);
export const ESTADOS_ATIVOS: EstadoExecucao[] = ["na_fila", "rodando"];

export type EventoGravado = { seq: number; tipo: string; dados: Record<string, unknown> };

/** O agente da conversa (Claude Code ou Codex); nos testes, o falso. */
function provedor(id: Provedor): ProvedorAgente {
  if (process.env.GUILDBOARD_AGENTE_FALSO === "1") return agenteFalso;
  return id === "codex" ? codex : claudeCode;
}

/** Avisa quem está assistindo a execução (no mesmo processo). */
export function assinar(execucaoId: number, fn: (e: EventoGravado) => void): () => void {
  const canal = `ex:${execucaoId}`;
  emissor.on(canal, fn);
  return () => emissor.off(canal, fn);
}

// ---- enfileirar ----

export async function enfileirar(d: {
  projetoId: number;
  sessaoId: number | null;
  pedido: string;
  anexos: string[];
  mensagem: string;
  usuarioId: number | null;
  /** conversa nova: qual agente (padrão: Claude) */
  provedor?: Provedor;
  modelo?: string | null;
  /** conversa nova que continua uma sessão já existente no CLI (id do provedor) */
  idExterno?: string | null;
}): Promise<{ sessaoId: number; execucaoId: number }> {
  const db = await banco();
  let sessaoId = d.sessaoId;
  if (!sessaoId) {
    sessaoId = (await criarSessao({ projetoId: d.projetoId, titulo: tituloDaMensagem(d.pedido || d.mensagem), usuarioId: d.usuarioId, provedor: d.provedor, modelo: d.modelo, idExterno: d.idExterno ?? null })).id;
  } else {
    await db.update(sessoesAgente).set({ ultimoUsoEm: sql`now()` }).where(eq(sessoesAgente.id, sessaoId));
  }
  const [e] = await db
    .insert(execucoes)
    .values({ sessaoId, usuarioId: d.usuarioId, pedido: d.pedido, anexos: d.anexos.length ? d.anexos : null, mensagem: d.mensagem })
    .returning({ id: execucoes.id });
  void despachar();
  return { sessaoId, execucaoId: e.id };
}

// ---- trabalhador ----

/** Pega da fila o que pode rodar agora (respeitando uma por conversa e o limite global). */
export async function despachar(): Promise<void> {
  if (g.__gbDespachando) return;
  g.__gbDespachando = true;
  try {
    const db = await banco();
    while (controles.size < LIMITE()) {
      const rodando = await db.select({ s: execucoes.sessaoId }).from(execucoes).where(eq(execucoes.estado, "rodando"));
      const ocupadas = new Set(rodando.map((r) => r.s));
      const fila = await db.select().from(execucoes).where(eq(execucoes.estado, "na_fila")).orderBy(asc(execucoes.id)).limit(50);
      const proxima = fila.find((e) => !ocupadas.has(e.sessaoId));
      if (!proxima) break;
      const [pega] = await db
        .update(execucoes)
        .set({ estado: "rodando", iniciadaEm: sql`now()` })
        .where(and(eq(execucoes.id, proxima.id), eq(execucoes.estado, "na_fila")))
        .returning();
      if (!pega) continue;
      const ac = new AbortController();
      controles.set(pega.id, ac);
      void rodar(pega, ac).finally(() => {
        controles.delete(pega.id);
        void despachar();
      });
    }
  } finally {
    g.__gbDespachando = false;
  }
}

async function rodar(ex: Execucao, ac: AbortController) {
  const db = await banco();
  let seq = (await ultimoSeq(ex.id)) ?? 0;
  const anotar = async (tipo: string, dados: Record<string, unknown>) => {
    seq += 1;
    const ev = { seq, tipo, dados };
    await db.insert(eventosExecucao).values({ execucaoId: ex.id, seq, tipo, dados });
    emissor.emit(`ex:${ex.id}`, ev);
  };

  // texto chega em pedaços pequenos: junta e grava a cada 200 ms
  let buffer = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let fila: Promise<void> = Promise.resolve();
  const enfileirarEscrita = (fn: () => Promise<void>) => (fila = fila.then(fn).catch(() => {}));
  const descarregar = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!buffer) return;
    const v = buffer;
    buffer = "";
    enfileirarEscrita(() => anotar("texto", { v }));
  };

  anotadores.set(ex.id, (tipo, dados) => new Promise<void>((ok) => enfileirarEscrita(async () => {
    await anotar(tipo, dados);
    ok();
  })));

  const [linha] = await db
    .select({ s: sessoesAgente, p: projetos })
    .from(sessoesAgente)
    .innerJoin(projetos, eq(projetos.id, sessoesAgente.projetoId))
    .where(eq(sessoesAgente.id, ex.sessaoId));

  let erro: string | undefined;
  const emitir = (e: EventoAgente) => {
    if (e.t === "texto") {
      buffer += e.v;
      timer ??= setTimeout(descarregar, 200);
      return;
    }
    descarregar();
    if (e.t === "sessao") {
      enfileirarEscrita(async () => {
        if (linha && !linha.s.idExterno) {
          await db.update(sessoesAgente).set({ idExterno: e.id }).where(eq(sessoesAgente.id, ex.sessaoId)).catch(() => {});
          linha.s.idExterno = e.id;
        }
        await anotar("sessao", { id: e.id });
      });
    } else if (e.t === "ferramenta") {
      enfileirarEscrita(() => anotar("ferramenta", { nome: e.nome, rotulo: e.rotulo, ...(e.detalhe ? { detalhe: e.detalhe } : {}) }));
    } else if (e.t === "uso") {
      enfileirarEscrita(async () => {
        await db.insert(consumo).values({ execucaoId: ex.id, provedor: linha?.s.provedor ?? "claude-code", modelo: e.modelo, entrada: e.entrada, saida: e.saida, cacheLeitura: e.cacheLeitura, cacheCriacao: e.cacheCriacao, custoEquivUsd: e.custoEquivUsd ?? null });
        await anotar("uso", { ...e });
      });
    } else if (e.t === "limite") {
      enfileirarEscrita(() =>
        db
          .insert(limites)
          .values({ provedor: linha?.s.provedor ?? "claude-code", janela: e.janela, utilizacao: e.utilizacao, renovaEm: e.renovaEm ? new Date(e.renovaEm) : null, estado: e.estado ?? null })
          .onConflictDoUpdate({ target: [limites.provedor, limites.janela], set: { utilizacao: e.utilizacao, renovaEm: e.renovaEm ? new Date(e.renovaEm) : null, estado: e.estado ?? null, atualizadoEm: sql`now()` } })
          .then(() => {}),
      );
    } else if (e.t === "fim") {
      erro = e.erro;
    }
  };

  try {
    if (!linha) throw new Error("Conversa não encontrada");
    await provedor(linha.s.provedor).executar(
      { guilda: linha.p.guilda, execucaoId: ex.id, projeto: { nome: linha.p.nome, pasta: linha.p.pasta, modo: linha.p.modo }, modelo: linha.s.modelo, sessaoExterna: linha.s.idExterno, mensagem: ex.mensagem, sinal: ac.signal },
      emitir,
    );
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao rodar o agente";
  }
  descarregar();
  await fila;
  anotadores.delete(ex.id);
  // o que esta resposta gastou já aparece no indicador (lê de novo os CLIs)
  void import("./limites").then((m) => m.atualizarLimites(true)).catch(() => {});
  // pedidos de permissão que ficaram sem resposta não valem mais
  await db.update(aprovacoes).set({ estado: "expirada", decididaEm: sql`now()` }).where(and(eq(aprovacoes.execucaoId, ex.id), eq(aprovacoes.estado, "pendente")));
  const estado: EstadoExecucao = ac.signal.aborted ? "parada" : erro ? "erro" : "concluida";
  await db.update(execucoes).set({ estado, erro: estado === "parada" ? "Parado pelo dono" : (erro ?? null), terminadaEm: sql`now()` }).where(eq(execucoes.id, ex.id));
  await db.update(sessoesAgente).set({ ultimoUsoEm: sql`now()` }).where(eq(sessoesAgente.id, ex.sessaoId));
  await anotar("fim", { estado, ...(estado !== "concluida" ? { erro: estado === "parada" ? "Parado pelo dono" : erro } : {}) });
}

// ---- aprovações (editar arquivo, rodar comando) ----

const ESPERA_APROVACAO_MS = 10 * 60_000;

/** Uma linha que diz o que o agente quer fazer (comando, arquivo…). */
export function resumoDoPedido(ferramenta: string, e: Record<string, unknown>): string {
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  if (ferramenta === "Bash" || ferramenta === "PowerShell") return s(e.command) || s(e.description);
  if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(ferramenta)) return s(e.file_path) || s(e.notebook_path);
  if (ferramenta === "WebFetch") return s(e.url);
  return JSON.stringify(e).slice(0, 200);
}

/**
 * O agente pede permissão: grava, avisa a tela e ESPERA a decisão do dono (ou parar, ou 10 min).
 * Usado pela ferramenta MCP de aprovação do Claude Code e pelo agente falso dos testes.
 */
export async function pedirAprovacao(execucaoId: number, ferramenta: string, entrada: Record<string, unknown>): Promise<{ permitida: boolean; motivo?: string }> {
  const db = await banco();
  const anotador = anotadores.get(execucaoId);
  if (!anotador) return { permitida: false, motivo: "Execução não está rodando" };
  const [a] = await db.insert(aprovacoes).values({ execucaoId, ferramenta, entrada }).returning({ id: aprovacoes.id });
  await anotador("aprovacao", { id: a.id, ferramenta, resumo: resumoDoPedido(ferramenta, entrada) });
  const limite = Date.now() + ESPERA_APROVACAO_MS;
  for (;;) {
    const [atual] = await db.select({ estado: aprovacoes.estado }).from(aprovacoes).where(eq(aprovacoes.id, a.id));
    if (atual?.estado === "permitida") return { permitida: true };
    if (atual?.estado === "negada") return { permitida: false, motivo: "O dono negou" };
    if (atual?.estado === "expirada") return { permitida: false, motivo: "Pedido expirado" };
    if (controles.get(execucaoId)?.signal.aborted || !anotadores.has(execucaoId)) return { permitida: false, motivo: "Execução parada" };
    if (Date.now() > limite) {
      await db.update(aprovacoes).set({ estado: "expirada", decididaEm: sql`now()` }).where(and(eq(aprovacoes.id, a.id), eq(aprovacoes.estado, "pendente")));
      await anotadores.get(execucaoId)?.("aprovacao-decidida", { id: a.id, estado: "expirada" });
      return { permitida: false, motivo: "Sem resposta do dono em 10 minutos" };
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** O dono decide na tela. Devolve false se já tinha sido decidida (ou expirou). */
export async function decidirAprovacao(id: number, permitir: boolean, usuarioId: number | null): Promise<boolean> {
  const db = await banco();
  const [a] = await db
    .update(aprovacoes)
    .set({ estado: permitir ? "permitida" : "negada", decididaPor: usuarioId, decididaEm: sql`now()` })
    .where(and(eq(aprovacoes.id, id), eq(aprovacoes.estado, "pendente")))
    .returning({ execucaoId: aprovacoes.execucaoId });
  if (!a) return false;
  await anotadores.get(a.execucaoId)?.("aprovacao-decidida", { id, estado: permitir ? "permitida" : "negada" });
  return true;
}

/** Aprovação com a guilda dela (para conferir acesso). */
export async function obterAprovacao(id: number) {
  const db = await banco();
  const [r] = await db
    .select({ a: aprovacoes, guilda: projetos.guilda })
    .from(aprovacoes)
    .innerJoin(execucoes, eq(execucoes.id, aprovacoes.execucaoId))
    .innerJoin(sessoesAgente, eq(sessoesAgente.id, execucoes.sessaoId))
    .innerJoin(projetos, eq(projetos.id, sessoesAgente.projetoId))
    .where(eq(aprovacoes.id, id));
  return r ?? null;
}

/** Parar: tira da fila ou mata o agente que está rodando. */
export async function parar(execucaoId: number): Promise<void> {
  const db = await banco();
  const [ex] = await db.select().from(execucoes).where(eq(execucoes.id, execucaoId));
  if (!ex) throw new Error("Execução não encontrada");
  if (ex.estado === "na_fila") {
    const [tirada] = await db
      .update(execucoes)
      .set({ estado: "parada", erro: "Parado pelo dono", terminadaEm: sql`now()` })
      .where(and(eq(execucoes.id, execucaoId), eq(execucoes.estado, "na_fila")))
      .returning();
    if (tirada) {
      const seq = ((await ultimoSeq(execucaoId)) ?? 0) + 1;
      const ev = { seq, tipo: "fim", dados: { estado: "parada", erro: "Parado pelo dono" } };
      await db.insert(eventosExecucao).values({ execucaoId, ...ev });
      emissor.emit(`ex:${execucaoId}`, ev);
      return;
    }
  }
  await db.update(execucoes).set({ pararPedido: true }).where(eq(execucoes.id, execucaoId));
  controles.get(execucaoId)?.abort();
}

/** Ao subir o servidor: o que estava rodando morreu junto com o processo anterior. */
export async function recuperarInterrompidas(): Promise<number> {
  const db = await banco();
  const presas = await db
    .update(execucoes)
    .set({ estado: "erro", erro: "Interrompida: o servidor reiniciou", terminadaEm: sql`now()` })
    .where(eq(execucoes.estado, "rodando"))
    .returning({ id: execucoes.id });
  for (const { id } of presas) {
    const seq = ((await ultimoSeq(id)) ?? 0) + 1;
    await db.insert(eventosExecucao).values({ execucaoId: id, seq, tipo: "fim", dados: { estado: "erro", erro: "Interrompida: o servidor reiniciou" } });
  }
  return presas.length;
}

/** Volta do trabalhador: despacha a fila e atende pedidos de parar (também de outro processo). */
export async function volta(): Promise<void> {
  const db = await banco();
  if (controles.size) {
    const pedidos = await db
      .select({ id: execucoes.id })
      .from(execucoes)
      .where(and(eq(execucoes.pararPedido, true), eq(execucoes.estado, "rodando"), inArray(execucoes.id, [...controles.keys()])));
    for (const { id } of pedidos) controles.get(id)?.abort();
  }
  await despachar();
}

// ---- leitura ----

async function ultimoSeq(execucaoId: number): Promise<number | null> {
  const db = await banco();
  const [r] = await db.select({ seq: eventosExecucao.seq }).from(eventosExecucao).where(eq(eventosExecucao.execucaoId, execucaoId)).orderBy(desc(eventosExecucao.seq)).limit(1);
  return r?.seq ?? null;
}

export async function eventosDesde(execucaoId: number, desde: number): Promise<EventoGravado[]> {
  const db = await banco();
  return db
    .select({ seq: eventosExecucao.seq, tipo: eventosExecucao.tipo, dados: eventosExecucao.dados })
    .from(eventosExecucao)
    .where(and(eq(eventosExecucao.execucaoId, execucaoId), gt(eventosExecucao.seq, desde)))
    .orderBy(asc(eventosExecucao.seq));
}

/** Execução com a guilda dela (para conferir acesso). */
export async function obterExecucao(execucaoId: number) {
  const db = await banco();
  const [r] = await db
    .select({ ex: execucoes, guilda: projetos.guilda })
    .from(execucoes)
    .innerJoin(sessoesAgente, eq(sessoesAgente.id, execucoes.sessaoId))
    .innerJoin(projetos, eq(projetos.id, sessoesAgente.projetoId))
    .where(eq(execucoes.id, execucaoId));
  return r ?? null;
}

export type ItemHistorico = {
  execucaoId: number;
  pedido: string;
  anexos: string[];
  estado: EstadoExecucao;
  erro: string | null;
  texto: string;
  ferramentas: { rotulo: string; detalhe?: string }[];
  aprovacoes: { id: number; ferramenta: string; resumo: string; estado: string }[];
  ultimoSeq: number;
  criadaEm: string;
};

/** Histórico de uma conversa: cada pedido com a resposta montada a partir dos eventos. */
export async function historico(sessaoId: number): Promise<ItemHistorico[]> {
  const db = await banco();
  const lista = await db.select().from(execucoes).where(eq(execucoes.sessaoId, sessaoId)).orderBy(asc(execucoes.id));
  if (!lista.length) return [];
  const evs = await db
    .select({ ex: eventosExecucao.execucaoId, seq: eventosExecucao.seq, tipo: eventosExecucao.tipo, dados: eventosExecucao.dados })
    .from(eventosExecucao)
    .where(inArray(eventosExecucao.execucaoId, lista.map((e) => e.id)))
    .orderBy(asc(eventosExecucao.execucaoId), asc(eventosExecucao.seq));
  return lista.map((e) => {
    const meus = evs.filter((v) => v.ex === e.id);
    const aps = new Map<number, { id: number; ferramenta: string; resumo: string; estado: string }>();
    for (const v of meus) {
      if (v.tipo === "aprovacao") aps.set(Number(v.dados.id), { id: Number(v.dados.id), ferramenta: String(v.dados.ferramenta), resumo: String(v.dados.resumo ?? ""), estado: "pendente" });
      if (v.tipo === "aprovacao-decidida") {
        const x = aps.get(Number(v.dados.id));
        if (x) x.estado = String(v.dados.estado);
      }
    }
    // a execução acabou: o que ficou pendente expirou
    if (!ESTADOS_ATIVOS.includes(e.estado)) for (const x of aps.values()) if (x.estado === "pendente") x.estado = "expirada";
    return {
      aprovacoes: [...aps.values()],
      execucaoId: e.id,
      pedido: e.pedido,
      anexos: e.anexos ?? [],
      estado: e.estado,
      erro: e.erro,
      texto: meus.filter((v) => v.tipo === "texto").map((v) => String(v.dados.v ?? "")).join(""),
      ferramentas: meus.filter((v) => v.tipo === "ferramenta").map((v) => ({ rotulo: String(v.dados.rotulo ?? v.dados.nome ?? ""), ...(v.dados.detalhe ? { detalhe: String(v.dados.detalhe) } : {}) })),
      ultimoSeq: meus.at(-1)?.seq ?? 0,
      criadaEm: e.criadaEm.toISOString(),
    };
  });
}

// ---- consumo (comando /consumo e o indicador da barra do topo) ----

export async function resumoConsumo() {
  const db = await banco();
  const hoje = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())}T00:00:00-03:00`);
  const semana = new Date(hoje.getTime() - 6 * 24 * 3600_000);
  const somar = async (desde: Date) =>
    db
      .select({
        provedor: consumo.provedor,
        modelo: consumo.modelo,
        entrada: sql<number>`sum(${consumo.entrada})::int`,
        saida: sql<number>`sum(${consumo.saida})::int`,
        cache: sql<number>`sum(${consumo.cacheLeitura} + ${consumo.cacheCriacao})::int`,
        custo: sql<number>`coalesce(sum(${consumo.custoEquivUsd}), 0)::float`,
        execucoes: sql<number>`count(distinct ${consumo.execucaoId})::int`,
      })
      .from(consumo)
      .where(gt(consumo.criadoEm, desde))
      .groupBy(consumo.provedor, consumo.modelo);
  const [dia, sete, janelas] = await Promise.all([somar(hoje), somar(semana), db.select().from(limites)]);
  return { hoje: dia, semana: sete, limites: janelas.map((l) => ({ provedor: l.provedor, janela: l.janela, utilizacao: l.utilizacao, renovaEm: l.renovaEm?.toISOString() ?? null, estado: l.estado, atualizadoEm: l.atualizadoEm.toISOString() })) };
}
