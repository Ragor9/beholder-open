"use client";

import { useAcesso } from "./acesso";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { capturarAcao } from "@/app/acoes";
import { EVENTO_CAPTURAR } from "./botoes-topo";

/** Captura rápida em qualquer tela: tecla N ou o botão + da barra. */
/** Só quem pode mexer em missões tem a captura (botão + e tecla N). */
export function CapturaGlobal() {
  const { pode } = useAcesso();
  return pode("missoes.editar") ? <CapturaGlobalAtiva /> : null;
}

function CapturaGlobalAtiva() {
  const { guilda } = useParams<{ guilda: string }>();
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState(false);
  const [pendente, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const abrir = () => setAberta(true);
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      const digitando = alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT" || alvo.isContentEditable);
      if (!digitando && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        setAberta(true);
      }
      if (e.key === "Escape") setAberta(false);
    };
    window.addEventListener(EVENTO_CAPTURAR, abrir);
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener(EVENTO_CAPTURAR, abrir);
      window.removeEventListener("keydown", tecla);
    };
  }, []);

  useEffect(() => {
    if (aberta) campo.current?.focus();
  }, [aberta]);

  if (!aberta && !aviso) return null;

  return (
    <div className="fixed inset-x-0 z-30 flex justify-center px-4" style={{ bottom: "calc(76px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="gb-cartao w-full max-w-[720px] flex flex-col gap-2">
        {aberta ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const t = texto.trim();
              if (!t) return;
              iniciar(async () => {
                await capturarAcao(guilda, t);
                setTexto("");
                setAberta(false);
                setAviso(true);
                setTimeout(() => setAviso(false), 1800);
              });
            }}
          >
            <label htmlFor="captura-global" className="gb-rotulo">Capturar task</label>
            <input
              id="captura-global"
              ref={campo}
              className="gb-captura mt-1.5"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Um novo pedido chegou à taverna? Escreva e aperte Enter"
              disabled={pendente}
              autoComplete="off"
            />
            <p className="apoio mt-1.5" style={{ color: "var(--tinta-2)" }}>Esc fecha. Vai para Task como rank C, para o escriba organizar.</p>
          </form>
        ) : (
          <p className="apoio m-0" style={{ color: "var(--tinta-2)" }} role="status">Adicionada em Task</p>
        )}
      </div>
    </div>
  );
}
