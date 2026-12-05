const FUSO = "America/Sao_Paulo";

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}

/** Meia-noite de hoje em Brasília (sem horário de verão desde 2019: UTC-3). */
export function inicioDoDiaSP(agora = new Date()): Date {
  return new Date(`${hojeSP(agora)}T00:00:00-03:00`);
}

export function dataCurta(d: Date | string): string {
  const data = typeof d === "string" ? new Date(`${d}T12:00:00-03:00`) : d;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" }).format(data);
}

export function dataHora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function hora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(d);
}

/** "hoje", "amanhã" ou "quinta, 12 nov". */
export function diaRelativo(d: Date, agora = new Date()): string {
  const dias = Math.round((inicioDoDiaSP(d).getTime() - inicioDoDiaSP(agora).getTime()) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "short" }).format(d);
}

export function hojePorExtenso(agora = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "short" }).format(agora);
}

/** "há 3 dias", "hoje", "ontem" */
export function idade(d: Date, agora = new Date()): string {
  const dias = Math.floor((inicioDoDiaSP(agora).getTime() - inicioDoDiaSP(d).getTime()) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** Quanto falta para o prazo: "vence hoje", "vence amanhã", "atrasada 2 dias". */
export function situacaoPrazo(prazo: string | null, agora = new Date()): { texto: string; atrasada: boolean } | null {
  if (!prazo) return null;
  const alvo = new Date(`${prazo}T00:00:00-03:00`).getTime();
  const dias = Math.round((alvo - inicioDoDiaSP(agora).getTime()) / 86_400_000);
  if (dias < 0) return { texto: dias === -1 ? "atrasada 1 dia" : `atrasada ${-dias} dias`, atrasada: true };
  if (dias === 0) return { texto: "vence hoje", atrasada: false };
  if (dias === 1) return { texto: "vence amanhã", atrasada: false };
  return { texto: `vence ${dataCurta(prazo)}`, atrasada: false };
}
