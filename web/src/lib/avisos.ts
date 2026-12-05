import "server-only";
import { and, eq, isNull, lt, lte } from "drizzle-orm";
import webpush from "web-push";
import { banco, schema } from "@/db";
import { agendaDaGuilda, agendaDisponivel, convocacoes } from "./agenda";
import { GUILDAS, guildaPorSlug } from "./guildas";
import { montarBriefing, relogioSP, type Tipo } from "./briefing";
import { proximaOcorrencia } from "./repeticao";
import { hojeSP, hora } from "./tempo";

// Avisos por Web Push: corvos na hora marcada e convocações 10 minutos antes.
// Chaves VAPID em GUILDBOARD_VAPID_PUBLICA / _PRIVADA (a privada nunca sai do servidor).

const PUBLICA = process.env.GUILDBOARD_VAPID_PUBLICA ?? "";
const PRIVADA = process.env.GUILDBOARD_VAPID_PRIVADA ?? "";
const SUJEITO = process.env.GUILDBOARD_VAPID_SUJEITO ?? "mailto:admin@exemplo.com";

export function avisosConfigurados(): boolean {
  return Boolean(PUBLICA && PRIVADA);
}

export function chavePublica(): string | null {
  return PUBLICA || null;
}

let configurado = false;
function configurar() {
  if (!configurado && avisosConfigurados()) {
    webpush.setVapidDetails(SUJEITO, PUBLICA, PRIVADA);
    configurado = true;
  }
}

export type Inscricao = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function inscrever(i: Inscricao, aparelho: string | null) {
  if (!/^https:\/\//.test(i.endpoint) || i.endpoint.length > 1000) throw new Error("Endereço de aviso inválido");
  if (!i.keys?.p256dh || !i.keys?.auth) throw new Error("Inscrição sem chaves");
  const db = await banco();
  await db
    .insert(schema.inscricoesPush)
    .values({ endpoint: i.endpoint, p256dh: i.keys.p256dh, auth: i.keys.auth, aparelho: aparelho?.slice(0, 120) ?? null })
    .onConflictDoUpdate({ target: schema.inscricoesPush.endpoint, set: { p256dh: i.keys.p256dh, auth: i.keys.auth, aparelho: aparelho?.slice(0, 120) ?? null } });
}

export async function desinscrever(endpoint: string) {
  const db = await banco();
  await db.delete(schema.inscricoesPush).where(eq(schema.inscricoesPush.endpoint, endpoint));
}

export async function contarAparelhos(): Promise<number> {
  const db = await banco();
  return (await db.select({ id: schema.inscricoesPush.id }).from(schema.inscricoesPush)).length;
}

export type Aviso = { titulo: string; corpo: string; url: string; etiqueta?: string; insistir?: boolean };

/** Manda para todos os aparelhos inscritos. Inscrição que o navegador descartou é apagada. */
export async function enviarParaTodos(aviso: Aviso): Promise<{ enviados: number; falhas: number }> {
  configurar();
  if (!configurado) return { enviados: 0, falhas: 0 };
  const db = await banco();
  const inscricoes = await db.select().from(schema.inscricoesPush);
  let enviados = 0;
  let falhas = 0;
  await Promise.all(
    inscricoes.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(aviso), {
          TTL: 3600,
          urgency: aviso.insistir ? "high" : "normal",
        });
        enviados++;
      } catch (e) {
        falhas++;
        const codigo = (e as { statusCode?: number }).statusCode;
        if (codigo === 404 || codigo === 410) await db.delete(schema.inscricoesPush).where(eq(schema.inscricoesPush.id, s.id));
      }
    }),
  );
  return { enviados, falhas };
}

const ATRASO_MS = 30 * 60_000;

