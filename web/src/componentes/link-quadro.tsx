"use client";

import Link from "next/link";
import { createContext, useContext, type ComponentProps, type FormEvent } from "react";

// Navegação dentro de um quadro da área de trabalho (etapa 8). As telas usam LinkQuadro no
// lugar do Link: fora da mesa ele É o Link de sempre; dentro de um quadro, o clique muda o que
// o quadro mostra (filtros, quinzena, busca) ou abre a missão/nota num quadro novo, sem sair
// da mesa. Ctrl/⌘/clique do meio continuam abrindo em outra aba do navegador.

export type Quadro = {
  /** muda o que este quadro mostra, ou abre noutro quadro quando é outra tela */
  navegar: (href: string) => void;
  /** fecha este quadro (ex.: missão apagada ou cumprida) */
  fechar: () => void;
};

export const ContextoQuadro = createContext<Quadro | null>(null);

/** O quadro em que este componente está, ou null fora da área de trabalho. */
export function useQuadro(): Quadro | null {
  return useContext(ContextoQuadro);
}

export function LinkQuadro(props: ComponentProps<typeof Link>) {
  const quadro = useQuadro();
  const { href, onClick, target } = props;
  if (!quadro || target || typeof href !== "string" || /^[a-z]+:/i.test(href)) return <Link {...props} />;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { prefetch, replace, scroll, shallow, passHref, legacyBehavior, locale, onNavigate, ...resto } = props;
  return (
    <a
      {...resto}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        quadro.navegar(href);
      }}
    />
  );
}

/** Formulário de busca (GET) que, dentro de um quadro, refaz o quadro em vez de trocar de página. */
export function FormQuadro({ action, children, ...resto }: Omit<ComponentProps<"form">, "action"> & { action: string }) {
  const quadro = useQuadro();
  return (
    <form
      {...resto}
      action={action}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        if (!quadro) return;
        e.preventDefault();
        const q = new URLSearchParams();
        new FormData(e.currentTarget).forEach((v, k) => {
          if (typeof v === "string" && v) q.set(k, v);
        });
        const s = q.toString();
        quadro.navegar(s ? `${action}?${s}` : action);
      }}
    >
      {children}
    </form>
  );
}
