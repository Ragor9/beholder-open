"use client";

import { useActionState, useState, useTransition } from "react";
import {
  acompanharChamadosAcao,
  apagarFiltroGlpiAcao,
  buscarChamadosAcao,
  mudarStatusAcao,
  salvarFiltroGlpiAcao,
  sincronizarAgoraAcao,
  type EstadoForm,
} from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { Selo } from "@/componentes/selo";
import { Botao, BotaoIcone, BotaoLink, Campo, Entrada, Icone } from "@/componentes/ui/basicos";
import { Dialogo } from "@/componentes/ui/interativos";
import { ResultadoAcompanhar, type Resultado } from "./resultado-acompanhar";
import { LinkQuadro } from "@/componentes/link-quadro";
import type { Rank } from "@/db/schema";
import { INFO_STATUS, STATUS_ABERTOS, STATUS_GLPI, type StatusAberto } from "@/lib/status";

// Fluxo de chamados (D-37): 1) abrir o GLPI real; 2) filtrar lá e salvar o link aqui; 3) buscar
// com o filtro e marcar os chamados; 4) só então nascem os cards. Cada card abre o chamado no GLPI.

type Filtro = { id: number; nome: string };
type Encontrado = {
  numero: number;
  titulo: string;
  status: number;
  prioridade: number;
  atualizadoEm: string | null;
  requerente: string | null;
  categoria: string | null;
  meu: boolean;
  jaAcompanha: boolean;
};

const RANK: Record<number, Rank> = { 6: "S", 5: "S", 4: "A", 3: "B" };

/** Cabeçalho da área: abrir o GLPI real e conferir o status dos cards. */
export function AcoesGlpi({ linkLista }: { linkLista: string | null }) {
  const { pode } = useAcesso();
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <span className="flex flex-wrap items-center gap-2">
      {linkLista && (
        <BotaoLink href={linkLista} target="_blank" rel="noreferrer" icone="abrir">
          Abrir o GLPI
        </BotaoLink>
      )}
      {pode("glpi.sincronizar") && (
        <Botao
          variante="sutil"
          icone="atualizar"
          carregando={pendente}
          title="Confere no GLPI o status dos chamados que você acompanha"
          onClick={() =>
            iniciar(async () => {
              const r = await sincronizarAgoraAcao();
              setAviso(r.erro ? `Falhou: ${r.erro}` : `${r.acompanhados} conferido(s)${r.encerrados ? ` · ${r.encerrados} encerrado(s) no GLPI` : ""}`);
            })
          }
        >
          Atualizar status
        </Botao>
      )}
      {aviso && (
        <span className="ui-legenda" role="status">
          {aviso}
        </span>
      )}
    </span>
  );
}

