"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAcesso } from "./acesso";
import { MarcaDoAgente } from "./marcas-agentes";

// Indicador de consumo de IA na barra do topo (PLANO-V2 §5.2): um anel por agente (Claude e
// Codex) com o % usado da janela de 5 h; ao clicar, as janelas com a hora de renovação e os
// tokens de hoje e da semana. As janelas vêm dos próprios CLIs (a conta inteira, não só o que
// rodou pelo Beholder); os tokens, só do que rodou aqui.

type Agente = "claude-code" | "codex";
type Linha = { provedor: string; modelo: string; entrada: number; saida: number; cache: number; custo: number; execucoes: number };
type Janela = { provedor: string; janela: string; utilizacao: number | null; renovaEm: string | null; atualizadoEm: string };
type Resumo = { hoje: Linha[]; semana: Linha[]; limites: Janela[]; atualizando?: boolean };

const AGENTES: Agente[] = ["claude-code", "codex"];
const NOME: Record<string, string> = { "claude-code": "Claude", codex: "Codex" };
const fmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} mi` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n));
const pct = (u: number | null) => (u == null ? null : Math.round(u <= 1 ? u * 100 : u));
const quando = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "?");
function nomeJanela(j: string): string {
  if (j === "5h") return "janela de 5 h";
  if (j === "7d") return "semana";
  if (j.startsWith("7d ")) return `semana · ${j.slice(3)}`;
  return j;
}
function idade(s: string): string {
  const min = Math.round((Date.now() - new Date(s).getTime()) / 60_000);
  return min < 1 ? "agora" : min < 60 ? `há ${min} min` : `há ${Math.round(min / 60)} h`;
}
function cor(p: number | null): string {
  if (p == null) return "var(--madeira-texto)";
  if (p >= 90) return "var(--perigo)";
  if (p >= 70) return "#d99a2b";
  return "#7fb069";
}

function Anel({ agente, p }: { agente: Agente; p: number | null }) {
  const raio = 9.5;
  const volta = 2 * Math.PI * raio;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: 24, height: 24 }}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="absolute inset-0">
        <circle cx="12" cy="12" r={raio} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
        {p != null && (
          <circle cx="12" cy="12" r={raio} fill="none" stroke={cor(p)} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(Math.min(p, 100) / 100) * volta} ${volta}`} transform="rotate(-90 12 12)" />
        )}
      </svg>
      <MarcaDoAgente agente={agente} tamanho={11} />
    </span>
  );
}

export function IndicadorConsumo() {
  const { pode } = useAcesso();
  return pode("escriba.usar") ? <Indicador /> : null;
}

