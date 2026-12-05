"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconFolder, IconLayoutDashboard, IconMessage, IconPlus, IconSettings, IconTrees, IconX } from "@tabler/icons-react";
import { useAcesso } from "./acesso";
import { abrirConversa, escolherProjeto, useProjetoAtivo, useProjetos, type GuildaBarra } from "./projetos";

// Barra lateral: guildas, os projetos de cada uma e as conversas recentes do escriba em cada
// projeto. No computador fica à esquerda (recolhível); no celular abre como gaveta.
// O botão do topo (EVENTO_BARRA) alterna: recolhe/expande no computador, abre/fecha no celular.

export const EVENTO_BARRA = "gb:barra-lateral";
const CHAVE_RECOLHIDA = "gb-barra-recolhida";

export function lerRecolhida() {
  try {
    return localStorage.getItem(CHAVE_RECOLHIDA) === "1";
  } catch {
    return false;
  }
}
export function assinarRecolhida(avisar: () => void) {
  window.addEventListener("gb:barra-recolhida", avisar);
  return () => window.removeEventListener("gb:barra-recolhida", avisar);
}
export function alternarRecolhida() {
  try {
    localStorage.setItem(CHAVE_RECOLHIDA, lerRecolhida() ? "0" : "1");
  } catch {}
  window.dispatchEvent(new Event("gb:barra-recolhida"));
}

/** A barra está recolhida no computador? (a gaveta do escriba usa para não cobrir a barra) */
export function useBarraRecolhida(): boolean {
  return useSyncExternalStore(assinarRecolhida, lerRecolhida, () => false);
}

export function BarraLateral() {
  const { guilda } = useParams<{ guilda: string }>();
  const { guildas } = useProjetos();
  const recolhida = useSyncExternalStore(assinarRecolhida, lerRecolhida, () => false);
  const [gavetaAberta, setGavetaAberta] = useState(false);

  useEffect(() => {
    const alternar = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) alternarRecolhida();
      else setGavetaAberta((a) => !a);
    };
    window.addEventListener(EVENTO_BARRA, alternar);
    return () => window.removeEventListener(EVENTO_BARRA, alternar);
  }, []);

  const conteudo = <Conteudo guildas={guildas} ativa={guilda} aoNavegar={() => setGavetaAberta(false)} />;

  return (
    <>
      {!recolhida && (
        <aside
          aria-label="Espaços de trabalho e projetos"
          className="hidden lg:flex flex-col shrink-0 overflow-y-auto"
          style={{ width: 268, borderRight: "1px solid var(--linha)", background: "var(--pergaminho-2)", position: "sticky", top: 56, height: "calc(100dvh - 56px - 52px)" }}
        >
          {conteudo}
        </aside>
      )}
      {gavetaAberta && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Espaços de trabalho e projetos">
          <div className="flex flex-col overflow-y-auto" style={{ width: "min(300px, 86vw)", background: "var(--pergaminho-2)", borderRight: "1px solid var(--linha-forte)" }}>
            <div className="flex justify-end px-2 pt-2">
              <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setGavetaAberta(false)} aria-label="Fechar">
                <IconX size={18} stroke={1.75} aria-hidden />
              </button>
            </div>
            {conteudo}
          </div>
          <button type="button" className="flex-1" style={{ background: "rgb(0 0 0 / 0.35)" }} aria-label="Fechar a lista" onClick={() => setGavetaAberta(false)} />
        </div>
      )}
    </>
  );
}

function Conteudo({ guildas, ativa, aoNavegar }: { guildas: GuildaBarra[]; ativa: string; aoNavegar: () => void }) {
  const { pode } = useAcesso();
  return (
    <nav className="flex flex-col gap-1 py-3">
      <Link
        href={`/${ativa}/mesa`}
        onClick={aoNavegar}
        className="hidden md:flex items-center gap-2 mx-2 mb-2 px-2 py-2 no-underline corpo"
        style={{ color: "var(--tinta)", fontWeight: 600, background: "var(--pergaminho)", border: "1px solid var(--linha)", borderRadius: "var(--raio-controle)" }}
      >
        <IconLayoutDashboard size={17} stroke={1.75} aria-hidden /> Área de trabalho
      </Link>
      {guildas.map((g) => (
        <Guilda key={g.slug} g={g} ativa={g.slug === ativa} aoNavegar={aoNavegar} />
      ))}
      {pode("projetos.gerir") && (
        <Link
          href={`/${ativa}/projetos`}
          onClick={aoNavegar}
          className="apoio no-underline flex items-center gap-2 mx-3 mt-3 px-2 py-1.5"
          style={{ color: "var(--tinta-2)", borderTop: "1px solid var(--linha)" }}
        >
          <IconSettings size={15} stroke={1.75} aria-hidden /> Gerenciar projetos
        </Link>
      )}
    </nav>
  );
}

