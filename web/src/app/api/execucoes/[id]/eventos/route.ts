import { recusaDaRota } from "@/lib/acesso";
import { assinar, ESTADOS_ATIVOS, eventosDesde, obterExecucao, type EventoGravado } from "@/lib/runtime";

// Acompanhar uma execução (Server-Sent Events). Manda do banco o que veio depois de `desde`
// (ou do Last-Event-ID, quando o navegador reconecta sozinho) e segue ao vivo até o "fim".
// Fechar a aba não para a execução: voltar depois reabre daqui.
// Se não há mais nada a mandar e a execução já acabou, manda "encerrado" (sem id), para o
// navegador não ficar reconectando.

export async function GET(req: Request, { params }: RouteContext<"/api/execucoes/[id]/eventos">) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Execução inválida", { status: 400 });
  const achada = await obterExecucao(id);
  if (!achada) return new Response("Execução não encontrada", { status: 404 });

  const url = new URL(req.url);
  let ultimo = Math.max(Number(url.searchParams.get("desde")) || 0, Number(req.headers.get("last-event-id")) || 0);
  const codificador = new TextEncoder();

  const corrente = new ReadableStream<Uint8Array>({
    async start(controle) {
      let fechado = false;
      let conferir: ReturnType<typeof setInterval> | null = null;
      let batida: ReturnType<typeof setInterval> | null = null;
      let desligar: (() => void) | null = null;
      const fechar = () => {
        if (fechado) return;
        fechado = true;
        desligar?.();
        if (conferir) clearInterval(conferir);
        if (batida) clearInterval(batida);
        try {
          controle.close();
        } catch {}
      };
      const escrever = (texto: string) => {
        try {
          controle.enqueue(codificador.encode(texto));
        } catch {
          fechar();
        }
      };
      const mandar = (e: EventoGravado) => {
        if (fechado || e.seq <= ultimo) return;
        ultimo = e.seq;
        escrever(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
        if (e.tipo === "fim") fechar();
      };
      /** Execução acabou e não há mais nada depois de `ultimo`: avisa e fecha. */
      const encerrarSeAcabou = async () => {
        const agora = await obterExecucao(id);
        if (fechado || !agora || ESTADOS_ATIVOS.includes(agora.ex.estado)) return;
        for (const e of await eventosDesde(id, ultimo)) mandar(e);
        if (fechado) return;
        escrever(`data: ${JSON.stringify({ seq: ultimo, tipo: "encerrado", dados: { estado: agora.ex.estado } })}\n\n`);
        fechar();
      };

      // ao vivo, no mesmo processo; e conferência no banco para não perder nada
      const pendentes: EventoGravado[] = [];
      let alcancou = false;
      desligar = assinar(id, (e) => (alcancou ? mandar(e) : pendentes.push(e)));
      for (const e of await eventosDesde(id, ultimo)) mandar(e);
      alcancou = true;
      for (const e of pendentes.sort((a, b) => a.seq - b.seq)) mandar(e);
      if (fechado) return;
      await encerrarSeAcabou();
      if (fechado) return;

      conferir = setInterval(async () => {
        try {
          for (const e of await eventosDesde(id, ultimo)) mandar(e);
          await encerrarSeAcabou();
        } catch {
          // a próxima conferência tenta de novo
        }
      }, 2000);
      batida = setInterval(() => escrever(": batida\n\n"), 15_000);
      req.signal.addEventListener("abort", fechar);
    },
  });
  return new Response(corrente, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
