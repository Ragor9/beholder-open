import "server-only";
import { randomUUID } from "node:crypto";
import { pedirAprovacao } from "../runtime";
import type { EventoAgente, PedidoAgente, ProvedorAgente } from "./tipos";

// Agente FALSO, só para testes (GUILDBOARD_AGENTE_FALSO=1): responde em pedaços, devagar, sem
// gastar assinatura. Permite testar fila, retomada, parar e consumo de forma determinística.
// "devagar" no pedido estica a resposta (~6 s); "falhe" termina com erro.

const espera = (ms: number, sinal: AbortSignal) =>
  new Promise<void>((ok) => {
    const t = setTimeout(ok, ms);
    sinal.addEventListener("abort", () => {
      clearTimeout(t);
      ok();
    });
  });

export const agenteFalso: ProvedorAgente = {
  id: "falso",
  rotulo: "Agente de teste",
  async executar(p: PedidoAgente, emitir: (e: EventoAgente) => void) {
    emitir({ t: "sessao", id: p.sessaoExterna ?? `falso-${randomUUID()}` });
    const devagar = /devagar/i.test(p.mensagem);
    if (/permiss/i.test(p.mensagem)) {
      emitir({ t: "ferramenta", nome: "Bash", rotulo: "rodando comando", detalhe: "echo teste" });
      const r = await pedirAprovacao(p.execucaoId, "Bash", { command: "echo teste" });
      emitir({ t: "texto", v: r.permitida ? "comando permitido e executado. " : `comando negado (${r.motivo}). ` });
    }
    emitir({ t: "ferramenta", nome: "Read", rotulo: "lendo arquivo", detalhe: p.projeto?.nome ?? "sem projeto" });
    const partes = devagar ? 12 : 3;
    for (let i = 1; i <= partes; i++) {
      if (p.sinal.aborted) return emitir({ t: "fim", erro: "Parado pelo dono" });
      emitir({ t: "texto", v: `parte ${i} ` });
      await espera(devagar ? 500 : 50, p.sinal);
    }
    if (p.sinal.aborted) return emitir({ t: "fim", erro: "Parado pelo dono" });
    emitir({ t: "uso", modelo: "modelo-de-teste", entrada: 10, saida: 20, cacheLeitura: 5, cacheCriacao: 1, custoEquivUsd: 0.001 });
    emitir({ t: "limite", janela: "5h", utilizacao: 0.42, renovaEm: new Date(Date.now() + 3600_000).toISOString(), estado: "allowed" });
    emitir(/falhe/i.test(p.mensagem) ? { t: "fim", erro: "Falha simulada" } : { t: "fim" });
  },
};
