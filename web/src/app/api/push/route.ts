import { recusaDaRota } from "@/lib/acesso";
import { avisosConfigurados, desinscrever, enviarParaTodos, inscrever, type Inscricao } from "@/lib/avisos";

// Aparelhos que recebem avisos. POST inscreve, DELETE remove, PUT manda um aviso de teste.
// Em produção, como tudo, passa pelo Cloudflare Access (proxy.ts).

export async function POST(req: Request) {
  const recusa = await recusaDaRota("avisos.receber");
  if (recusa) return recusa;
  if (!avisosConfigurados()) return Response.json({ erro: "Avisos não configurados no servidor" }, { status: 503 });
  const corpo = (await req.json().catch(() => null)) as { inscricao?: Inscricao; aparelho?: string } | null;
  if (!corpo?.inscricao) return Response.json({ erro: "Faltou a inscrição" }, { status: 400 });
  try {
    await inscrever(corpo.inscricao, corpo.aparelho ?? null);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Inscrição inválida" }, { status: 400 });
  }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const recusa = await recusaDaRota("avisos.receber");
  if (recusa) return recusa;
  const corpo = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (corpo?.endpoint) await desinscrever(corpo.endpoint);
  return Response.json({ ok: true });
}

export async function PUT() {
  const recusa = await recusaDaRota("avisos.receber");
  if (recusa) return recusa;
  if (!avisosConfigurados()) return Response.json({ erro: "Avisos não configurados no servidor" }, { status: 503 });
  const r = await enviarParaTodos({
    titulo: "Lembrete",
    corpo: "Os avisos do Beholder estão funcionando neste aparelho.",
    url: "/",
    etiqueta: "teste",
  });
  return Response.json(r);
}
