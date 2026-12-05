import { LinkQuadro as Link } from "@/componentes/link-quadro";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Markdown do Obsidian e das respostas do escriba, no estilo do Beholder.
// Wikilinks [[Nota]] viram links para o Grimório quando a nota existe no vault.

const PREFIXO = "gbnota:";

/** Tira o cabeçalho YAML e troca [[alvo|rótulo]] e ![[anexo]] por markdown comum. */
export function prepararObsidian(texto: string): string {
  return texto
    .replace(/^---\n[\s\S]*?\n---\n?/, "")
    .replace(/!\[\[([^\]]+)\]\]/g, (_m, alvo: string) => `*(anexo: ${alvo.split("|")[0]})*`)
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, alvo: string, rotulo?: string) => `[${(rotulo ?? alvo).trim()}](${PREFIXO}${encodeURIComponent(alvo.trim())})`);
}

export function Markdown({
  texto,
  guilda,
  titulos,
}: {
  texto: string;
  guilda?: string;
  /** título da nota em minúsculas → caminho no vault */
  titulos?: Record<string, string>;
}) {
  return (
    <div className="gb-markdown corpo">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => url}
        components={{
          a: ({ href, children }) => {
            if (href?.startsWith(PREFIXO)) {
              const alvo = decodeURIComponent(href.slice(PREFIXO.length));
              const nome = alvo.split("#")[0].split("/").pop()?.trim().toLowerCase().replace(/\.md$/i, "") ?? "";
              const caminho = titulos?.[nome];
              if (caminho && guilda) {
                return <Link href={`/${guilda}/grimorio/nota?c=${encodeURIComponent(caminho)}`}>{children}</Link>;
              }
              return <span style={{ color: "var(--tinta-2)" }}>{children}</span>;
            }
            const seguro = href && /^(https?:|mailto:|\/|#)/i.test(href) ? href : undefined;
            return (
              <a href={seguro} target={seguro?.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                {children}
              </a>
            );
          },
          img: ({ alt }) => <em style={{ color: "var(--tinta-2)" }}>(imagem: {alt})</em>,
        }}
      >
        {texto}
      </ReactMarkdown>
    </div>
  );
}
