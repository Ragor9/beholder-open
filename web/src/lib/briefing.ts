import "server-only";
import { agendaDaGuilda, agendaDisponivel, convocacoes, type Convocacao } from "./agenda";
import { contexto } from "@/componentes/rotulos";
import { listarAbertas, listarCorvos, listarCumpridas, listarSugeridas } from "./missoes";
import { emEspera } from "./status";
import { hora, inicioDoDiaSP, situacaoPrazo } from "./tempo";

// Briefing do dia, montado por código (sem IA):
// - manhã: convocações, as 3 do dia (missões e tarefas), prazos, sugestões e corvos;
// - tarde: o que foi cumprido, o que fica para amanhã e a agenda de amanhã.

export type Tipo = "manha" | "tarde";
export type Item = { texto: string; href?: string; alerta?: boolean };
export type Secao = { titulo: string; itens: Item[] };
export type Briefing = { tipo: Tipo; titulo: string; resumo: string; secoes: Secao[] };

const DIA_MS = 86_400_000;

/** Minutos desde a meia-noite em Brasília e o dia da semana (0 = domingo). */
export function relogioSP(agora = new Date()) {
  const meiaNoite = inicioDoDiaSP(agora);
  return {
    minutos: Math.floor((agora.getTime() - meiaNoite.getTime()) / 60_000),
    diaSemana: new Date(meiaNoite.getTime() + 12 * 3_600_000).getUTCDay(),
  };
}

/** Qual briefing faz sentido mostrar agora no Salão (manhã até 13h, tarde a partir de 16h30). */
export function briefingDaHora(agora = new Date()): Tipo | null {
  const { minutos } = relogioSP(agora);
  if (minutos >= 5 * 60 && minutos < 13 * 60) return "manha";
  if (minutos >= 16 * 60 + 30) return "tarde";
  return null;
}

