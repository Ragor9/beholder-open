/** Próxima ocorrência de um corvo que se repete, sempre no futuro (pula as perdidas). */
export function proximaOcorrencia(quando: Date, repeticao: string, agora = new Date()): Date {
  const d = new Date(quando);
  for (let i = 0; i < 1000 && d.getTime() <= agora.getTime(); i++) {
    if (repeticao === "diaria") d.setUTCDate(d.getUTCDate() + 1);
    else if (repeticao === "semanal") d.setUTCDate(d.getUTCDate() + 7);
    else if (repeticao === "quinzenal") d.setUTCDate(d.getUTCDate() + 14);
    else if (repeticao === "mensal") d.setUTCMonth(d.getUTCMonth() + 1);
    else break;
  }
  return d;
}
