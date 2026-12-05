"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { acompanharDoPainelAcao, painelChamadosAcao } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { LinkQuadro } from "@/componentes/link-quadro";
import { ResultadoAcompanhar, type Resultado } from "./resultado-acompanhar";
import { Selo } from "@/componentes/selo";
import { Botao, Emblema, Icone } from "@/componentes/ui/basicos";
import type { Rank } from "@/db/schema";
import type { PainelChamados } from "@/lib/chamados";
import { STATUS_GLPI } from "@/lib/status";

// Painel de chamados (D-41): três blocos para reduzir — Novos, Em atendimento (vinculados a mim)
// e Pendentes — e os chamados do bloco escolhido em cartões, não em lista. Só leitura no GLPI;
// "Acompanhar" cria o card pessoal (a escolha é da pessoa).

type Grupo = keyof PainelChamados;
const GRUPOS: { id: Grupo; rotulo: string; dica: string; tom: string }[] = [
  { id: "novos", rotulo: "Novos", dica: "Na fila, ainda sem técnico", tom: "var(--gb-cor-aviso, #b7791f)" },
  { id: "atendimento", rotulo: "Em atendimento", dica: "Atribuídos ou planejados, vinculados a você", tom: "var(--gb-cor-destaque, #2a9d8f)" },
  { id: "pendentes", rotulo: "Pendentes", dica: "Aguardando retorno, vinculados a você", tom: "var(--gb-cor-perigo, #c2410c)" },
];
const RANK: Record<number, Rank> = { 6: "S", 5: "S", 4: "A", 3: "B" };

function quando(iso: string | null): string {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} d`;
}

export function PainelGlpi({ guilda, chamadoUrl }: { guilda: string; chamadoUrl: string | null }) {
  const { pode } = useAcesso();
  const [dados, setDados] = useState<PainelChamados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [grupo, setGrupo] = useState<Grupo>("novos");
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    const r = await painelChamadosAcao(guilda);
    if ("erro" in r) setErro(r.erro ?? "Falhou");
    else setDados(r);
    setCarregando(false);
  }, [guilda]);

  useEffect(() => {
    // carga inicial do painel (dados externos); o estado só muda depois da resposta
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  if (!pode("glpi.sincronizar")) return null;

  const lista = (dados?.[grupo].chamados ?? []).filter((c) => {
    const t = busca.trim().toLowerCase();
    return !t || `${c.numero} ${c.titulo} ${c.requerente ?? ""} ${c.categoria ?? ""}`.toLowerCase().includes(t);
  });

  const acompanhar = (numeros: number[]) =>
    iniciar(async () => {
      setResultado(null);
      const r = await acompanharDoPainelAcao(guilda, numeros);
      if ("erro" in r) setAviso(r.erro ?? "Falhou");
      else {
        setAviso(null);
        setResultado({ destinos: r.destinos, pedidos: numeros });
        await carregar();
      }
    });
  const semCard = lista.filter((c) => !c.jaAcompanha).map((c) => c.numero);

  return (
    <section className="ui-grupo" aria-label="Painel de chamados do GLPI">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">Painel do GLPI</h2>
        <Botao variante="sutil" icone="atualizar" carregando={carregando} onClick={carregar} title="Busca de novo no GLPI">
          Atualizar
        </Botao>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        {GRUPOS.map((g) => {
          const ativo = grupo === g.id;
          return (
            <button
              key={g.id}
              type="button"
              className="ui-cartao"
              aria-pressed={ativo}
              title={g.dica}
              onClick={() => setGrupo(g.id)}
              style={{
                textAlign: "left",
                padding: 14,
                cursor: "pointer",
                borderLeft: `4px solid ${g.tom}`,
                outline: ativo ? `2px solid ${g.tom}` : undefined,
                opacity: ativo ? 1 : 0.8,
              }}
            >
              <span className="ui-legenda" style={{ display: "block" }}>
                {g.rotulo}
              </span>
              <span style={{ fontSize: 34, lineHeight: "40px", fontWeight: 600 }}>{dados ? dados[g.id].total : "–"}</span>
            </button>
          );
        })}
      </div>

      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo, #b42318)" }}>
          {erro}
        </p>
      )}
      {resultado && <ResultadoAcompanhar guilda={guilda} {...resultado} />}
      {aviso && (
        <p className="apoio m-0" role="status">
          {aviso}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className="ui-entrada" style={{ width: "auto", minWidth: 220 }} placeholder="Filtrar neste bloco…" aria-label="Filtrar chamados" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {pode("missoes.editar") && semCard.length > 0 && (
          <Botao variante="sutil" icone="certo" carregando={pendente} onClick={() => acompanhar(semCard)}>
            Acompanhar todos ({semCard.length})
          </Botao>
        )}
        {dados && dados[grupo].total > dados[grupo].chamados.length && <span className="ui-legenda">mostrando {dados[grupo].chamados.length} de {dados[grupo].total}</span>}
      </div>

      {dados && lista.length === 0 && <p className="ui-vazio ui-lista--caixa">{busca ? "Nada neste bloco com esse filtro." : "Nenhum chamado neste bloco. 🎯"}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
        {lista.map((c) => (
          <article key={c.numero} className="ui-cartao" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="flex items-center gap-2">
              <Selo rank={RANK[c.prioridade] ?? "C"} />
              {chamadoUrl ? (
                <LinkQuadro href={`/${guilda}/glpi?chamado=${c.numero}`} title="Abrir chamado no Beholder" className="ui-linha__meta">
                  #{c.numero} <Icone nome="abrir" tamanho={11} />
                </LinkQuadro>
              ) : (
                <span className="ui-linha__meta">#{c.numero}</span>
              )}
              <span className="ui-legenda" style={{ marginLeft: "auto" }}>
                {quando(c.atualizadoEm)}
              </span>
            </div>
            <span className="ui-linha__titulo" style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {c.titulo}
            </span>
            <div className="ui-linha__meta flex flex-wrap items-center gap-1">
              <Emblema>{STATUS_GLPI[c.status] ?? c.status}</Emblema>
              {c.requerente && <span>{c.requerente}</span>}
              {c.categoria && <span>· {c.categoria}</span>}
            </div>
            {pode("missoes.editar") && (
              <div style={{ marginTop: "auto" }}>
                {c.cardId ? (
                  <LinkQuadro className="ui-legenda" href={`/${guilda}/missao/${c.cardId}`}>
                    <Icone nome="certo" tamanho={12} /> Abrir card acompanhado
                  </LinkQuadro>
                ) : (
                  <Botao variante="sutil" compacto carregando={pendente} onClick={() => acompanhar([c.numero])}>
                    Acompanhar
                  </Botao>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