async function agendaEntre(guilda: string, de: Date, ate: Date): Promise<Convocacao[]> {
  if (!agendaDisponivel()) return [];
  const conta = await agendaDaGuilda(guilda).catch(() => null);
  if (!conta) return [];
  return (await convocacoes(conta, de, ate).catch(() => [])).filter((e) => !e.diaInteiro);
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export async function montarBriefing(guilda: string, tipo: Tipo, agora = new Date()): Promise<Briefing> {
  const hoje = inicioDoDiaSP(agora);
  const amanha = new Date(hoje.getTime() + DIA_MS);
  const [abertas, sugestoes, corvos] = await Promise.all([listarAbertas(guilda), listarSugeridas(guilda), listarCorvos(guilda)]);
  const ficha = (id: number) => `/${guilda}/missao/${id}`;

  if (tipo === "manha") {
    const reunioes = (await agendaEntre(guilda, hoje, amanha)).filter((e) => e.fim.getTime() > agora.getTime());
    const doDia = abertas.filter((m) => !emEspera(m.status)).slice(0, 3);
    const prazos = abertas.filter((m) => situacaoPrazo(m.prazo)?.texto === "vence hoje" || situacaoPrazo(m.prazo)?.atrasada);
    const novas = sugestoes.filter((s) => s.criadaEm.getTime() > hoje.getTime() - 15 * 3_600_000); // desde ontem às 9h
    const corvosHoje = corvos.filter((c) => !c.disparadoEm && c.quando.getTime() >= hoje.getTime() && c.quando.getTime() < amanha.getTime());

    const secoes: Secao[] = [];
    if (reunioes.length)
      secoes.push({
        titulo: `Reuniões · ${reunioes.length}`,
        itens: reunioes.map((e) => ({ texto: `${hora(e.inicio)} · ${e.titulo}`, href: e.meet ?? `/${guilda}/calendario` })),
      });
    if (doDia.length)
      secoes.push({
        titulo: "As 3 do dia",
        itens: doDia.map((m) => ({ texto: `${m.rank} · ${m.titulo}`, href: ficha(m.id), alerta: m.rank === "S" })),
      });
    if (prazos.length)
      secoes.push({
        titulo: `Prazos · ${prazos.length}`,
        itens: prazos.map((m) => ({ texto: `${m.titulo} · ${situacaoPrazo(m.prazo)?.texto}`, href: ficha(m.id), alerta: true })),
      });
    if (sugestoes.length)
      secoes.push({
        titulo: `Sugestões esperando · ${sugestoes.length}${novas.length ? ` (${novas.length} novas)` : ""}`,
        itens: sugestoes
          .filter((s) => s.rank === "S")
          .slice(0, 3)
          .map((s): Item => ({ texto: `S · ${s.titulo} · ${contexto(s)}`, href: ficha(s.id), alerta: true }))
          .concat([{ texto: "Abrir as sugestões em Chamados", href: `/${guilda}/quadro?tipo=missoes` }]),
      });
    if (corvosHoje.length)
      secoes.push({ titulo: `Lembretes de hoje · ${corvosHoje.length}`, itens: corvosHoje.map((c) => ({ texto: `${hora(c.quando)} · ${c.texto}` })) });

    const partes = [
      reunioes.length ? `${plural(reunioes.length, "reunião", "reuniões")} (1ª ${hora(reunioes[0].inicio)})` : "sem reuniões",
      doDia[0] ? `começar por: ${doDia[0].titulo}` : "nada pendente",
      prazos.length ? plural(prazos.length, "prazo vencendo", "prazos vencendo") : "",
      sugestoes.length ? plural(sugestoes.length, "sugestão", "sugestões") : "",
    ].filter(Boolean);
    return { tipo, titulo: "Briefing da manhã", resumo: partes.join(" · "), secoes };
  }

  // tarde
  const cumpridas = (await listarCumpridas(guilda, 50)).filter((m) => m.cumpridaEm && m.cumpridaEm.getTime() >= hoje.getTime());
  const ficam = abertas.filter((m) => m.status === "em_curso" || situacaoPrazo(m.prazo)?.texto === "vence hoje" || situacaoPrazo(m.prazo)?.atrasada);
  const reunioesAmanha = await agendaEntre(guilda, amanha, new Date(amanha.getTime() + DIA_MS));
  const corvosAmanha = corvos.filter((c) => !c.disparadoEm && c.quando.getTime() >= amanha.getTime() && c.quando.getTime() < amanha.getTime() + DIA_MS);
  const primeiraDeAmanha = abertas.find((m) => !emEspera(m.status) && m.status !== "em_curso") ?? abertas[0];

  const secoes: Secao[] = [];
  secoes.push({
    titulo: `Concluídas hoje · ${cumpridas.length}`,
    itens: cumpridas.length ? cumpridas.slice(0, 6).map((m) => ({ texto: m.titulo, href: ficha(m.id) })) : [{ texto: "Nenhuma hoje. Amanhã é outro dia." }],
  });
  if (ficam.length)
    secoes.push({
      titulo: `Ficam para amanhã · ${ficam.length}`,
      itens: ficam.map((m) => ({ texto: `${m.rank} · ${m.titulo}${m.status === "em_curso" ? " · em atendimento" : ""}`, href: ficha(m.id), alerta: m.rank === "S" })),
    });
  if (primeiraDeAmanha)
    secoes.push({ titulo: "Para começar amanhã", itens: [{ texto: `${primeiraDeAmanha.rank} · ${primeiraDeAmanha.titulo}`, href: ficha(primeiraDeAmanha.id) }] });
  if (reunioesAmanha.length)
    secoes.push({ titulo: `Reuniões de amanhã · ${reunioesAmanha.length}`, itens: reunioesAmanha.map((e) => ({ texto: `${hora(e.inicio)} · ${e.titulo}` })) });
  if (corvosAmanha.length)
    secoes.push({ titulo: `Lembretes de amanhã · ${corvosAmanha.length}`, itens: corvosAmanha.map((c) => ({ texto: `${hora(c.quando)} · ${c.texto}` })) });

  const partes = [
    plural(cumpridas.length, "concluída", "concluídas"),
    ficam.length ? `${ficam.length} para amanhã` : "",
    reunioesAmanha.length ? `amanhã ${plural(reunioesAmanha.length, "reunião", "reuniões")} (1ª ${hora(reunioesAmanha[0].inicio)})` : "",
  ].filter(Boolean);
  return { tipo, titulo: "Fechamento do dia", resumo: partes.join(" · "), secoes };
}
