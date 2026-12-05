"use client";

import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { QUADROS_PAGINA, type InicioTerminal } from "@/lib/mesa-catalogo";
import { useAcesso } from "../acesso";
import { alternarTema, EVENTO_CAPTURAR, EVENTO_ESCRIBA } from "../botoes-topo";
import { abrirConversa, useProjetoAtivo, useProjetos } from "../projetos";
import { Atalho, Icone, type NomeIcone } from "../ui/basicos";
import { abrirNaMesa, abrirTerminalNaMesa, EVENTO_PALETA } from "./eventos";

// Paleta de comandos (Ctrl+K), como no Raycast e no VS Code: abrir quadros e missões, capturar,
// conversar com o escriba, abrir terminal, trocar de guilda e de tema. Só mostra o que o perfil pode.

type Comando = { id: string; grupo: string; rotulo: string; icone: NomeIcone; dica?: string; fazer: () => void };

const ICONE_QUADRO: Record<string, NomeIcone> = {
  salao: "casa", quadro: "quadro", corvos: "corvo", calendario: "calendario", grimorio: "grimorio",
  mapa: "grade", cronica: "cronica", pessoas: "pessoas", projetos: "pasta",
};
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function Paleta() {
  const { guilda } = useParams<{ guilda: string }>();
  const naMesa = usePathname().endsWith("/mesa");
  const router = useRouter();
  const { pode } = useAcesso();
  const { guildas } = useProjetos();
  const projeto = useProjetoAtivo(guilda);
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState(0);
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const abrir = () => setAberta(true);
    const tecla = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberta((a) => !a);
      }
    };
    window.addEventListener(EVENTO_PALETA, abrir);
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener(EVENTO_PALETA, abrir);
      window.removeEventListener("keydown", tecla);
    };
  }, []);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (aberta && !d.open) {
      d.showModal();
      setBusca("");
      setSel(0);
      campo.current?.focus();
    } else if (!aberta && d.open) d.close();
  }, [aberta]);

  const comandos = useMemo<Comando[]>(() => {
    const ir = (href: string) => router.push(href);
    const l: Comando[] = [];
    const numero = busca.trim().replace(/^#/, "");
    if (/^\d{1,9}$/.test(numero) && pode("painel.ver"))
      l.push({ id: "missao", grupo: "Ir para", rotulo: `Item #${numero}`, icone: "quadro", fazer: () => abrirNaMesa(guilda, `/missao/${numero}`, naMesa, ir) });
    for (const q of QUADROS_PAGINA)
      if (pode(q.permissao)) l.push({ id: `q-${q.id}`, grupo: "Abrir na mesa", rotulo: q.titulo, icone: ICONE_QUADRO[q.icone] ?? "grade", fazer: () => abrirNaMesa(guilda, q.caminho, naMesa, ir) });
    if (pode("missoes.editar")) l.push({ id: "capturar", grupo: "Ações", rotulo: "Capturar task", icone: "mais", dica: "N", fazer: () => window.dispatchEvent(new Event(EVENTO_CAPTURAR)) });
    if (pode("escriba.usar")) {
      l.push({ id: "escriba", grupo: "Ações", rotulo: "Abrir o escriba", icone: "conversa", fazer: () => window.dispatchEvent(new Event(EVENTO_ESCRIBA)) });
      if (projeto) l.push({ id: "conversa", grupo: "Ações", rotulo: `Nova conversa em ${projeto.nome}`, icone: "conversas", fazer: () => abrirConversa({ projetoId: projeto.id, sessaoId: null }) });
    }
    if (pode("terminal.usar"))
      for (const [t, nome] of [["claude", "Claude (CLI)"], ["codex", "Codex (CLI)"], ["shell", "PowerShell"]] as [InicioTerminal, string][])
        l.push({ id: `t-${t}`, grupo: "Terminal", rotulo: nome, icone: "terminal", fazer: () => abrirTerminalNaMesa(guilda, t, naMesa, ir) });
    for (const g of guildas)
      if (g.slug !== guilda) l.push({ id: `g-${g.slug}`, grupo: "Espaços de trabalho", rotulo: `Ir para ${g.nome}`, icone: "seguir", fazer: () => ir(`/${g.slug}/mesa`) });
    l.push({ id: "tema", grupo: "Preferências", rotulo: "Alternar tema claro/escuro", icone: "tema", fazer: alternarTema });
    if (pode("contas.gerir")) l.push({ id: "contas", grupo: "Preferências", rotulo: "Contas conectadas", icone: "link", fazer: () => ir(`/${guilda}/contas`) });
    l.push({ id: "conta", grupo: "Preferências", rotulo: "Minha conta", icone: "pessoa", fazer: () => ir("/conta") });
    const q = sem(busca.trim());
    return q && !/^#?\d+$/.test(q) ? l.filter((c) => sem(`${c.rotulo} ${c.grupo}`).includes(q)) : l;
  }, [busca, guilda, guildas, naMesa, pode, projeto, router]);

  function executar(c: Comando | undefined) {
    if (!c) return;
    setAberta(false);
    c.fazer();
  }

  function teclas(e: KeyboardEvent) {
    if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, comandos.length - 1));
    else if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
    else if (e.key === "Enter") executar(comandos[sel]);
    else return;
    e.preventDefault();
  }

  useEffect(() => {
    dialogo.current?.querySelector(`[data-indice="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  let grupoAnterior = "";
  return (
    <dialog ref={dialogo} className="gb-paleta" aria-label="Paleta de comandos" onClose={() => setAberta(false)} onClick={(e) => e.target === e.currentTarget && setAberta(false)}>
      <div className="gb-paleta__busca">
        <Icone nome="buscar" />
        <input
          ref={campo}
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setSel(0);
          }}
          onKeyDown={teclas}
          placeholder="Buscar comando, área ou número do item…"
          aria-label="Buscar comando"
          aria-controls="gb-paleta-lista"
          aria-activedescendant={comandos[sel] ? `gb-cmd-${comandos[sel].id}` : undefined}
          role="combobox"
          aria-expanded
        />
        <Atalho teclas={["Esc"]} />
      </div>
      <ul className="gb-paleta__lista" id="gb-paleta-lista" role="listbox">
        {comandos.map((c, i) => {
          const titulo = c.grupo !== grupoAnterior ? c.grupo : null;
          grupoAnterior = c.grupo;
          return (
            <li key={c.id} role="presentation">
              {titulo && <div className="gb-paleta__grupo">{titulo}</div>}
              <button
                type="button"
                role="option"
                id={`gb-cmd-${c.id}`}
                data-indice={i}
                aria-selected={i === sel}
                className="gb-paleta__item"
                onMouseMove={() => setSel(i)}
                onClick={() => executar(c)}
              >
                <Icone nome={c.icone} tamanho={18} />
                {c.rotulo}
                {c.dica && <Atalho teclas={[c.dica]} />}
              </button>
            </li>
          );
        })}
        {comandos.length === 0 && <li className="gb-paleta__vazio">Nada encontrado.</li>}
      </ul>
    </dialog>
  );
}
