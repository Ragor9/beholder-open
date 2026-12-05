// Quinzenas do relatório: 1 a 15 e 16 ao fim do mês. Datas em AAAA-MM-DD (Brasília).
// Módulo puro: serve à tela e ao servidor.

export type Periodo = { de: string; ate: string };

const dois = (n: number) => String(n).padStart(2, "0");

function ultimoDia(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate(); // mes 1-12
}

export function quinzenaDe(dia: string): Periodo {
  const [a, m, d] = dia.split("-").map(Number);
  return d <= 15
    ? { de: `${a}-${dois(m)}-01`, ate: `${a}-${dois(m)}-15` }
    : { de: `${a}-${dois(m)}-16`, ate: `${a}-${dois(m)}-${dois(ultimoDia(a, m))}` };
}

export function quinzenaAnterior(p: Periodo): Periodo {
  const [a, m, d] = p.de.split("-").map(Number);
  if (d === 16) return quinzenaDe(`${a}-${dois(m)}-01`);
  const mes = m === 1 ? 12 : m - 1;
  const ano = m === 1 ? a - 1 : a;
  return quinzenaDe(`${ano}-${dois(mes)}-16`);
}

export function quinzenaSeguinte(p: Periodo): Periodo {
  const [a, m, d] = p.de.split("-").map(Number);
  if (d === 1) return quinzenaDe(`${a}-${dois(m)}-16`);
  const mes = m === 12 ? 1 : m + 1;
  const ano = m === 12 ? a + 1 : a;
  return quinzenaDe(`${ano}-${dois(mes)}-01`);
}

export function periodoValido(de: unknown, ate: unknown): Periodo | null {
  const ok = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  return ok(de) && ok(ate) && de <= ate ? { de, ate } : null;
}

/** "01/11 a 15/11/2026" */
export function rotuloPeriodo(p: Periodo): string {
  const [, m1, d1] = p.de.split("-");
  const [a2, m2, d2] = p.ate.split("-");
  return `${d1}/${m1} a ${d2}/${m2}/${a2}`;
}

/** "07/11" */
export function diaCurto(dia: string): string {
  const [, m, d] = dia.split("-");
  return `${d}/${m}`;
}
