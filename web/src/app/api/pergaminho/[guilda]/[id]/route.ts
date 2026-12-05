import { recusaDaRota } from "@/lib/acesso";
import { readFile } from "node:fs/promises";
import { ehGuilda } from "@/lib/guildas";
import { caminhoDoOriginal, TIPOS } from "@/lib/pergaminhos";

// Devolve o arquivo original de um pergaminho. PDF e imagem abrem no navegador; o resto baixa.

const EM_LINHA = new Set(["pdf", "png", "jpg", "jpeg", "webp"]);

export async function GET(_req: Request, { params }: RouteContext<"/api/pergaminho/[guilda]/[id]">) {
  const recusa = await recusaDaRota("grimorio.ver");
  if (recusa) return recusa;
  const { guilda, id } = await params;
  if (!ehGuilda(guilda)) return new Response("Não encontrado", { status: 404 });
  const achado = await caminhoDoOriginal(guilda, id).catch(() => null);
  if (!achado) return new Response("Não encontrado", { status: 404 });
  const { arquivo, p } = achado;
  const dados = await readFile(arquivo);
  const disposicao = EM_LINHA.has(p.ext) ? "inline" : "attachment";
  return new Response(new Uint8Array(dados), {
    headers: {
      "Content-Type": TIPOS[p.ext]?.mime ?? "application/octet-stream",
      "Content-Disposition": `${disposicao}; filename*=UTF-8''${encodeURIComponent(p.nome)}`,
      "X-Content-Type-Options": "nosniff",
      // HTML nunca roda no endereço do painel: baixa, e mesmo se aberto fica sem scripts
      ...(p.ext === "html" || p.ext === "htm" ? { "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" } : {}),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