/** Uma volta do agendador. Sem aparelho inscrito, não faz nada: os corvos esperam. */
export async function rodarAgendaDeAvisos(agora = new Date()): Promise<{ corvos: number; convocacoes: number }> {
  if (!avisosConfigurados() || (await contarAparelhos()) === 0) return { corvos: 0, convocacoes: 0 };
  const db = await banco();
  let nCorvos = 0;
  let nConv = 0;

  // 1. corvos vencidos
  const vencidos = await db
    .select()
    .from(schema.corvos)
    .where(and(isNull(schema.corvos.disparadoEm), lte(schema.corvos.quando, agora)));
  for (const c of vencidos) {
    const atrasado = agora.getTime() - c.quando.getTime() > ATRASO_MS;
    await enviarParaTodos({
      titulo: `Corvo${atrasado ? " (atrasado)" : ""} · ${guildaPorSlug(c.guilda)?.nome ?? c.guilda}`,
      corpo: c.texto,
      url: c.missaoId ? `/${c.guilda}/missao/${c.missaoId}` : `/${c.guilda}/corvos`,
      etiqueta: `corvo-${c.id}`,
      insistir: true,
    });
    nCorvos++;
    if (c.repeticao) {
      await db.update(schema.corvos).set({ quando: proximaOcorrencia(c.quando, c.repeticao, agora) }).where(eq(schema.corvos.id, c.id));
    } else {
      await db.update(schema.corvos).set({ disparadoEm: agora }).where(eq(schema.corvos.id, c.id));
    }
  }

  // 2. convocações que começam nos próximos 10 minutos
  if (agendaDisponivel()) {
    for (const g of GUILDAS) {
      const agenda = await agendaDaGuilda(g.slug).catch(() => null);
      if (!agenda) continue;
      const eventos = await convocacoes(agenda, agora, new Date(agora.getTime() + 11 * 60_000)).catch(() => []);
      for (const e of eventos) {
        if (e.diaInteiro || e.inicio.getTime() < agora.getTime()) continue;
        const chave = `conv:${g.slug}:${e.id}:${e.inicio.toISOString()}`;
        const inserido = await db.insert(schema.avisosEnviados).values({ chave }).onConflictDoNothing().returning();
        if (!inserido.length) continue; // já avisado
        const min = Math.max(0, Math.round((e.inicio.getTime() - agora.getTime()) / 60_000));
        await enviarParaTodos({
          titulo: `Reunião às ${hora(e.inicio)}${min ? ` · em ${min} min` : ""}`,
          corpo: e.titulo + (e.local ? ` · ${e.local}` : ""),
          url: e.meet ?? `/${g.slug}/calendario`,
          etiqueta: chave,
          insistir: true,
        });
        nConv++;
      }
    }
  }

  // 3. briefing: manhã às 7h30 (até 11h) e fechamento às 17h30 (até 20h), dias úteis
  const { minutos, diaSemana } = relogioSP(agora);
  const janela: Tipo | null =
    diaSemana >= 1 && diaSemana <= 5
      ? minutos >= 7 * 60 + 30 && minutos < 11 * 60
        ? "manha"
        : minutos >= 17 * 60 + 30 && minutos < 20 * 60
          ? "tarde"
          : null
      : null;
  if (janela) {
    const guildasBriefing = (process.env.GUILDBOARD_BRIEFING_GUILDAS ?? "trabalho").split(",").map((s) => s.trim()).filter(Boolean);
    for (const g of guildasBriefing) {
      const chave = `briefing:${janela}:${hojeSP(agora)}:${g}`;
      const inserido = await db.insert(schema.avisosEnviados).values({ chave }).onConflictDoNothing().returning();
      if (!inserido.length) continue;
      const b = await montarBriefing(g, janela, agora).catch(() => null);
      if (!b) continue;
      await enviarParaTodos({
        titulo: janela === "manha" ? "Bom dia · briefing de hoje" : "Fechamento do dia",
        corpo: b.resumo,
        url: `/${g}`,
        etiqueta: chave,
      });
    }
  }

  await db.delete(schema.avisosEnviados).where(lt(schema.avisosEnviados.enviadoEm, new Date(agora.getTime() - 2 * 86_400_000)));
  return { corvos: nCorvos, convocacoes: nConv };
}
