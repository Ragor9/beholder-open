import "server-only";
import { and, eq } from "drizzle-orm";
import ICAL from "ical.js";
import { banco, schema } from "@/db";
import type { ContaConectada } from "@/db/schema";
import { cifrar, cofreConfigurado, decifrar } from "./cofre";

// Agenda pelo "endereço secreto em formato iCal": só leitura, sem app registrado
// no Google. Quem tem o endereço vê a agenda, por isso ele fica cifrado e nunca
// aparece em tela, log ou auditoria. Remover apaga o endereço daqui; para invalidar
// o link de vez, redefina-o nas configurações da agenda.

const HOSTS = ["calendar.google.com", "outlook.office365.com", "outlook.live.com"];

export function agendaDisponivel(): boolean {
  return cofreConfigurado();
}

function normalizar(endereco: string): URL {
  let u: URL;
  try {
    u = new URL(endereco.trim().replace(/^webcal:\/\//i, "https://"));
  } catch {
    throw new Error("Isso não parece um endereço. Copie o link inteiro");
  }
  if (u.protocol !== "https:") throw new Error("O endereço precisa começar com https://");
  if (!HOSTS.includes(u.hostname)) throw new Error("Use o endereço secreto da Google Agenda (calendar.google.com)");
  return u;
}

async function baixar(url: string): Promise<string> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000), redirect: "follow" });
  if (r.status === 404 || r.status === 403) throw new Error("A agenda não respondeu a esse endereço. Ele pode ter sido redefinido");
  if (!r.ok) throw new Error(`A agenda respondeu HTTP ${r.status}`);
  const texto = await r.text();
  if (!texto.includes("BEGIN:VCALENDAR")) throw new Error("O endereço não devolveu uma agenda iCal");
  return texto;
}

export async function agendaDaGuilda(guilda: string): Promise<ContaConectada | null> {
  const db = await banco();
  const [c] = await db
    .select()
    .from(schema.contas)
    .where(and(eq(schema.contas.guilda, guilda), eq(schema.contas.provedor, "ical")));
  return c ?? null;
}

/** Testa o endereço (precisa devolver uma agenda) e guarda, no lugar do anterior. */
export async function salvarAgenda(guilda: string, endereco: string, rotulo: string): Promise<void> {
  const u = normalizar(endereco);
  await baixar(u.toString());
  const db = await banco();
  await db.delete(schema.contas).where(and(eq(schema.contas.guilda, guilda), eq(schema.contas.provedor, "ical")));
  await db.insert(schema.contas).values({
    guilda,
    provedor: "ical",
    rotulo: rotulo.trim().slice(0, 80) || "Agenda",
    segredoCifrado: cifrar(u.toString()),
  });
  cache.clear();
}

export async function removerAgenda(guilda: string): Promise<void> {
  const db = await banco();
  await db.delete(schema.contas).where(and(eq(schema.contas.guilda, guilda), eq(schema.contas.provedor, "ical")));
  cache.clear();
}

// ---------- leitura ----------

export type Convocacao = {
  id: string;
  titulo: string;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  meet: string | null;
  local: string | null;
};

const cache = new Map<number, { quando: number; texto: string }>();
const VALIDADE_MS = 5 * 60_000;
const MAX_REPETICOES = 5000;

const MEET = /https:\/\/meet\.google\.com\/[a-z0-9-]+/i;

function linkMeet(v: ICAL.Component, ev: ICAL.Event): string | null {
  const conf = v.getFirstPropertyValue("x-google-conference");
  if (typeof conf === "string" && conf.startsWith("https://")) return conf;
  const achado = `${ev.description ?? ""} ${ev.location ?? ""}`.match(MEET);
  return achado ? achado[0] : null;
}

/** Ocorrências entre `de` e `ate`, com repetições expandidas e exceções aplicadas. */
export function expandir(texto: string, de: Date, ate: Date): Convocacao[] {
  const raiz = new ICAL.Component(ICAL.parse(texto));
  for (const tz of raiz.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);

  const vevents = raiz.getAllSubcomponents("vevent");
  const mestres = new Map<string, ICAL.Event>();
  const excecoes: ICAL.Event[] = [];
  for (const v of vevents) {
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) excecoes.push(ev);
    else mestres.set(ev.uid, ev);
  }
  for (const ex of excecoes) mestres.get(ex.uid)?.relateException(ex);

  const fimJanela = ICAL.Time.fromJSDate(ate, true);
  const saida: Convocacao[] = [];
  const incluir = (item: ICAL.Event, inicio: ICAL.Time, fim: ICAL.Time, chave: string) => {
    if (String(item.component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") return;
    const i = inicio.toJSDate();
    const f = fim.toJSDate();
    if (f.getTime() <= de.getTime() || i.getTime() >= ate.getTime()) return;
    saida.push({
      id: chave,
      titulo: item.summary || "(sem título)",
      inicio: i,
      fim: f,
      diaInteiro: inicio.isDate,
      meet: linkMeet(item.component, item),
      local: item.location || null,
    });
  };

  for (const ev of mestres.values()) {
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) {
      incluir(ev, ev.startDate, ev.endDate ?? ev.startDate, ev.uid);
      continue;
    }
    const it = ev.iterator();
    for (let n = 0, prox = it.next(); prox && n < MAX_REPETICOES; n++, prox = it.next()) {
      if (prox.compare(fimJanela) >= 0) break;
      const d = ev.getOccurrenceDetails(prox);
      incluir(d.item, d.startDate, d.endDate, `${ev.uid}:${prox.toString()}`);
    }
  }
  return saida.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

export async function convocacoes(conta: ContaConectada, de: Date, ate: Date): Promise<Convocacao[]> {
  const guardado = cache.get(conta.id);
  let texto = guardado && Date.now() - guardado.quando < VALIDADE_MS ? guardado.texto : null;
  if (!texto) {
    texto = await baixar(decifrar(conta.segredoCifrado));
    cache.set(conta.id, { quando: Date.now(), texto });
  }
  return expandir(texto, de, ate);
}
