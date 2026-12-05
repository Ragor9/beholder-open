import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { obterRelatorio } from "@/lib/cronica";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { Imprimir } from "./imprimir";
import "./relatorio.css";

// Relatório quinzenal em forma de documento: folha branca, pronta para imprimir ou salvar em PDF.
// Fica fora da moldura do painel (sem barra nem navegação). Cabeçalho por variável de ambiente,
// para não gravar nome de pessoa nem de empresa no código:
//   GUILDBOARD_RELATORIO_ORGAO_<GUILDA>  ex.: "Trabalho — Tecnologia da Informação"
//   GUILDBOARD_RELATORIO_AUTOR           ex.: "Nome Sobrenome · TI"

export default function PaginaRelatorio({ params }: PageProps<"/[guilda]/relatorio/[id]">) {
  return (
    <Suspense fallback={<p className="rel-folha">Abrindo o relatório…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

const STATUS: Record<string, string> = { finalizado: "rel-ok", "em andamento": "rel-andamento" };

function textoDe(filhos: React.ReactNode): string {
  if (typeof filhos === "string" || typeof filhos === "number") return String(filhos);
  if (Array.isArray(filhos)) return filhos.map(textoDe).join("");
  return "";
}

async function Conteudo({ params }: { params: PageProps<"/[guilda]/relatorio/[id]">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("cronica.ver");
  const { id } = await params;
  await connection();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const r = await obterRelatorio(guilda, n);
  if (!r) notFound();
  const orgao = process.env[`GUILDBOARD_RELATORIO_ORGAO_${guilda.toUpperCase().replace(/-/g, "_")}`] ?? "";
  const autor = process.env.GUILDBOARD_RELATORIO_AUTOR ?? "";
  const emitido = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(r.atualizadoEm);

  return (
    <main className="rel-fundo">
      <Imprimir />
      <article className="rel-folha">
        <header className="rel-cabeca">
          {orgao && <p className="rel-orgao">{orgao}</p>}
          <h1>{r.titulo}</h1>
          <p className="rel-autor">{[autor, `emitido em ${emitido}`].filter(Boolean).join(" · ")}</p>
          {r.estado !== "fechado" && (
            <p className="rel-rascunho" role="note">
              RASCUNHO — ainda não revisado. Revise e feche no Diário antes de entregar.
            </p>
          )}
        </header>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            td: ({ children }) => {
              const classe = STATUS[textoDe(children).trim().toLowerCase()];
              return <td className={classe}>{children}</td>;
            },
            a: ({ children, href }) => <a href={href}>{children}</a>,
          }}
        >
          {r.texto}
        </ReactMarkdown>
      </article>
    </main>
  );
}
