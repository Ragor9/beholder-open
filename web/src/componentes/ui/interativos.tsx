"use client";

// Componentes base com estado (R0 do redesign): menu, abas, segmentos, diálogo e avisos.
// Teclado completo em todos: setas, Home/End, Esc, Enter/Espaço.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icone, type NomeIcone } from "./basicos";

// ---------------------------------------------------------------- menu (flyout acrílico)

export type ItemMenu =
  | { tipo?: "item"; rotulo: string; icone?: NomeIcone; atalho?: string[]; perigo?: boolean; marcado?: boolean; desligado?: boolean; aoEscolher: () => void }
  | { tipo: "separador" }
  | { tipo: "grupo"; rotulo: string };

/**
 * Menu de ações. `gatilho` recebe as props para pôr no botão que abre.
 * <Menu itens={[...]} gatilho={(p) => <BotaoIcone icone="reticencias" rotulo="Mais" {...p} />} />
 */
export function Menu({
  itens,
  gatilho,
  lado = "baixo-fim",
}: {
  itens: ItemMenu[];
  gatilho: (p: { "aria-haspopup": "menu"; "aria-expanded": boolean; "aria-controls": string; onClick: () => void; onKeyDown: (e: KeyboardEvent) => void }) => ReactNode;
  lado?: "baixo-fim" | "baixo-inicio" | "cima-inicio";
}) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const caixa = useRef<HTMLSpanElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  const botoes = () => [...(lista.current?.querySelectorAll<HTMLButtonElement>("button[role^=menuitem]:not(:disabled)") ?? [])];
  const fechar = useCallback((devolverFoco = true) => {
    setAberto(false);
    if (devolverFoco) caixa.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
  }, []);

  useEffect(() => {
    if (!aberto) return;
    botoes()[0]?.focus();
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) fechar(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto, fechar]);

  function teclas(e: KeyboardEvent) {
    const l = botoes();
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") l[(i + 1) % l.length]?.focus();
    else if (e.key === "ArrowUp") l[(i - 1 + l.length) % l.length]?.focus();
    else if (e.key === "Home") l[0]?.focus();
    else if (e.key === "End") l[l.length - 1]?.focus();
    else if (e.key === "Escape" || e.key === "Tab") fechar(e.key === "Escape");
    else return;
    e.preventDefault();
  }

  return (
    <span className="ui-ancora" ref={caixa}>
      {gatilho({
        "aria-haspopup": "menu",
        "aria-expanded": aberto,
        "aria-controls": id,
        onClick: () => setAberto((a) => !a),
        onKeyDown: (e) => {
          if (e.key === "ArrowDown" && !aberto) {
            e.preventDefault();
            setAberto(true);
          }
        },
      })}
      {aberto && (
        <div className="ui-flyout" data-lado={lado} role="menu" id={id} ref={lista} onKeyDown={teclas}>
          {itens.map((it, n) =>
            it.tipo === "separador" ? (
              <hr key={n} className="ui-menu__sep" />
            ) : it.tipo === "grupo" ? (
              <div key={n} className="ui-menu__grupo" role="presentation">
                {it.rotulo}
              </div>
            ) : (
              <button
                key={n}
                type="button"
                role={it.marcado === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={it.marcado}
                disabled={it.desligado}
                className={`ui-menu__item${it.perigo ? " ui-menu__item--perigo" : ""}`}
                onClick={() => {
                  fechar();
                  it.aoEscolher();
                }}
              >
                {it.icone ? <Icone nome={it.icone} tamanho={16} /> : <span style={{ width: 16 }} />}
                {it.rotulo}
                {it.atalho && (
                  <span className="ui-atalho">
                    {it.atalho.map((t) => (
                      <kbd key={t}>{t}</kbd>
                    ))}
                  </span>
                )}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  );
}

// ---------------------------------------------------------------- abas (pivot)

export function Abas<T extends string>({ abas, valor, aoMudar, rotulo }: { abas: { id: T; rotulo: string; contador?: number }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  const lista = useRef<HTMLDivElement>(null);
  function teclas(e: KeyboardEvent) {
    const i = abas.findIndex((a) => a.id === valor);
    const prox = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? abas.length - 1 : null;
    if (prox == null) return;
    e.preventDefault();
    const a = abas[(prox + abas.length) % abas.length];
    aoMudar(a.id);
    lista.current?.querySelector<HTMLElement>(`[data-aba="${a.id}"]`)?.focus();
  }
  return (
    <div className="ui-abas" role="tablist" aria-label={rotulo} ref={lista} onKeyDown={teclas}>
      {abas.map((a) => (
        <button key={a.id} type="button" role="tab" data-aba={a.id} className="ui-aba" aria-selected={a.id === valor} tabIndex={a.id === valor ? 0 : -1} onClick={() => aoMudar(a.id)}>
          {a.rotulo}
          {a.contador != null && <span className="ui-contador">{a.contador}</span>}
        </button>
      ))}
    </div>
  );
}

/** Filtro curto de escolha única (Todas · S · A · B · C). */
export function Segmentos<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: { id: T; rotulo: ReactNode }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <div className="ui-segmentos" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" className="ui-segmento" aria-pressed={o.id === valor} onClick={() => aoMudar(o.id)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- diálogo

/** Diálogo modal nativo (<dialog>): Esc fecha, foco preso, fundo escurecido. */
export function Dialogo({ aberto, aoFechar, titulo, children, acoes }: { aberto: boolean; aoFechar: () => void; titulo: string; children: ReactNode; acoes: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog ref={ref} className="ui-dialogo" aria-labelledby={id} onClose={aoFechar} onCancel={aoFechar}>
      <div className="ui-dialogo__corpo">
        <h2 id={id} className="ui-subtitulo">
          {titulo}
        </h2>
        {children}
      </div>
      <div className="ui-dialogo__acoes">{acoes}</div>
    </dialog>
  );
}

// ---------------------------------------------------------------- avisos (toasts)

type Aviso = { id: number; tom: "sucesso" | "erro" | "info"; titulo: string; texto?: string };
const ContextoAvisos = createContext<(a: Omit<Aviso, "id">) => void>(() => {});

/** Avisos curtos no canto inferior direito; somem em 5 s (erro fica até fechar). */
export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const tirar = useCallback((id: number) => setAvisos((l) => l.filter((a) => a.id !== id)), []);
  const avisar = useCallback(
    (a: Omit<Aviso, "id">) => {
      const id = ++n.current;
      setAvisos((l) => [...l.slice(-3), { ...a, id }]);
      if (a.tom !== "erro") setTimeout(() => tirar(id), 5000);
    },
    [tirar],
  );
  const ICONE: Record<Aviso["tom"], NomeIcone> = { sucesso: "certoCirculo", erro: "erro", info: "info" };
  return (
    <ContextoAvisos.Provider value={avisar}>
      {children}
      <div className="ui-avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`ui-aviso ui-aviso--${a.tom}`}>
            <Icone nome={ICONE[a.tom]} cheio />
            <div>
              <div className="ui-aviso__titulo">{a.titulo}</div>
              {a.texto && <div className="ui-aviso__texto">{a.texto}</div>}
            </div>
            <button type="button" className="ui-botao-icone ui-botao-icone--compacto" aria-label="Fechar aviso" onClick={() => tirar(a.id)}>
              <Icone nome="fechar" tamanho={14} />
            </button>
          </div>
        ))}
      </div>
    </ContextoAvisos.Provider>
  );
}
export const useAvisos = () => useContext(ContextoAvisos);
