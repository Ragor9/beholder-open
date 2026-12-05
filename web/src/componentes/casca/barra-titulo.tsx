"use client";

import Link from "next/link";
import { Marca } from "../marca";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { guildaPorSlug } from "@/lib/guildas-dados";
import { quadroDoCaminho } from "@/lib/mesa-catalogo";
import { useAcesso } from "../acesso";
import { alternarTema, assinarTema, EVENTO_CAPTURAR, EVENTO_ESCRIBA, lerNoite, lerNoiteNoServidor } from "../botoes-topo";
import { IndicadorConsumo } from "../indicador-consumo";
import { MenuConta } from "../menu-conta";
import { useProjetos } from "../projetos";
import { Atalho, BotaoIcone, Icone } from "../ui/basicos";
import { Menu } from "../ui/interativos";
import { EVENTO_PALETA } from "./eventos";

/** Onde a mesa põe as abas dos escritórios (createPortal). */
export const ID_ABAS_TITULO = "gb-titulo-abas";

const NOMES: [RegExp, string][] = [
  [/^\/missao\//, "Item"],
  [/^\/desenvolvimento\/\d/, "Entrega"],
  [/^\/sessoes\/\d/, "Sessão"],
  [/^\/contas/, "Contas conectadas"],
];

/** Barra de título (só no computador): marca, espaço de trabalho, escritórios, busca e ações. */
export function BarraTitulo() {
  const { guilda } = useParams<{ guilda: string }>();
  const caminho = usePathname().slice(guilda.length + 1);
  const busca = useSearchParams().toString();
  const router = useRouter();
  const { guildas } = useProjetos();
  const { pode } = useAcesso();
  const noite = useSyncExternalStore(assinarTema, lerNoite, lerNoiteNoServidor);
  const naMesa = caminho === "/mesa";
  const nomeTela = NOMES.find(([r]) => r.test(caminho))?.[1] ?? quadroDoCaminho(busca ? `${caminho}?${busca}` : caminho)?.titulo;

  return (
    <header className="gb-titulo">
      <Link href={`/${guilda}/mesa`} className="gb-titulo__marca" aria-label="Beholder: área de trabalho">
        <Marca />
      </Link>
      <Menu
        lado="baixo-inicio"
        gatilho={(p) => (
          <button type="button" className="gb-titulo__guilda" {...p}>
            {guildaPorSlug(guilda)?.nome ?? guilda}
            <Icone nome="abaixo" tamanho={12} />
          </button>
        )}
        itens={[
          { tipo: "grupo", rotulo: "Espaços de trabalho" },
          ...guildas.map((g) => ({ rotulo: g.nome, marcado: g.slug === guilda, aoEscolher: () => router.push(`/${g.slug}/mesa`) })),
        ]}
      />
      <div className="gb-titulo__abas" id={ID_ABAS_TITULO}>
        {!naMesa && (
          <span className="gb-titulo__pagina">
            <Link href={`/${guilda}/mesa`} className="gb-titulo__voltar">
              <Icone nome="voltar" tamanho={14} /> Área de trabalho
            </Link>
            {nomeTela && <span aria-current="page">{nomeTela}</span>}
          </span>
        )}
      </div>
      <button type="button" className="gb-titulo__busca" onClick={() => window.dispatchEvent(new Event(EVENTO_PALETA))}>
        <Icone nome="buscar" tamanho={16} />
        <span>Buscar ou executar…</span>
        <Atalho teclas={["Ctrl", "K"]} />
      </button>
      <div className="gb-titulo__acoes">
        {pode("missoes.editar") && <BotaoIcone icone="mais" rotulo="Capturar task (N)" onClick={() => window.dispatchEvent(new Event(EVENTO_CAPTURAR))} />}
        {pode("escriba.usar") && <BotaoIcone icone="conversa" rotulo="Escriba" onClick={() => window.dispatchEvent(new Event(EVENTO_ESCRIBA))} />}
        <IndicadorConsumo />
        <BotaoIcone icone={noite ? "sol" : "lua"} rotulo={noite ? "Tema claro" : "Tema escuro"} onClick={alternarTema} />
        <MenuConta />
      </div>
    </header>
  );
}
