"use client";

import { useSyncExternalStore } from "react";

// O GLPI logado proíbe abrir dentro de outro site (X-Frame-Options), então o quadro fala com o
// proxy local (scripts/proxy-glpi.mjs, D-42) no mesmo host do painel, em outra porta.
const nada = () => () => {};

export function QuadroGlpi({ porta, raiz, caminho }: { porta: number; raiz: string; caminho: string }) {
  const host = useSyncExternalStore(nada, () => window.location.hostname, () => "");
  return (
    <>
      <div className="gb-glpi__barra">
        <span className="ui-legenda">Não carregou? O proxy do GLPI sobe junto com o painel (abrir.ps1); reinicie-o ou</span>
        <a href={raiz} target="_blank" rel="noreferrer">
          abra o GLPI em outra janela
        </a>
      </div>
      {host && <iframe title="GLPI" src={`http://${host}:${porta}${caminho}`} className="gb-glpi__quadro" />}
    </>
  );
}
