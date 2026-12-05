import { recusaDaRota } from "@/lib/acesso";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDeDados } from "@/lib/dados";
import { baixarDocumento, GUILDA_GLPI, glpiConfigurado } from "@/lib/glpi";
import { obterMissaoPorId } from "@/lib/missoes";

// Anexo de um chamado, servido pelo Guildboard (o navegador nunca fala com o GLPI).
// Só sai o anexo que pertence ao chamado vinculado à missão. Cópia em disco por 30 dias.

const PASTA = process.env.EVIDENCIAS_DIR ?? path.join(pastaDeDados(), "evidencias");
const VALIDADE_MS = 30 * 24 * 3600_000;
const EM_LINHA = /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/i;

async function limparAntigos() {
  try {
    for (const f of await readdir(PASTA)) {
      const s = await stat(path.join(PASTA, f));
      if (Date.now() - s.mtimeMs > VALIDADE_MS) await unlink(path.join(PASTA, f)).catch(() => {});
    }
  } catch {}
}

export async function GET(_req: Request, { params }: RouteContext<"/api/evidencia/[missao]/[doc]">) {
  const recusa = await recusaDaRota("evidencias.ver");
  if (recusa) return recusa;
  const { missao, doc } = await params;
  const missaoId = Number(missao);
  const docId = Number(doc);
  if (!Number.isInteger(missaoId) || !Number.isInteger(docId) || !glpiConfigurado()) {
    return new Response("Não encontrado", { status: 404 });
  }

  const m = await obterMissaoPorId(missaoId);
  const numero = Number((m?.vinculo ?? "").replace(/^#/, ""));
  if (!m || m.guilda !== GUILDA_GLPI || m.origem !== "glpi" || !Number.isInteger(numero) || numero <= 0) {
    return new Response("Não encontrado", { status: 404 });
  }

  const arquivo = path.join(PASTA, `${numero}-${docId}`);
  let bytes: Buffer;
  let mime: string;
  let nome: string;
  try {
    const meta = JSON.parse(await readFile(`${arquivo}.json`, "utf8")) as { mime: string; nome: string };
    bytes = await readFile(arquivo);
    mime = meta.mime;
    nome = meta.nome;
  } catch {
    try {
      const d = await baixarDocumento(numero, docId);
      bytes = Buffer.from(d.bytes);
      mime = d.mime;
      nome = d.nome;
    } catch {
      return new Response("Anexo indisponível", { status: 404 });
    }
    // a cópia em disco é só atalho: se não der para gravar, o anexo sai do mesmo jeito
    try {
      await mkdir(PASTA, { recursive: true });
      await writeFile(arquivo, bytes);
      await writeFile(`${arquivo}.json`, JSON.stringify({ mime, nome }));
      void limparAntigos();
    } catch {}
  }

  const emLinha = EM_LINHA.test(mime);
  return new Response(new Uint8Array(bytes), {
    headers: {
      // SVG, HTML e afins nunca são exibidos em linha: só baixados
      "Content-Type": emLinha ? mime : "application/octet-stream",
      "Content-Disposition": `${emLinha ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
