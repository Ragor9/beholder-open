import { recusaDaRota } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { guardarPergaminho, LIMITE_BYTES } from "@/lib/pergaminhos";
import { esquecerIndice } from "@/lib/vault";

// Recebe um arquivo para o escriba (multipart: guilda, arquivo) e guarda na estante do grimório.

export async function POST(req: Request) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > LIMITE_BYTES + 64 * 1024) return Response.json({ erro: "Arquivo maior que 15 MB" }, { status: 413 });
  const f = await req.formData().catch(() => null);
  const guilda = String(f?.get("guilda") ?? "");
  const arquivo = f?.get("arquivo");
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });
  if (!(arquivo instanceof File)) return Response.json({ erro: "Nenhum arquivo enviado" }, { status: 400 });
  try {
    const p = await guardarPergaminho(guilda, arquivo.name, Buffer.from(await arquivo.arrayBuffer()));
    esquecerIndice(guilda);
    return Response.json(p);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não consegui guardar o arquivo" }, { status: 400 });
  }
}
