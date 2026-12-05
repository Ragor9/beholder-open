import { recusaDaRota } from "@/lib/acesso";
import { assinarTerminal, obterTerminal, saidaDesde } from "@/lib/terminais";

// Saída do terminal ao vivo (Server-Sent Events). Cada evento: {de, dados}, onde `de` é o
// deslocamento do primeiro caractere; o navegador guarda até onde já mostrou e, ao reabrir,
// pede `?desde=` para receber só o que falta (ou o histórico guardado, se for aba nova).
// Quando o shell sai: evento "fim" com o código, e fecha.

export async function GET(req: Request, { params }: RouteContext<"/api/terminais/[id]/saida">) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  const id = (await params).id;
  if (!obterTerminal(id)) return new Response("Terminal não encontrado", { status: 404 });
  let ultimo = Math.max(0, Number(new URL(req.url).searchParams.get("desde")) || 0);
  const codificador = new TextEncoder();

  const corrente = new ReadableStream<Uint8Array>({
    start(controle) {
      let fechado = false;
      let desligar: (() => void) | null = null;
      let batida: ReturnType<typeof setInterval> | null = null;
      const fechar = () => {
        if (fechado) return;
        fechado = true;
        desligar?.();
        if (batida) clearInterval(batida);
        try {
          controle.close();
        } catch {}
      };
      const escrever = (texto: string) => {
        if (fechado) return;
        try {
          controle.enqueue(codificador.encode(texto));
        } catch {
          fechar();
        }
      };
      const mandar = (de: number, dados: string) => {
        // pula o que já foi mandado (pode chegar repetido entre o histórico e o ao vivo)
        if (de + dados.length <= ultimo) return;
        if (de < ultimo) {
          dados = dados.slice(ultimo - de);
          de = ultimo;
        }
        ultimo = de + dados.length;
        escrever(`data: ${JSON.stringify({ de, dados })}\n\n`);
      };
      const fim = (codigo: number) => {
        escrever(`event: fim\ndata: ${JSON.stringify({ codigo })}\n\n`);
        fechar();
      };

      desligar = assinarTerminal(id, (p) => mandar(p.de, p.dados), fim);
      const guardado = saidaDesde(id, ultimo);
      if (guardado?.dados) mandar(guardado.de, guardado.dados);
      const t = obterTerminal(id);
      if (!t || !t.ativo) return fim(t?.codigoSaida ?? -1);
      batida = setInterval(() => escrever(": batida\n\n"), 15_000);
      req.signal.addEventListener("abort", fechar);
    },
  });
  return new Response(corrente, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
