"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import * as A from "@/lib/acesso";
import { exigir } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import * as C from "@/lib/cronica";
import * as M from "@/lib/missoes";
import { apagarAnotacao, criarAnotacao } from "@/lib/anotacoes";
import { STATUS_ABERTOS, type StatusAberto } from "@/lib/status";

// Server Actions das telas. TODA ação começa com exigir(<permissão>): o servidor recusa o
// que o papel do usuário não permite, independentemente do que a tela mostrou.
// (scripts/checar-permissoes.mts confere isso em cada ação exportada daqui.)

function guildaValida(g: string) {
  if (!ehGuilda(g)) throw new Error("Espaço de trabalho desconhecido");
  return g;
}

function texto(f: FormData, campo: string) {
  const v = f.get(campo);
  return typeof v === "string" ? v : undefined;
}

function mensagem(e: unknown): string {
  if (e && typeof e === "object" && "issues" in e && Array.isArray((e as { issues: unknown[] }).issues)) {
    const primeiro = (e as { issues: { message?: string }[] }).issues[0];
    return primeiro?.message ?? "Dados inválidos";
  }
  return e instanceof Error ? e.message : "Algo deu errado";
}

export type EstadoForm = { erro?: string; ok?: boolean };

// ---- missões ----

export async function capturarAcao(guilda: string, conteudo: string) {
  await exigir("missoes.editar");
  const t = conteudo.trim();
  if (!t) return;
  await M.capturar(guildaValida(guilda), t);
  refresh();
}

export async function cumprirAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.cumprirMissao(guildaValida(guilda), id);
  refresh();
}

export async function cumprirEVoltarAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.cumprirMissao(guildaValida(guilda), id);
  redirect(`/${guilda}`);
}

export async function apagarMissaoAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.apagarMissao(guildaValida(guilda), id);
  redirect(`/${guilda}/quadro`);
}

/** Na área de trabalho: apaga e atualiza a mesa (o quadro da missão se fecha sozinho). */
export async function apagarMissaoNaMesaAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.apagarMissao(guildaValida(guilda), id);
  refresh();
}

export async function partirEmJornadaAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.iniciarMissao(guildaValida(guilda), id);
  redirect(`/${guilda}/jornada/${id}`);
}

export async function mudarStatusAcao(guilda: string, id: number, status: StatusAberto) {
  if (!STATUS_ABERTOS.includes(status)) throw new Error("Status inválido");
  await exigir("missoes.editar");
  await M.atualizarMissao(guildaValida(guilda), id, { status });
  refresh();
}

/**
 * Task solta numa lista de prioridade (D-46): troca o rank. Se estava em atendimento, volta para a
 * fila — sair da grade de cima é parar de atender. As esperas continuam esperando.
 */
export async function moverParaPrioridadeAcao(guilda: string, id: number, rank: "S" | "A" | "B" | "C") {
  if (!["S", "A", "B", "C"].includes(rank)) throw new Error("Prioridade inválida");
  await exigir("missoes.editar");
  const g = guildaValida(guilda);
  const atual = await M.obterMissao(g, id);
  if (!atual) throw new Error(`Task ${id} não encontrada`);
  await M.atualizarMissao(g, id, atual.missao.status === "em_curso" ? { rank, status: "a_fazer" } : { rank });
  refresh();
}