function Guilda({ g, ativa, aoNavegar }: { g: GuildaBarra; ativa: boolean; aoNavegar: () => void }) {
  const { pode } = useAcesso();
  const ativo = useProjetoAtivo(g.slug);
  const conversas = pode("escriba.usar");
  return (
    <section className="flex flex-col">
      <Link
        href={`/${g.slug}`}
        onClick={aoNavegar}
        aria-current={ativa ? "page" : undefined}
        className="flex items-center gap-2 mx-2 px-2 py-2 no-underline"
        style={{ color: "var(--tinta)", fontWeight: ativa ? 600 : 500, background: ativa ? "var(--pergaminho)" : undefined, borderRadius: "var(--raio-controle)" }}
      >
        <span className="gb-brasao" style={{ width: 26, height: 26, fontSize: 13 }} aria-hidden>
          {g.brasao === "arvore" ? <IconTrees size={15} stroke={1.75} /> : g.nome.charAt(0).toUpperCase()}
        </span>
        <span className="corpo">{g.nome}</span>
      </Link>
      {ativa && (
        <ul className="m-0 p-0 list-none flex flex-col gap-0.5 mt-1 mb-2">
          {g.projetos.length === 0 && (
            <li className="mini mx-5 px-2" style={{ color: "var(--tinta-3)" }}>Nenhum projeto ainda.</li>
          )}
          {g.projetos.map((p) => {
            const escolhido = ativo?.id === p.id;
            return (
              <li key={p.id} className="flex flex-col">
                <button
                  type="button"
                  className="flex items-center gap-2 mx-3 px-2 py-1.5 text-left apoio"
                  style={{ background: escolhido ? "var(--pergaminho)" : "transparent", border: 0, borderRadius: "var(--raio-controle)", color: "var(--tinta)", cursor: "pointer", fontWeight: escolhido ? 600 : 400 }}
                  aria-pressed={escolhido}
                  title={p.descricao ?? p.nome}
                  onClick={() => escolherProjeto(g.slug, p.id)}
                >
                  <IconFolder size={15} stroke={1.75} aria-hidden style={{ color: escolhido ? "var(--ouro)" : "var(--tinta-3)", flex: "none" }} />
                  <span className="flex-1 min-w-0 truncate">{p.nome}</span>
                </button>
                {escolhido && conversas && (
                  <ul className="m-0 p-0 list-none flex flex-col ml-8 mr-3 mt-0.5">
                    {p.sessoes.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="w-full flex items-center gap-1.5 px-2 py-1 text-left mini"
                          style={{ background: "transparent", border: 0, color: "var(--tinta-2)", cursor: "pointer" }}
                          title={`${s.titulo} · ${s.provedor === "codex" ? "Codex" : "Claude"} · ${s.ultimoUso}`}
                          onClick={() => {
                            aoNavegar();
                            abrirConversa({ projetoId: p.id, sessaoId: s.id, titulo: s.titulo });
                          }}
                        >
                          <IconMessage size={13} stroke={1.75} aria-hidden style={{ flex: "none" }} />
                          <span className="truncate">{s.titulo}</span>
                          {s.provedor === "codex" && <span className="mini" style={{ flex: "none", color: "var(--tinta-3)" }}>codex</span>}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        className="w-full flex items-center gap-1.5 px-2 py-1 text-left mini"
                        style={{ background: "transparent", border: 0, color: "var(--tinta-2)", cursor: "pointer" }}
                        onClick={() => {
                          aoNavegar();
                          abrirConversa({ projetoId: p.id, sessaoId: null });
                        }}
                      >
                        <IconPlus size={13} stroke={1.75} aria-hidden /> Nova conversa
                      </button>
                    </li>
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
