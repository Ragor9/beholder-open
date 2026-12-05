"use client";

import { useRef, useState, useTransition } from "react";
import { apagarAnotacaoAcao, enviarAnotacaoAcao } from "@/app/acoes";
import { AreaTexto, Botao, BotaoIcone, Icone } from "@/componentes/ui/basicos";

export type AnotacaoVista = {
  id: number;
  autor: string;
  tipoAutor: "pessoa" | "claude" | "codex";
  texto: string;
  /** data e hora já formatadas no servidor (Brasília), para não variar entre servidor e navegador */
  quando: string;
  podeApagar: boolean;
};

const inicial = (nome: string) => nome.trim().charAt(0).toUpperCase() || "?";

/**
 * Acompanhamento da task no estilo do GLPI (D-47): cada anotação é uma mensagem com autor, data e
 * hora, da mais antiga para a mais nova. O campo embaixo envia (botão ou Ctrl+Enter).
 */
export function Acompanhamento({ guilda, missaoId, itens, podeEscrever }: { guilda: string; missaoId: number; itens: AnotacaoVista[]; podeEscrever: boolean }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const campo = useRef<HTMLTextAreaElement>(null);
  const idCampo = `anotacao-${missaoId}`;

  const enviar = () => {
    if (!texto.trim() || pendente) return;
    iniciar(async () => {
      const r = await enviarAnotacaoAcao(guilda, missaoId, texto);
      if (r.erro) setErro(r.erro);
      else {
        setTexto("");
        setErro(null);
        campo.current?.focus();
      }
    });
  };

  return (
    <section className="ui-grupo" aria-label="Acompanhamento">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          Acompanhamento <span className="ui-contador">{itens.length}</span>
        </h2>
      </div>

      {itens.length > 0 ? (
        <ol className="gb-acomp">
          {itens.map((a) => (
            <li key={a.id} className={`gb-acomp__item gb-acomp__item--${a.tipoAutor}`}>
              <span className="gb-acomp__avatar" aria-hidden>
                {a.tipoAutor === "pessoa" ? inicial(a.autor) : <Icone nome="brilho" tamanho={14} />}
              </span>
              <div className="gb-acomp__balao">
                <div className="gb-acomp__topo">
                  <strong>{a.autor}</strong>
                  <time className="ui-legenda">{a.quando}</time>
                  {a.podeApagar && (
                    <BotaoIcone
                      icone="apagar"
                      rotulo="Apagar anotação"
                      compacto
                      className="gb-acomp__apagar"
                      disabled={pendente}
                      onClick={() => iniciar(() => apagarAnotacaoAcao(guilda, a.id))}
                    />
                  )}
                </div>
                <p className="gb-acomp__texto">{a.texto}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="ui-legenda m-0">Nenhuma anotação ainda. O que você escrever aqui fica registrado com data e hora.</p>
      )}

      {podeEscrever && (
        <form
          className="gb-acomp__novo"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          <label htmlFor={idCampo} className="so-leitor">
            Nova anotação
          </label>
          <AreaTexto
            id={idCampo}
            ref={campo}
            rows={3}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                enviar();
              }
            }}
            placeholder="Escreva uma anotação: o que descobriu, com quem falou, o que falta"
          />
          <div className="gb-acomp__acoes">
            {erro && (
              <span className="ui-legenda" role="alert" style={{ color: "var(--gb-perigo)" }}>
                {erro}
              </span>
            )}
            <span className="ui-legenda">Ctrl+Enter envia</span>
            <Botao type="submit" variante="primario" icone="enviar" carregando={pendente} disabled={!texto.trim()}>
              Enviar
            </Botao>
          </div>
        </form>
      )}
    </section>
  );
}
