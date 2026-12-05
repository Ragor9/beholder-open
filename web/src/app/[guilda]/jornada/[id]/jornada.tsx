"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { cumprirEVoltarAcao } from "@/app/acoes";
import { Selo } from "@/componentes/selo";
import type { Rank } from "@/db/schema";

const OPCOES = [15, 25, 50];

/** Modo foco: só a missão, o cronômetro e três botões. */
export function Jornada({ guilda, id, rank, titulo, contexto }: { guilda: string; id: number; rank: Rank; titulo: string; contexto: string }) {
  const [minutos, setMinutos] = useState(25);
  const [restante, setRestante] = useState(25 * 60);
  const [rodando, setRodando] = useState(false);
  const [carimbo, setCarimbo] = useState(false);
  const [pendente, iniciar] = useTransition();
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!rodando) return;
    relogio.current = setInterval(() => {
      setRestante((r) => {
        if (r <= 1) {
          setRodando(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => {
      if (relogio.current) clearInterval(relogio.current);
    };
  }, [rodando]);

  useEffect(() => {
    document.title = rodando ? `${formatar(restante)} · Em jornada` : "Em jornada · Beholder";
  }, [restante, rodando]);

  const inicial = restante === minutos * 60;

  return (
    <main
      className="min-h-dvh box-border flex flex-col items-center justify-center text-center"
      style={{ padding: "32px max(16px, env(safe-area-inset-left, 0px))", background: "var(--pergaminho)" }}
    >
      <div className="relative w-full max-w-[640px] flex flex-col items-center gap-2.5">
        <div className="gb-rotulo">Em jornada</div>
        <Selo rank={rank} tamanho="lg" />
        <h1 className="missao-jornada m-0">{titulo}</h1>
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>{contexto}</p>

        <div className="cronometro mt-7" role="timer" aria-label={`Faltam ${formatar(restante)}`}>{formatar(restante)}</div>
        {inicial && !rodando ? (
          <div className="flex gap-2" role="group" aria-label="Duração">
            {OPCOES.map((m) => (
              <button
                key={m}
                type="button"
                className={`gb-botao${m === minutos ? " gb-botao--primario" : ""}`}
                style={{ padding: "3px 10px" }}
                aria-pressed={m === minutos}
                onClick={() => {
                  setMinutos(m);
                  setRestante(m * 60);
                }}
              >
                {m} min
              </button>
            ))}
          </div>
        ) : (
          <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
            {restante === 0 ? "Tempo cumprido. Respire antes da próxima." : "Avisos pausados. Só passam reuniões e rank S."}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-2 mt-6">
          <button type="button" className="gb-botao gb-botao--primario" onClick={() => setRodando(!rodando)} disabled={restante === 0}>
            {rodando ? "Pausar" : inicial ? "Iniciar" : "Continuar"}
          </button>
          <button
            type="button"
            className="gb-botao"
            disabled={pendente || carimbo}
            onClick={() => {
              setRodando(false);
              setCarimbo(true);
              setTimeout(() => iniciar(() => cumprirEVoltarAcao(guilda, id)), 850);
            }}
          >
            Concluído
          </button>
          <Link className="gb-botao gb-botao--discreto" href={`/${guilda}/missao/${id}`}>Sair do foco</Link>
        </div>

        {carimbo && (
          <span className="gb-carimbo gb-carimbo--animado absolute right-6 top-10" style={{ fontSize: 18 }} aria-hidden>
            Concluir
          </span>
        )}
      </div>
    </main>
  );
}

function formatar(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
