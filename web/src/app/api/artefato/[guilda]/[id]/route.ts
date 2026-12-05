import { recusaDaRota } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { lerArtefato } from "@/lib/artefatos";

// HTML de trabalho (D-43), só para o preview isolado e o download. Conteúdo não confiável: CSP com
// sandbox e sem script, estilo só inline, imagens só data:. Nunca roda com os privilégios do painel.

export async function GET(req: Request, { params }: RouteContext<"/api/artefato/[guilda]/[id]">) {
  const recusa = await recusaDaRota("painel.ver");
  if (recusa) return recusa;
  const { guilda, id } = await params;
  const n = Number(id);
  if (!ehGuilda(guilda) || !Number.isInteger(n) || n <= 0) return new Response("Não encontrado", { status: 404 });
  const a = await lerArtefato(guilda, n).catch(() => null);
  if (!a?.html) return new Response("Não encontrado", { status: 404 });
  const baixar = new URL(req.url).searchParams.get("baixar") === "1";
  return new Response(new Uint8Array(a.html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(`${a.titulo}.html`)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:",
      "Cache-Control": "private, no-store",
    },
  });
}