/** Trazer do GLPI: escolhe um filtro salvo, busca e marca quais chamados acompanhar. */
export function TrazerDoGlpi({ guilda, filtros, linkLista }: { guilda: string; filtros: Filtro[]; linkLista: string | null }) {
  const { pode } = useAcesso();
  const [filtro, setFiltro] = useState<number | null>(filtros[0]?.id ?? null);
  const [achados, setAchados] = useState<{ total: number; chamados: Encontrado[] } | null>(null);
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [novoAberto, setNovoAberto] = useState(false);
  const filtroAtual = filtros.some((f) => f.id === filtro) ? filtro : (filtros[0]?.id ?? null);
  if (!pode("glpi.sincronizar")) return null;

  const buscar = () =>
    filtroAtual &&
    iniciar(async () => {
      setErro(null);
      setAviso(null);
      setResultado(null);
      const r = await buscarChamadosAcao(guilda, filtroAtual);
      if ("erro" in r) {
        setAchados(null);
        setErro(r.erro ?? "Falhou");
      } else {
        setAchados(r);
        setMarcados(new Set());
      }
    });

  const acompanhar = () =>
    filtroAtual &&
    iniciar(async () => {
      setErro(null);
      setResultado(null);
      const r = await acompanharChamadosAcao(guilda, filtroAtual, [...marcados]);
      if ("erro" in r) setErro(r.erro ?? "Falhou");
      else {
        setResultado({ destinos: r.destinos, pedidos: [...marcados] });
        setAchados((a) => a && { ...a, chamados: a.chamados.map((c) => (r.destinos.some((d) => d.numero === c.numero) ? { ...c, jaAcompanha: true } : c)) });
        setMarcados(new Set());
      }
    });

  const alternar = (n: number) =>
    setMarcados((s) => {
      const t = new Set(s);
      if (t.has(n)) t.delete(n);
      else t.add(n);
      return t;
    });
  const disponiveis = achados?.chamados.filter((c) => !c.jaAcompanha) ?? [];

  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">Trazer do GLPI</h2>
        <span className="ui-grupo__nota">Filtre no GLPI, salve o link aqui e escolha o que acompanhar.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {filtros.length > 0 ? (
          <>
            <select aria-label="Filtro salvo" className="ui-entrada" style={{ width: "auto", minWidth: 200 }} value={filtroAtual ?? ""} onChange={(e) => setFiltro(Number(e.target.value))}>
              {filtros.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
            <Botao variante="primario" icone="buscar" carregando={pendente} onClick={buscar}>
              Buscar
            </Botao>
            <BotaoIcone
              icone="apagar"
              rotulo="Apagar este filtro"
              compacto
              disabled={pendente || !filtroAtual}
              onClick={() => {
                const f = filtros.find((x) => x.id === filtroAtual);
                if (f && window.confirm(`Apagar o filtro "${f.nome}"? Os cards continuam.`)) iniciar(() => apagarFiltroGlpiAcao(f.id));
              }}
            />
          </>
        ) : (
          <span className="apoio" style={{ color: "var(--tinta-2)" }}>
            Nenhum filtro ainda.
          </span>
        )}
        <Botao variante="sutil" icone="mais" onClick={() => setNovoAberto(true)}>
          Novo filtro
        </Botao>
      </div>
      <NovoFiltro guilda={guilda} aberto={novoAberto} aoFechar={() => setNovoAberto(false)} linkLista={linkLista} />
      {resultado && <ResultadoAcompanhar guilda={guilda} {...resultado} />}

      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo, #b42318)" }}>
          {erro}
        </p>
      )}
      {aviso && (
        <p className="apoio m-0" role="status">
          {aviso}
        </p>
      )}

      {achados && (
        <>
          <p className="ui-legenda m-0">
            {achados.total} no GLPI{achados.total > achados.chamados.length ? ` (mostrando ${achados.chamados.length})` : ""} · {disponiveis.length} sem card
          </p>
          {achados.chamados.length > 0 && (
            <div className="ui-lista ui-lista--caixa">
              {achados.chamados.map((c) => (
                <label key={c.numero} className="ui-linha" style={{ cursor: c.jaAcompanha ? "default" : "pointer", opacity: c.jaAcompanha ? 0.6 : 1 }}>
                  <input type="checkbox" disabled={c.jaAcompanha} checked={c.jaAcompanha || marcados.has(c.numero)} onChange={() => alternar(c.numero)} aria-label={`Acompanhar o chamado ${c.numero}`} />
                  <span className="flex flex-col min-w-0">
                    <span className="ui-linha__titulo">
                      <Selo rank={RANK[c.prioridade] ?? "C"} /> <LinkQuadro href={`/${guilda}/glpi?chamado=${c.numero}`}>#{c.numero}</LinkQuadro> · {c.titulo}
                    </span>
                    <span className="ui-linha__meta">
                      GLPI: {STATUS_GLPI[c.status] ?? c.status}
                      {c.requerente ? ` · ${c.requerente}` : ""}
                      {c.categoria ? ` · ${c.categoria}` : ""}
                      {c.meu ? " · atribuído a você" : ""}
                      {c.jaAcompanha ? " · já tem card" : ""}
                    </span>
                  </span>
                  <span />
                </label>
              ))}
            </div>
          )}
          {disponiveis.length > 0 && (
            <div className="ui-acoes">
              <Botao variante="primario" icone="certo" disabled={!marcados.size} carregando={pendente} onClick={acompanhar}>
                Acompanhar {marcados.size ? `(${marcados.size})` : ""}
              </Botao>
              <Botao variante="sutil" onClick={() => setMarcados(new Set(disponiveis.map((c) => c.numero)))}>
                Marcar todos
              </Botao>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function NovoFiltro({ guilda, aberto, aoFechar, linkLista }: { guilda: string; aberto: boolean; aoFechar: () => void; linkLista: string | null }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(async (s, f) => {
    const r = await salvarFiltroGlpiAcao(guilda, s, f);
    if (r.ok) aoFechar();
    return r;
  }, {});
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Novo filtro do GLPI"
      acoes={
        <>
          <Botao variante="primario" type="submit" form="novo-filtro-glpi" carregando={pendente}>
            Salvar filtro
          </Botao>
          <Botao onClick={aoFechar}>Cancelar</Botao>
        </>
      }
    >
      <form id="novo-filtro-glpi" action={enviar} className="ui-form">
        <p className="apoio m-0 ui-form__largo" style={{ color: "var(--tinta-2)" }}>
          No GLPI, abra a lista de chamados, monte a busca (técnico, categoria, status…), clique em Pesquisar e copie o endereço
          da barra do navegador.{" "}
          {linkLista && (
            <a href={linkLista} target="_blank" rel="noreferrer">
              Abrir a lista do GLPI <Icone nome="abrir" tamanho={12} />
            </a>
          )}
        </p>
        <div className="ui-form__largo">
          <Campo id="fg-nome" rotulo="Nome">
            <Entrada id="fg-nome" name="nome" placeholder="Meus chamados" required maxLength={80} autoFocus />
          </Campo>
        </div>
        <div className="ui-form__largo">
          <Campo id="fg-link" rotulo="Endereço da busca no GLPI" erro={estado.erro} dica="Só os critérios da busca são guardados.">
            <Entrada id="fg-link" name="link" placeholder="https://…/front/ticket.php?criteria[0][field]=…" required />
          </Campo>
        </div>
      </form>
    </Dialogo>
  );
}

/** Troca o andamento pessoal do card (coluna do Kanban), sem mexer no GLPI. */
export function MoverCard({ guilda, id, status }: { guilda: string; id: number; status: StatusAberto }) {
  const { pode } = useAcesso();
  const [pendente, iniciar] = useTransition();
  if (!pode("missoes.editar")) return null;
  return (
    <select
      aria-label="Mover para"
      className="ui-entrada"
      style={{ width: "auto", padding: "2px 6px", fontSize: 12, height: "auto" }}
      value={status}
      disabled={pendente}
      onChange={(e) => iniciar(() => mudarStatusAcao(guilda, id, e.target.value as StatusAberto))}
    >
      {STATUS_ABERTOS.map((s) => (
        <option key={s} value={s}>
          {INFO_STATUS[s].rotulo}
        </option>
      ))}
    </select>
  );
}

export const TIPO_ARRASTE = "application/x-beholder-card";

/** Coluna do Kanban que aceita um card solto (troca o andamento pessoal, como o seletor do card). */
export function ColunaSoltavel({ guilda, status, children }: { guilda: string; status: StatusAberto; children: React.ReactNode }) {
  const { pode } = useAcesso();
  const [sobre, setSobre] = useState(false);
  const [, iniciar] = useTransition();
  if (!pode("missoes.editar")) return <div className="flex flex-col gap-2">{children}</div>;
  return (
    <div
      className="flex flex-col gap-2"
      style={{ minHeight: 56, borderRadius: 8, outline: sobre ? "2px dashed var(--gb-destaque, #2a9d8f)" : undefined, outlineOffset: 2 }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(TIPO_ARRASTE)) {
          e.preventDefault();
          setSobre(true);
        }
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        setSobre(false);
        const id = Number(e.dataTransfer.getData(TIPO_ARRASTE));
        if (Number.isInteger(id) && id > 0) {
          e.preventDefault();
          iniciar(() => mudarStatusAcao(guilda, id, status));
        }
      }}
    >
      {children}
    </div>
  );
}

/** Card que pode ser arrastado para outra coluna. */
export function CardArrastavel({ id, children }: { id: number; children: React.ReactNode }) {
  const { pode } = useAcesso();
  const editavel = pode("missoes.editar");
  return (
    <div
      draggable={editavel}
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO_ARRASTE, String(id));
        e.dataTransfer.effectAllowed = "move";
      }}
      style={{ cursor: editavel ? "grab" : undefined }}
    >
      {children}
    </div>
  );
}
