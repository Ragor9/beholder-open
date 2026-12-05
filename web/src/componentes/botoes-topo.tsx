"use client";

import { useSyncExternalStore } from "react";
import { IconFeather, IconMoon, IconPlus, IconSun } from "@tabler/icons-react";
import { useAcesso } from "./acesso";
import { IndicadorConsumo } from "./indicador-consumo";
import { MenuConta } from "./menu-conta";

export const EVENTO_CAPTURAR = "gb:capturar";
export const EVENTO_ESCRIBA = "gb:escriba";
const EVENTO_TEMA = "gb:tema";

// O tema mora no atributo data-theme do <html> (o script do layout o define antes da pintura).
export function assinarTema(avisar: () => void) {
  window.addEventListener(EVENTO_TEMA, avisar);
  return () => window.removeEventListener(EVENTO_TEMA, avisar);
}
export const lerNoite = () => document.documentElement.dataset.theme === "noite";
export const lerNoiteNoServidor = () => false;

/** Alterna dia/noite e avisa quem acompanha o tema. */
export function alternarTema() {
  const proximo = lerNoite() ? "dia" : "noite";
  document.documentElement.dataset.theme = proximo;
  try {
    localStorage.setItem("gb-tema", proximo);
  } catch {}
  window.dispatchEvent(new Event(EVENTO_TEMA));
}

export function BotoesTopo() {
  const noite = useSyncExternalStore(assinarTema, lerNoite, lerNoiteNoServidor);
  const { pode } = useAcesso();

  return (
    <>
      {pode("missoes.editar") && (
        <button type="button" className="gb-barra__icone" aria-label="Capturar task (tecla N)" title="Capturar task (N)"
          onClick={() => window.dispatchEvent(new Event(EVENTO_CAPTURAR))}>
          <IconPlus size={20} stroke={1.75} aria-hidden />
        </button>
      )}
      {pode("escriba.usar") && (
        <button type="button" className="gb-barra__icone" aria-label="Abrir o escriba" title="Escriba"
          onClick={() => window.dispatchEvent(new Event(EVENTO_ESCRIBA))}>
          <IconFeather size={20} stroke={1.75} aria-hidden />
        </button>
      )}
      <IndicadorConsumo />
      <button type="button" className="gb-barra__icone" aria-label={noite ? "Mudar para o dia" : "Mudar para a noite"} onClick={alternarTema}>
        {noite ? <IconSun size={20} stroke={1.75} aria-hidden /> : <IconMoon size={20} stroke={1.75} aria-hidden />}
      </button>
      <MenuConta />
    </>
  );
}
