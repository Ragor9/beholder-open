"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconUserCircle } from "@tabler/icons-react";
import { NOME_PAPEL } from "@/lib/permissoes";
import { useAcesso } from "./acesso";

/** Menu da conta no topo: quem está logado, acessos (administrador), trocar senha e sair. */
export function MenuConta() {
  const { guilda } = useParams<{ guilda: string }>();
  const { nome, login, papel, pode } = useAcesso();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  if (!papel) return null;

  async function sair() {
    await fetch("/api/sessao", { method: "DELETE" });
    window.location.assign("/entrar");
  }

  const item = "block w-full text-left px-3 py-2 apoio no-underline hover:bg-[var(--pergaminho-2)]";
  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        className="gb-barra__icone"
        aria-label={`Conta de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        title={nome}
        onClick={() => setAberto((a) => !a)}
      >
        <IconUserCircle size={20} stroke={1.75} aria-hidden />
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute right-0 mt-2 z-50 flex flex-col py-1"
          style={{ minWidth: 220, background: "var(--pergaminho)", color: "var(--tinta)", border: "1px solid var(--linha-forte)", borderRadius: "var(--raio-controle)", boxShadow: "0 6px 20px rgb(0 0 0 / 0.18)" }}
        >
          <div className="px-3 py-2" style={{ borderBottom: "1px solid var(--linha)" }}>
            <div className="corpo" style={{ fontWeight: 500 }}>{nome}</div>
            <div className="mini" style={{ color: "var(--tinta-2)" }}>
              {login} · {NOME_PAPEL[papel]}
            </div>
          </div>
          {pode("usuarios.gerir") && (
            <Link role="menuitem" href={`/${guilda}/pessoas`} className={item} style={{ color: "inherit" }} onClick={() => setAberto(false)}>
              Pessoas e acessos
            </Link>
          )}
          {pode("contas.gerir") && (
            <Link role="menuitem" href={`/${guilda}/contas`} className={item} style={{ color: "inherit" }} onClick={() => setAberto(false)}>
              Contas de trabalho (e-mail e agenda)
            </Link>
          )}
          <Link role="menuitem" href="/conta" className={item} style={{ color: "inherit" }} onClick={() => setAberto(false)}>
            Minha conta (senha e recuperação)
          </Link>
          <button type="button" role="menuitem" className={item} style={{ color: "var(--perigo)" }} onClick={sair}>
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
