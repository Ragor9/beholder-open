"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { QUADROS_PAGINA, quadroDoCaminho } from "@/lib/mesa-catalogo";
import type { Permissao } from "@/lib/permissoes";
import { GUILDA_GLPI } from "@/lib/guildas-dados";
import { useAcesso } from "../acesso";
import { alternarRecolhida, assinarRecolhida, lerRecolhida } from "../barra-lateral";
import { abrirConversa, escolherProjeto, useProjetoAtivo, useProjetos } from "../projetos";
import { Icone, type NomeIcone } from "../ui/basicos";
import { useEstadoMesa } from "./casca";
import { abrirNaMesa } from "./eventos";

// Trilho à esquerda (NavigationView do Windows 11). Em cima, as telas: na mesa, abrem ou focam o
// quadro; fora dela, levam à mesa já com o quadro. Embaixo, os projetos do espaço e as conversas do
// escriba no projeto escolhido. Recolhe para só os ícones.

// Áreas do redesenho operacional (D-36, D-38, D-39). Relatórios entram
// quando tiverem tela própria; relatórios seguem dentro do Diário.
const TELAS: { id: string; rotulo: string; icone: NomeIcone; permissao: Permissao }[] = [
  { id: "salao", rotulo: "Hoje", icone: "casa", permissao: "painel.ver" },
  { id: "quadro", rotulo: "Chamados", icone: "quadro", permissao: "painel.ver" },
  { id: "glpi", rotulo: "GLPI", icone: "link", permissao: "glpi.sincronizar" },
  { id: "task", rotulo: "Task", icone: "certoCirculo", permissao: "painel.ver" },
  { id: "desenvolvimento", rotulo: "Desenvolvimento", icone: "codigo", permissao: "painel.ver" },
  { id: "sessoes", rotulo: "Sessões de IA", icone: "conversas", permissao: "escriba.usar" },
  { id: "grimorio", rotulo: "Conhecimento", icone: "grimorio", permissao: "grimorio.ver" },
  { id: "cronica", rotulo: "Diário", icone: "cronica", permissao: "cronica.ver" },
  { id: "corvos", rotulo: "Lembretes", icone: "corvo", permissao: "corvos.ver" },
  { id: "calendario", rotulo: "Calendário", icone: "calendario", permissao: "calendario.ver" },
];
const caminhoDe = (id: string) => QUADROS_PAGINA.find((q) => q.id === id)?.caminho ?? "";
/** Área de um caminho (a ficha de um item conta como Chamados ou Task conforme veio). */
const areaDe = (c: string | null) => (c == null ? null : (quadroDoCaminho(c)?.id ?? (c.startsWith("/missao") ? "quadro" : c.startsWith("/desenvolvimento/") ? "desenvolvimento" : c.startsWith("/sessoes/") ? "sessoes" : null)));

export function Trilho() {
  const { guilda } = useParams<{ guilda: string }>();
  const pagina = usePathname().slice(guilda.length + 1);
  const busca = useSearchParams().toString();
  const router = useRouter();
  const { pode } = useAcesso();
  const { guildas } = useProjetos();
  const projetos = guildas.find((g) => g.slug === guilda)?.projetos ?? [];
  const ativo = useProjetoAtivo(guilda);
  const recolhido = useSyncExternalStore(assinarRecolhida, lerRecolhida, () => false);
  const mesa = useEstadoMesa();
  const naMesa = pagina === "/mesa";
  const abertos = new Set(mesa.abertos.map(areaDe));
  const atual = naMesa ? areaDe(mesa.ativo) : areaDe(busca ? `${pagina}?${busca}` : pagina);

  return (
    <nav className="gb-trilho" aria-label="Navegação">
      <ul className="gb-trilho__lista">
        {TELAS.filter((t) => pode(t.permissao) && (t.id !== "glpi" || guilda === GUILDA_GLPI)).map((t) => {
          const emFoco = atual === t.id;
          return (
            <li key={t.id}>
              <button
                type="button"
                className="gb-trilho__item"
                aria-current={emFoco ? "page" : undefined}
                title={recolhido ? t.rotulo : undefined}
                onClick={() => abrirNaMesa(guilda, caminhoDe(t.id), naMesa, router.push)}
              >
                <Icone nome={t.icone} cheio={emFoco} />
                <span className="gb-trilho__rotulo">{t.rotulo}</span>
                {abertos.has(t.id) && <span className="gb-trilho__aberto" aria-label="aberto na área de trabalho" />}
              </button>
            </li>
          );
        })}
      </ul>

      {pode("projetos.ver") && projetos.length > 0 && (
        <div className="gb-trilho__secao">
          <h2 className="gb-trilho__titulo">Projetos</h2>
          <ul className="gb-trilho__lista">
            {projetos.map((p) => {
              const escolhido = ativo?.id === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className="gb-trilho__item gb-trilho__item--projeto"
                    aria-pressed={escolhido}
                    title={recolhido ? p.nome : (p.descricao ?? p.nome)}
                    onClick={() => escolherProjeto(guilda, p.id)}
                  >
                    <Icone nome="pasta" cheio={escolhido} />
                    <span className="gb-trilho__rotulo">{p.nome}</span>
                    {p.modo === "edicao" && <span className="gb-trilho__marca">edição</span>}
                  </button>
                  {escolhido && !recolhido && pode("escriba.usar") && (
                    <ul className="gb-trilho__conversas">
                      {p.sessoes.slice(0, 6).map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            className="gb-trilho__conversa"
                            title={`${s.titulo} · ${s.provedor === "codex" ? "Codex" : "Claude"} · ${s.ultimoUso}`}
                            onClick={() => abrirConversa({ projetoId: p.id, sessaoId: s.id, titulo: s.titulo })}
                          >
                            <span className="gb-trilho__conversa-titulo">{s.titulo}</span>
                            <span className="gb-trilho__agente">{s.provedor === "codex" ? "codex" : "claude"}</span>
                          </button>
                        </li>
                      ))}
                      <li>
                        <button type="button" className="gb-trilho__conversa gb-trilho__conversa--nova" onClick={() => abrirConversa({ projetoId: p.id, sessaoId: null })}>
                          <Icone nome="mais" tamanho={14} /> Nova conversa
                        </button>
                      </li>
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="gb-trilho__rodape">
        {pode("projetos.gerir") && (
          <Link href={`/${guilda}/projetos`} className="gb-trilho__item" title={recolhido ? "Gerenciar projetos" : undefined}>
            <Icone nome="ajustes" />
            <span className="gb-trilho__rotulo">Gerenciar projetos</span>
          </Link>
        )}
        <button type="button" className="gb-trilho__item" onClick={alternarRecolhida} aria-label={recolhido ? "Expandir o menu" : "Recolher o menu"}>
          <Icone nome={recolhido ? "painelEsquerdo" : "painelEsquerdo"} cheio={!recolhido} />
          <span className="gb-trilho__rotulo">Recolher</span>
        </button>
      </div>
    </nav>
  );
}