function Indicador() {
  const [dados, setDados] = useState<Resumo | null>(null);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  const ler = useCallback(async (esperar = false) => {
    try {
      const r = await fetch(`/api/consumo${esperar ? "?esperar=1" : ""}`);
      if (!r.ok) return;
      const j = (await r.json()) as Resumo;
      setDados(j);
      // a leitura dos CLIs começou agora: busca de novo, esperando ela terminar
      if (j.atualizando) {
        const r2 = await fetch("/api/consumo?esperar=1");
        if (r2.ok) setDados((await r2.json()) as Resumo);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const t0 = setTimeout(() => void ler(), 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void ler();
    }, 60_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [ler]);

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

  const cinco = (a: Agente) => pct(dados?.limites.find((l) => l.provedor === a && l.janela === "5h")?.utilizacao ?? null);
  const titulo = AGENTES.map((a) => `${NOME[a]}: ${cinco(a) == null ? "?" : `${cinco(a)}%`} da janela de 5 h`).join(" · ");

  const porAgente = (linhas: Linha[]) => {
    const m = new Map<string, Linha[]>();
    for (const l of linhas) m.set(l.provedor, [...(m.get(l.provedor) ?? []), l]);
    return [...m.entries()];
  };
  const total = (ls: Linha[]) => ls.reduce((a, l) => a + l.entrada + l.cache + l.saida, 0);
  const ordem = (j: string) => (j === "5h" ? 0 : j === "7d" ? 1 : 2);

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        className="gb-barra__icone flex items-center gap-1"
        style={{ width: "auto", paddingInline: 4 }}
        aria-label={`Consumo de IA. ${titulo}`}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        title={titulo}
        onClick={() => {
          setAberto((a) => !a);
          void ler(true);
        }}
      >
        {AGENTES.map((a) => (
          <Anel key={a} agente={a} p={cinco(a)} />
        ))}
      </button>
      {aberto && (
        <div
          role="dialog"
          aria-label="Consumo de IA"
          className="absolute right-0 mt-2 z-50 flex flex-col gap-3 p-3"
          style={{ width: 320, maxWidth: "calc(100vw - 32px)", background: "var(--pergaminho)", color: "var(--tinta)", border: "1px solid var(--linha-forte)", borderRadius: "var(--raio-controle)", boxShadow: "0 6px 20px rgb(0 0 0 / 0.18)" }}
        >
          <div className="gb-rotulo m-0">Consumo de IA</div>
          {!dados && <p className="apoio m-0">lendo…</p>}
          {dados && (
            <>
              {AGENTES.map((a) => {
                const js = dados.limites.filter((l) => l.provedor === a).sort((x, y) => ordem(x.janela) - ordem(y.janela));
                return (
                  <section key={a} className="flex flex-col gap-1.5">
                    <span className="flex items-center gap-1.5 apoio" style={{ fontWeight: 500 }}>
                      <MarcaDoAgente agente={a} tamanho={14} /> {NOME[a]}
                      {js[0] && <span className="mini" style={{ color: "var(--tinta-3)", fontWeight: 400 }}>· lido {idade(js[0].atualizadoEm)}</span>}
                    </span>
                    {js.length === 0 && <span className="mini" style={{ color: "var(--tinta-2)" }}>{dados.atualizando ? "lendo do CLI…" : "sem leitura (o CLI está instalado e logado?)"}</span>}
                    {js.map((l) => {
                      const v = pct(l.utilizacao);
                      return (
                        <div key={l.janela} className="flex flex-col gap-0.5">
                          <div className="flex justify-between apoio">
                            <span>{nomeJanela(l.janela)}</span>
                            <span style={{ fontWeight: 500 }}>{v == null ? "?" : `${v}%`}</span>
                          </div>
                          <div style={{ height: 6, borderRadius: 3, background: "var(--pergaminho-2)", overflow: "hidden" }}>
                            <div style={{ width: `${Math.min(v ?? 0, 100)}%`, height: "100%", background: cor(v) }} />
                          </div>
                          <span className="mini" style={{ color: "var(--tinta-3)" }}>renova {quando(l.renovaEm)}</span>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
              {(["hoje", "semana"] as const).map((k) => (
                <section key={k} className="flex flex-col gap-1" style={{ borderTop: "1px solid var(--linha)", paddingTop: 8 }}>
                  <span className="mini" style={{ color: "var(--tinta-2)" }}>{k === "hoje" ? "Tokens pelo Beholder hoje" : "Tokens pelo Beholder em 7 dias"}</span>
                  {dados[k].length === 0 && <span className="apoio">nada ainda</span>}
                  {porAgente(dados[k]).map(([prov, ls]) => (
                    <div key={prov} className="flex flex-col">
                      <div className="flex justify-between apoio">
                        <span style={{ fontWeight: 500 }}>{NOME[prov] ?? prov}</span>
                        <span>
                          {fmt(total(ls))} · {ls.reduce((a, l) => a + l.execucoes, 0)} pedidos
                        </span>
                      </div>
                      {ls.map((l) => (
                        <div key={l.modelo} className="flex justify-between mini" style={{ color: "var(--tinta-2)" }}>
                          <span className="truncate">{l.modelo}</span>
                          <span>
                            {fmt(l.entrada + l.cache)} entr. · {fmt(l.saida)} saída{l.custo > 0 ? ` · ~US$ ${l.custo.toFixed(2).replace(".", ",")}` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              ))}
              <span className="mini" style={{ color: "var(--tinta-3)" }}>
                Os limites vêm dos próprios CLIs (a conta toda). Os tokens só contam o que rodou pelo Beholder; US$ é equivalente de API, só referência.
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
