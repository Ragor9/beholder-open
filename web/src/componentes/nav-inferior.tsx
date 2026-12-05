"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Permissao } from "@/lib/permissoes";
import { GUILDA_GLPI } from "@/lib/guildas-dados";
import { useAcesso } from "./acesso";
import { IconBell, IconBook, IconCalendar, IconCode, IconChecklist, IconClipboardList, IconHome, IconMessages, IconDots, IconNotebook } from "@tabler/icons-react";

// As mesmas áreas do trilho do computador (D-36). No celular cabem 4 na barra; as outras ficam em
// "Mais" (nenhuma área some). A barra mostra as 4 primeiras.
const NA_BARRA = 4;
const ABAS = [
  { caminho: "", rotulo: "Hoje", Icone: IconHome, permissao: "painel.ver" as Permissao },
  { caminho: "/quadro?tipo=missoes", rotulo: "Chamados", Icone: IconClipboardList, permissao: "painel.ver" as Permissao },
  { caminho: "/quadro?tipo=tarefas", rotulo: "Task", Icone: IconChecklist, permissao: "painel.ver" as Permissao },
  { caminho: "/desenvolvimento", rotulo: "Desenvolvimento", Icone: IconCode, permissao: "painel.ver" as Permissao },
  { caminho: "/sessoes", rotulo: "Sessões", Icone: IconMessages, permissao: "escriba.usar" as Permissao },
  { caminho: "/grimorio", rotulo: "Conhecimento", Icone: IconBook, permissao: "grimorio.ver" as Permissao },
  { caminho: "/cronica", rotulo: "Diário", Icone: IconNotebook, permissao: "cronica.ver" as Permissao },
  { caminho: "/corvos", rotulo: "Lembretes", Icone: IconBell, permissao: "corvos.ver" as Permissao },
  { caminho: "/calendario", rotulo: "Calendário", Icone: IconCalendar, permissao: "calendario.ver" as Permissao },
];

/** Navegação inferior do celular (componente NavInferior do design system). */
export function NavInferior() {
  const { guilda } = useParams<{ guilda: string }>();
  const atual = usePathname();
  const tarefas = useSearchParams().get("tipo") === "tarefas";
  const { pode } = useAcesso();
  const [maisAberto, setMaisAberto] = useState(false);
  const base = `/${guilda}`;
  const abas = ABAS.filter((a) => pode(a.permissao) && (a.caminho !== "/glpi" || guilda === GUILDA_GLPI));
  const estaAtiva = (caminho: string) =>
    caminho === ""
      ? atual === base
      : caminho.startsWith("/quadro")
        ? (atual.startsWith(`${base}/quadro`) && tarefas === caminho.endsWith("tarefas")) || (!caminho.endsWith("tarefas") && atual.startsWith(`${base}/missao`))
        : atual.startsWith(base + caminho);
  const principais = abas.slice(0, NA_BARRA);
  const outras = abas.slice(NA_BARRA);
  const maisAtivo = outras.some((a) => estaAtiva(a.caminho));
  const item = ({ caminho, rotulo, Icone }: (typeof ABAS)[number]) => {
    const ativo = estaAtiva(caminho);
    return (
      <Link key={rotulo} href={base + caminho} className={`gb-nav__item${ativo ? " gb-nav__item--ativo" : ""}`} aria-current={ativo ? "page" : undefined} onClick={() => setMaisAberto(false)}>
        <Icone size={20} stroke={1.75} aria-hidden />
        {rotulo}
      </Link>
    );
  };
  return (
    <nav
      className="gb-nav sticky bottom-0 z-20"
      aria-label="Áreas do espaço de trabalho"
      style={{ paddingBottom: "calc(6px + env(safe-area-inset-bottom, 0px))" }}
    >
      {maisAberto && outras.length > 0 && (
        <div className="gb-nav__mais" role="menu" aria-label="Mais áreas">
          {outras.map(item)}
        </div>
      )}
      {principais.map(item)}
      {outras.length > 0 && (
        <button type="button" className={`gb-nav__item${maisAtivo || maisAberto ? " gb-nav__item--ativo" : ""}`} aria-expanded={maisAberto} onClick={() => setMaisAberto((v) => !v)} style={{ background: "none", border: 0, cursor: "pointer" }}>
          <IconDots size={20} stroke={1.75} aria-hidden />
          Mais
        </button>
      )}
    </nav>
  );
}