export async function criarMissaoAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    await M.criarMissao({
      guilda: guildaValida(guilda),
      titulo: texto(f, "titulo") ?? "",
      rank: (texto(f, "rank") as "S" | "A" | "B" | "C") ?? "C",
      origem: (texto(f, "origem") as M.NovaMissao["origem"]) ?? "propria",
      vinculo: texto(f, "vinculo"),
      solicitante: texto(f, "solicitante"),
      area: texto(f, "area"),
      canal: texto(f, "canal"),
      procedencia: texto(f, "procedencia"),
      prazo: texto(f, "prazo"),
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function editarMissaoAcao(guilda: string, id: number, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    await M.atualizarMissao(guildaValida(guilda), id, {
      titulo: texto(f, "titulo"),
      rank: texto(f, "rank") as "S" | "A" | "B" | "C" | undefined,
      origem: texto(f, "origem") as M.NovaMissao["origem"] | undefined,
      vinculo: texto(f, "vinculo"),
      solicitante: texto(f, "solicitante"),
      area: texto(f, "area"),
      canal: texto(f, "canal"),
      prazo: texto(f, "prazo"),
      triagem: false,
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function salvarProcedenciaAcao(guilda: string, id: number, procedencia: string) {
  await exigir("missoes.editar");
  await M.atualizarMissao(guildaValida(guilda), id, { procedencia });
  refresh();
}

export async function salvarNotasAcao(guilda: string, id: number, notas: string) {
  await exigir("missoes.editar");
  await M.atualizarMissao(guildaValida(guilda), id, { notas });
  refresh();
}

/** Acompanhamento (D-47): a anotação entra como mensagem, com o nome de quem enviou e a hora. */
export async function enviarAnotacaoAcao(guilda: string, missaoId: number, texto: string): Promise<{ erro?: string }> {
  const u = await exigir("missoes.editar");
  try {
    await criarAnotacao({ guilda: guildaValida(guilda), missaoId, texto, tipoAutor: "pessoa", autor: u.nome, usuarioId: u.id });
  } catch (e) {
    return { erro: e instanceof Error && "issues" in e ? "Escreva a anotação (até 20 mil caracteres)" : e instanceof Error ? e.message : "Falhou" };
  }
  refresh();
  return {};
}

export async function apagarAnotacaoAcao(guilda: string, id: number) {
  const u = await exigir("missoes.editar");
  await apagarAnotacao(guildaValida(guilda), id, { usuarioId: u.id, qualquer: u.papel === "administrador" });
  refresh();
}

export async function aceitarSugestaoAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.atualizarMissao(guildaValida(guilda), id, { status: "a_fazer", triagem: false });
  refresh();
}

export async function ignorarSugestaoAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  await M.atualizarMissao(guildaValida(guilda), id, { status: "ignorada" });
  refresh();
}

export async function sincronizarAgoraAcao(): Promise<{ acompanhados: number; encerrados: number; erro?: string }> {
  await exigir("glpi.sincronizar");
  const { sincronizarChamados } = await import("@/lib/sincronizar-glpi");
  const r = await sincronizarChamados();
  refresh();
  return { acompanhados: r.acompanhados, encerrados: r.encerrados, erro: r.erro };
}

// ---- relatório quinzenal: revisão e fechamento (D-40) ----

export async function editarRelatorioAcao(guilda: string, id: number, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("cronica.editar");
    await C.editarRelatorio(guildaValida(guilda), id, texto(f, "titulo") ?? "", texto(f, "texto") ?? "");
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function fecharRelatorioAcao(guilda: string, id: number, fechar: boolean) {
  await exigir("cronica.editar");
  await C.fecharRelatorio(guildaValida(guilda), id, Boolean(fechar));
  refresh();
}

// ---- sessões de IA (D-39) ----

export async function indexarSessoesAcao() {
  await exigir("escriba.usar");
  const S = await import("@/lib/sessoes-ia");
  const n = await S.indexarSessoes(true);
  refresh();
  return n;
}

export async function vincularSessaoAcao(guilda: string, id: number, alvo: string): Promise<EstadoForm> {
  try {
    await exigir("escriba.usar");
    const [tipo, n] = String(alvo).split(":");
    if ((tipo !== "missao" && tipo !== "desenvolvimento") || !/^\d+$/.test(n ?? "")) throw new Error("Escolha uma atividade");
    const S = await import("@/lib/sessoes-ia");
    await S.vincular(guildaValida(guilda), id, tipo, Number(n));
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function desvincularSessaoAcao(guilda: string, id: number, tipo: "missao" | "desenvolvimento", alvoId: number) {
  await exigir("escriba.usar");
  if (tipo !== "missao" && tipo !== "desenvolvimento") throw new Error("Tipo inválido");
  const S = await import("@/lib/sessoes-ia");
  await S.desvincular(guildaValida(guilda), id, tipo, alvoId);
  refresh();
}

export async function estadoSessaoAcao(guilda: string, id: number, estado: "nova" | "organizada" | "arquivada") {
  await exigir("escriba.usar");
  if (!["nova", "organizada", "arquivada"].includes(estado)) throw new Error("Estado inválido");
  const S = await import("@/lib/sessoes-ia");
  await S.mudarEstadoSessao(guildaValida(guilda), id, estado);
  refresh();
}

export async function sugerirResumoSessaoAcao(guilda: string, id: number) {
  await exigir("escriba.usar");
  const S = await import("@/lib/sessoes-ia");
  try {
    const resumo = await S.sugerirResumo(guildaValida(guilda), id);
    refresh();
    return { resumo };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function salvarResumoSessaoAcao(guilda: string, id: number, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("escriba.usar");
    const S = await import("@/lib/sessoes-ia");
    await S.salvarResumo(guildaValida(guilda), id, {
      tentativa: texto(f, "tentativa"),
      hipotese: texto(f, "hipotese"),
      descoberta: texto(f, "descoberta"),
      decisao: texto(f, "decisao"),
      resultado: texto(f, "resultado"),
    });
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function sessaoAoDiarioAcao(guilda: string, id: number): Promise<EstadoForm> {
  try {
    await exigir("escriba.usar");
    await exigir("cronica.editar");
    const S = await import("@/lib/sessoes-ia");
    await S.enviarAoDiario(guildaValida(guilda), id);
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function conversaSessaoAcao(guilda: string, id: number) {
  await exigir("escriba.usar");
  const S = await import("@/lib/sessoes-ia");
  try {
    return await S.conversaDaSessao(guildaValida(guilda), id);
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

// ---- desenvolvimento (D-38) ----

export async function criarDesenvolvimentoAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm & { id?: number }> {
  try {
    await exigir("missoes.editar");
    const D = await import("@/lib/desenvolvimento");
    const id = await D.criarDesenvolvimento(guildaValida(guilda), texto(f, "titulo") ?? "", texto(f, "objetivo"));
    refresh();
    return { ok: true, id };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function desenvolvimentoDeTaskAcao(guilda: string, missaoId: number): Promise<{ id?: number; erro?: string }> {
  await exigir("missoes.editar");
  const D = await import("@/lib/desenvolvimento");
  try {
    const id = await D.desenvolvimentoDeTask(guildaValida(guilda), missaoId);
    refresh();
    return { id };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function criarArtefatoAcao(guilda: string, lig: { missaoId?: number; desenvolvimentoId?: number }, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    const { criarArtefato, LIMITE_ARTEFATO } = await import("@/lib/artefatos");
    const arq = f.get("arquivo");
    let html = typeof f.get("html") === "string" ? String(f.get("html")) : "";
    let titulo = texto(f, "titulo") ?? "";
    if (arq instanceof File && arq.size > 0) {
      if (arq.size > LIMITE_ARTEFATO) return { erro: "O HTML passa de 2 MB" };
      if (!/.html?$/i.test(arq.name)) return { erro: "Envie um arquivo .html" };
      html = await arq.text();
      titulo ||= arq.name.replace(/.html?$/i, "");
    }
    const ligacao = lig.missaoId ? { missaoId: Number(lig.missaoId) } : lig.desenvolvimentoId ? { desenvolvimentoId: Number(lig.desenvolvimentoId) } : null;
    if (!ligacao) return { erro: "Sem item para ligar" };
    await criarArtefato(guildaValida(guilda), ligacao, { titulo, finalidade: texto(f, "finalidade") ?? "outro", provedor: texto(f, "provedor") ?? "manual", html });
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function removerArtefatoAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  const { removerArtefato } = await import("@/lib/artefatos");
  await removerArtefato(guildaValida(guilda), Number(id));
  refresh();
}

export async function mudarEtapaAcao(guilda: string, id: number, etapa: string) {
  await exigir("missoes.editar");
  const D = await import("@/lib/desenvolvimento");
  await D.mudarEtapa(guildaValida(guilda), id, etapa as never);
  refresh();
}

export async function salvarSecaoDevAcao(guilda: string, id: number, chave: string, conteudo: string): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    const D = await import("@/lib/desenvolvimento");
    await D.salvarSecao(guildaValida(guilda), id, chave, String(conteudo ?? ""));
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function salvarDadosDevAcao(guilda: string, id: number, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    const D = await import("@/lib/desenvolvimento");
    await D.salvarDados(guildaValida(guilda), id, { titulo: texto(f, "titulo") ?? "", impedimento: texto(f, "impedimento") ?? "" });
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function salvarGithubDevAcao(guilda: string, id: number, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("missoes.editar");
    const D = await import("@/lib/desenvolvimento");
    await D.salvarGithub(guildaValida(guilda), id, {
      repositorio: texto(f, "repositorio") ?? "",
      branch: texto(f, "branch") ?? "",
      pr: texto(f, "pr") ?? "",
      commits: texto(f, "commits") ?? "",
    });
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function apagarDesenvolvimentoAcao(guilda: string, id: number) {
  await exigir("missoes.editar");
  const D = await import("@/lib/desenvolvimento");
  await D.apagarDesenvolvimento(guildaValida(guilda), id);
  refresh();
}

// ---- chamados do GLPI (D-37): filtro colado do GLPI → escolha → cards ----

export async function salvarFiltroGlpiAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    const u = await exigir("glpi.sincronizar");
    const { salvarFiltro } = await import("@/lib/chamados");
    await salvarFiltro(u.id, guildaValida(guilda), texto(f, "nome") ?? "", texto(f, "link") ?? "");
    refresh();
    return { ok: true };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function apagarFiltroGlpiAcao(id: number) {
  const u = await exigir("glpi.sincronizar");
  const { apagarFiltro } = await import("@/lib/chamados");
  await apagarFiltro(u.id, id);
  refresh();
}

export async function buscarChamadosAcao(guilda: string, filtroId: number) {
  const u = await exigir("glpi.sincronizar");
  const { buscarComFiltro } = await import("@/lib/chamados");
  try {
    return await buscarComFiltro(u.id, guildaValida(guilda), filtroId);
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function acompanharChamadosAcao(guilda: string, filtroId: number, numeros: number[]) {
  const u = await exigir("missoes.editar");
  await exigir("glpi.sincronizar");
  const { acompanharChamados } = await import("@/lib/chamados");
  try {
    const destinos = await acompanharChamados(u.id, guildaValida(guilda), filtroId, Array.isArray(numeros) ? numeros.map(Number) : []);
    refresh();
    return { destinos };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function painelChamadosAcao(guilda: string) {
  await exigir("glpi.sincronizar");
  const { painelDeChamados } = await import("@/lib/chamados");
  try {
    return await painelDeChamados(guildaValida(guilda));
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function acompanharDoPainelAcao(guilda: string, numeros: number[]) {
  await exigir("missoes.editar");
  await exigir("glpi.sincronizar");
  const { acompanharDoPainel } = await import("@/lib/chamados");
  try {
    const destinos = await acompanharDoPainel(guildaValida(guilda), Array.isArray(numeros) ? numeros.map(Number) : []);
    refresh();
    return { destinos };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

// ---- corvos ----

export async function criarCorvoAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("corvos.editar");
    const quando = texto(f, "quando");
    if (!quando) return { erro: "Diga quando o lembrete deve tocar" };
    const rep = texto(f, "repeticao");
    await M.criarCorvo({
      guilda: guildaValida(guilda),
      texto: texto(f, "texto") ?? "",
      // datetime-local vem sem fuso: é horário de Brasília
      quando: `${quando}:00-03:00`,
      repeticao: rep ? (rep as "diaria" | "semanal" | "quinzenal" | "mensal") : null,
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function removerCorvoAcao(guilda: string, id: number) {
  await exigir("corvos.editar");
  await M.removerCorvo(guildaValida(guilda), id);
  refresh();
}

// ---- contas ----

export async function salvarAgendaAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("contas.gerir");
    const { salvarAgenda } = await import("@/lib/agenda");
    await salvarAgenda(guildaValida(guilda), texto(f, "endereco") ?? "", texto(f, "rotulo") ?? "");
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function salvarEmailTrabalhoAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    const u = await exigir("contas.gerir");
    const { salvarEmailDeTrabalho } = await import("@/lib/conta-trabalho");
    await salvarEmailDeTrabalho(u.id, guildaValida(guilda), texto(f, "email") ?? "");
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function removerAgendaAcao(guilda: string) {
  await exigir("contas.gerir");
  const { removerAgenda } = await import("@/lib/agenda");
  await removerAgenda(guildaValida(guilda));
  refresh();
}

// ---- crônica ----

export async function registrarFeitoAcao(guilda: string, _: EstadoForm, f: FormData): Promise<EstadoForm> {
  try {
    await exigir("cronica.editar");
    await C.registrarFeito({
      guilda: guildaValida(guilda),
      texto: String(f.get("texto") ?? ""),
      dia: String(f.get("dia") ?? "") || undefined,
      situacao: f.get("andamento") ? "em_andamento" : "finalizado",
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  refresh();
  return { ok: true };
}

export async function situacaoFeitoAcao(guilda: string, id: number, situacao: "finalizado" | "em_andamento") {
  await exigir("cronica.editar");
  await C.atualizarFeito(guildaValida(guilda), id, { situacao });
  refresh();
}

export async function removerFeitoAcao(guilda: string, id: number) {
  await exigir("cronica.editar");
  await C.removerFeito(guildaValida(guilda), id);
  refresh();
}

// ---- pessoas (criar, papel, senha: /api/pessoas) ----

/**
 * "Ver como visualizador": o administrador confere o que o visualizador enxerga.
 * Exige só estar logado: o cookie apenas REBAIXA o papel (src/lib/acesso.ts), nunca promove,
 * e é o único caminho de volta para quem está simulando.
 */
export async function verComoAcao(papel: "visualizador" | null) {
  const u = await A.usuarioAtual();
  if (!u || u.papelReal !== "administrador") throw new A.ErroAcesso("sem_permissao", "Só o administrador simula outro papel");
  const c = await cookies();
  if (papel) c.set(A.COOKIE_VER_COMO, papel, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 8 });
  else c.delete(A.COOKIE_VER_COMO);
  refresh();
}
