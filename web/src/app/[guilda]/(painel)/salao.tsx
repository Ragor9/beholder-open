"use client";

import { useState, useTransition } from "react";
import { capturarAcao, cumprirAcao, partirEmJornadaAcao } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Selo } from "@/componentes/selo";
import { Botao, Emblema, Entrada } from "@/componentes/ui/basicos";
import { LinhaLink } from "@/componentes/ui/navegacao";
import type { MissaoVista } from "@/lib/vistas";

// Salão (R3 do redesign): o resumo do dia. Uma missão em destaque com as ações, a próxima
// reunião, o que mais está no quadro em linhas e a captura rápida.

export function Salao({
  guilda,
  hoje,
  principal,
  quadro,
  total,
  sugeridas,
  convocacao,
  briefing,
}: {
  guilda: string;
  hoje: string;
  principal: MissaoVista | null;
  quadro: MissaoVista[];
  total: number;
  sugeridas: number;
  convocacao?: React.ReactNode;
  briefing?: React.ReactNode;
}) {
  const { pode } = useAcesso();
  const editar = pode("missoes.editar");
  const [pendente, iniciar] = useTransition();

  return (
    <div className="ui-tela">
      <p className="ui-legenda m-0 flex flex-wrap gap-x-3">
        <span className="first-letter:uppercase">{hoje}</span>
        {sugeridas > 0 && (
          <LinkQuadro href={`/${guilda}/quadro`} className="underline underline-offset-4">
            {sugeridas === 1 ? "1 sugestão esperando em Chamados" : `${sugeridas} sugestões esperando em Chamados`}
          </LinkQuadro>
        )}
      </p>

      {briefing}

      {principal ? (
        <section className="ui-grupo" aria-live="polite">
          <h2 className="ui-secao">
            {principal.tipo === "missao" ? (principal.emCurso ? "Chamado em atendimento" : "Próximo chamado") : principal.emCurso ? "Task em atendimento" : "Próxima task"}
          </h2>
          <div className="ui-cartao" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="ui-ficha__topo">
              <Selo rank={principal.rank} tamanho="lg" />
              <div className="min-w-0 flex-1">
                <h3 className="ui-ficha__titulo">
                  <LinkQuadro href={`/${guilda}/missao/${principal.id}`} className="no-underline hover:underline underline-offset-4">
                    {principal.titulo}
                  </LinkQuadro>
                </h3>
                <div className="ui-ficha__meta">
                  <span>{principal.contexto}</span>
                  {principal.emCurso && <Emblema tom="destaque">Em atendimento</Emblema>}
                  {principal.prazo && <Emblema tom={principal.atrasada ? "perigo" : undefined}>{principal.prazo}</Emblema>}
                </div>
              </div>
            </div>
            {editar && (
              <div className="ui-acoes">
                <Botao variante="primario" icone="tocar" disabled={pendente} onClick={() => iniciar(() => partirEmJornadaAcao(guilda, principal.id))}>
                  Atender agora
                </Botao>
                <Botao icone="certo" disabled={pendente} onClick={() => iniciar(() => cumprirAcao(guilda, principal.id))}>
                  Concluir
                </Botao>
              </div>
            )}
          </div>
        </section>
      ) : (
        <p className="ui-vazio ui-lista--caixa">
          <strong className="ui-forte block" style={{ color: "var(--gb-texto)" }}>
            Nada pendente agora.
          </strong>
          {editar && "O que aparecer, escreva na caixa abaixo."}
        </p>
      )}

      {convocacao}

      {quadro.length > 0 && (
        <section className="ui-grupo">
          <div className="ui-grupo__topo">
            <h2 className="ui-secao">Em andamento</h2>
            {total > quadro.length + 1 && (
              <LinkQuadro href={`/${guilda}/quadro`} className="ui-legenda underline underline-offset-4">
                Ver todos ({total})
              </LinkQuadro>
            )}
          </div>
          <div className="ui-lista ui-lista--caixa">
            {quadro.map((m) => (
              <LinhaLink key={m.id} href={`/${guilda}/missao/${m.id}`} inicio={<Selo rank={m.rank} />} titulo={m.titulo} meta={m.contexto} fim={m.prazo} fimPerigo={m.atrasada} />
            ))}
          </div>
        </section>
      )}

      {editar && <CapturaNoSalao guilda={guilda} />}
    </div>
  );
}

function CapturaNoSalao({ guilda }: { guilda: string }) {
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState(false);
  const [pendente, iniciar] = useTransition();
  return (
    <form
      className="ui-grupo"
      onSubmit={(e) => {
        e.preventDefault();
        const t = texto.trim();
        if (!t) return;
        iniciar(async () => {
          await capturarAcao(guilda, t);
          setTexto("");
          setAviso(true);
          setTimeout(() => setAviso(false), 1800);
        });
      }}
    >
      <label htmlFor="captura" className="ui-secao">
        Capturar task
      </label>
      <Entrada id="captura" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Um novo pedido chegou? Escreva e aperte Enter" disabled={pendente} autoComplete="off" />
      <span className="ui-grupo__nota" role="status" style={{ minHeight: 16 }}>
        {aviso ? "Adicionada em Task" : ""}
      </span>
    </form>
  );
}
