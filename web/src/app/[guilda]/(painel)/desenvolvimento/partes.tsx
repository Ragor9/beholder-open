"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import {
  apagarDesenvolvimentoAcao,
  criarDesenvolvimentoAcao,
  desenvolvimentoDeTaskAcao,
  mudarEtapaAcao,
  salvarDadosDevAcao,
  salvarGithubDevAcao,
  salvarSecaoDevAcao,
  type EstadoForm,
} from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { useQuadro } from "@/componentes/link-quadro";
import { Botao, Campo, Entrada } from "@/componentes/ui/basicos";
import { Dialogo } from "@/componentes/ui/interativos";
import { ETAPAS_DEV, type EtapaDev } from "@/db/schema";
import { INFO_ETAPA } from "@/lib/desenvolvimento-dados";

function useIr() {
  const quadro = useQuadro();
  const router = useRouter();
  return (href: string) => (quadro ? quadro.navegar(href) : router.push(href));
}

/** "Novo desenvolvimento": diálogo com nome e objetivo; abre a ficha ao criar. */
export function NovoDesenvolvimento({ guilda }: { guilda: string }) {
  const { pode } = useAcesso();
  const ir = useIr();
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useActionState<EstadoForm & { id?: number }, FormData>(async (s, f) => {
    const r = await criarDesenvolvimentoAcao(guilda, s, f);
    if (r.id) {
      setAberto(false);
      ir(`/${guilda}/desenvolvimento/${r.id}`);
    }
    return r;
  }, {});
  if (!pode("missoes.editar")) return null;
  return (
    <>
      <Botao variante="primario" icone="mais" onClick={() => setAberto(true)}>
        Novo desenvolvimento
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Novo desenvolvimento"
        acoes={
          <>
            <Botao variante="primario" type="submit" form="novo-dev" carregando={pendente}>
              Criar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id="novo-dev" action={enviar} className="ui-form">
          <div className="ui-form__largo">
            <Campo id="nd-titulo" rotulo="Nome da entrega" erro={estado.erro}>
              <Entrada id="nd-titulo" name="titulo" placeholder="Envio de boleto por e-mail no cadastro de cliente" required maxLength={200} autoFocus />
            </Campo>
          </div>
          <div className="ui-form__largo">
            <Campo id="nd-objetivo" rotulo="Problema e objetivo (opcional)">
              <textarea id="nd-objetivo" name="objetivo" className="ui-entrada" rows={3} />
            </Campo>
          </div>
        </form>
      </Dialogo>
    </>
  );
}

/** Na ficha da task: cria o desenvolvimento ligado a ela, ou leva ao que já existe. */
export function VirarDesenvolvimento({ guilda, missaoId }: { guilda: string; missaoId: number }) {
  const ir = useIr();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <Botao
        icone="codigo"
        carregando={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await desenvolvimentoDeTaskAcao(guilda, missaoId);
            if (r.id) ir(`/${guilda}/desenvolvimento/${r.id}`);
            else setErro(r.erro ?? "Falhou");
          })
        }
      >
        Virar desenvolvimento
      </Botao>
      {erro && <span className="apoio" role="alert">{erro}</span>}
    </>
  );
}

export function MudarEtapa({ guilda, id, etapa }: { guilda: string; id: number; etapa: EtapaDev }) {
  const [pendente, iniciar] = useTransition();
  return (
    <select
      aria-label="Etapa"
      className="ui-entrada"
      style={{ width: "auto" }}
      value={etapa}
      disabled={pendente}
      onChange={(e) => {
        const nova = e.target.value as EtapaDev;
        if (nova === "implantado" && !window.confirm("Marcar como implantado? Faça isso só depois de subir para produção — commit publicado não é implantação.")) return;
        iniciar(() => mudarEtapaAcao(guilda, id, nova));
      }}
    >
      {ETAPAS_DEV.map((s) => (
        <option key={s} value={s}>
          {INFO_ETAPA[s].rotulo}
        </option>
      ))}
    </select>
  );
}

/** Uma seção da documentação: mostra o texto e, para quem edita, troca por um campo. */
export function Secao({ guilda, id, chave, rotulo, dica, texto, editavel }: { guilda: string; id: number; chave: string; rotulo: string; dica: string; texto: string; editavel: boolean }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(texto);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">{rotulo}</h2>
        {editavel && !editando && (
          <Botao compacto variante="sutil" icone="editar" onClick={() => { setValor(texto); setEditando(true); }}>
            {texto ? "Editar" : "Escrever"}
          </Botao>
        )}
      </div>
      {editando ? (
        <>
          <textarea className="ui-entrada" rows={Math.min(14, Math.max(4, valor.split("\n").length + 1))} value={valor} onChange={(e) => setValor(e.target.value)} placeholder={dica} aria-label={rotulo} autoFocus />
          {erro && <p className="apoio m-0" role="alert">{erro}</p>}
          <div className="ui-acoes">
            <Botao
              variante="primario"
              compacto
              carregando={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = await salvarSecaoDevAcao(guilda, id, chave, valor);
                  if (r.erro) setErro(r.erro);
                  else setEditando(false);
                })
              }
            >
              Salvar
            </Botao>
            <Botao compacto onClick={() => setEditando(false)}>
              Cancelar
            </Botao>
          </div>
        </>
      ) : texto ? (
        <p className="m-0" style={{ whiteSpace: "pre-wrap" }}>{texto}</p>
      ) : (
        <p className="ui-nota m-0">{dica}</p>
      )}
    </section>
  );
}

export function EditarDados({ guilda, id, titulo, impedimento }: { guilda: string; id: number; titulo: string; impedimento: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(async (s, f) => {
    const r = await salvarDadosDevAcao(guilda, id, s, f);
    if (r.ok) setAberto(false);
    return r;
  }, {});
  return (
    <>
      <Botao icone="editar" onClick={() => setAberto(true)}>
        Nome e impedimento
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Nome e impedimento"
        acoes={
          <>
            <Botao variante="primario" type="submit" form="dados-dev" carregando={pendente}>
              Salvar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id="dados-dev" action={enviar} className="ui-form">
          <div className="ui-form__largo">
            <Campo id="dd-titulo" rotulo="Nome da entrega" erro={estado.erro}>
              <Entrada id="dd-titulo" name="titulo" defaultValue={titulo} required maxLength={200} />
            </Campo>
          </div>
          <div className="ui-form__largo">
            <Campo id="dd-imp" rotulo="Impedimento" dica="O que está travando agora. Deixe vazio quando não houver.">
              <textarea id="dd-imp" name="impedimento" className="ui-entrada" rows={3} defaultValue={impedimento} />
            </Campo>
          </div>
        </form>
      </Dialogo>
    </>
  );
}

export function EditarGithub({ guilda, id, valores }: { guilda: string; id: number; valores: { repositorio: string; branch: string; pr: string; commits: string } }) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(async (s, f) => {
    const r = await salvarGithubDevAcao(guilda, id, s, f);
    if (r.ok) setAberto(false);
    return r;
  }, {});
  return (
    <>
      <Botao compacto variante="sutil" icone="editar" onClick={() => setAberto(true)}>
        {valores.repositorio ? "Editar" : "Ligar ao GitHub"}
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Referências no GitHub"
        acoes={
          <>
            <Botao variante="primario" type="submit" form="github-dev" carregando={pendente}>
              Salvar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id="github-dev" action={enviar} className="ui-form">
          <p className="apoio m-0 ui-form__largo" style={{ color: "var(--tinta-2)" }}>
            Só anotação: o Beholder monta os links, não lê nem escreve no GitHub.
          </p>
          <div className="ui-form__largo">
            <Campo id="gh-repo" rotulo="Repositório" erro={estado.erro} dica="dono/nome ou o endereço do repositório">
              <Entrada id="gh-repo" name="repositorio" defaultValue={valores.repositorio} placeholder="dono/repositorio" />
            </Campo>
          </div>
          <Campo id="gh-branch" rotulo="Branch">
            <Entrada id="gh-branch" name="branch" defaultValue={valores.branch} placeholder="feat/boleto-email" />
          </Campo>
          <Campo id="gh-pr" rotulo="PR">
            <Entrada id="gh-pr" name="pr" defaultValue={valores.pr} placeholder="12" inputMode="numeric" />
          </Campo>
          <div className="ui-form__largo">
            <Campo id="gh-commits" rotulo="Commits" dica="Hashes separados por espaço">
              <Entrada id="gh-commits" name="commits" defaultValue={valores.commits} placeholder="a1b2c3d e4f5a6b" />
            </Campo>
          </div>
        </form>
      </Dialogo>
    </>
  );
}

export function ApagarDesenvolvimento({ guilda, id, titulo }: { guilda: string; id: number; titulo: string }) {
  const ir = useIr();
  const quadro = useQuadro();
  const [pendente, iniciar] = useTransition();
  return (
    <Botao
      variante="sutil"
      icone="apagar"
      carregando={pendente}
      onClick={() => {
        if (!window.confirm(`Apagar de vez "${titulo}" e toda a documentação? Não dá para desfazer.`)) return;
        iniciar(async () => {
          await apagarDesenvolvimentoAcao(guilda, id);
          if (quadro) quadro.fechar();
          else ir(`/${guilda}/desenvolvimento`);
        });
      }}
    >
      Apagar
    </Botao>
  );
}

const TIPO_ARRASTE_DEV = "application/x-beholder-dev";

/** Coluna de etapa que aceita um card solto; "implantado" pede confirmação, como o seletor. */
export function ColunaEtapa({ guilda, etapa, children }: { guilda: string; etapa: EtapaDev; children: React.ReactNode }) {
  const { pode } = useAcesso();
  const [sobre, setSobre] = useState(false);
  const [, iniciar] = useTransition();
  if (!pode("missoes.editar")) return <div className="flex flex-col gap-2">{children}</div>;
  return (
    <div
      className="flex flex-col gap-2"
      style={{ minHeight: 56, borderRadius: 8, outline: sobre ? "2px dashed var(--gb-destaque, #2a9d8f)" : undefined, outlineOffset: 2 }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(TIPO_ARRASTE_DEV)) {
          e.preventDefault();
          setSobre(true);
        }
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        setSobre(false);
        const id = Number(e.dataTransfer.getData(TIPO_ARRASTE_DEV));
        if (!Number.isInteger(id) || id <= 0) return;
        e.preventDefault();
        if (etapa === "implantado" && !window.confirm("Marcar como implantado? Faça isso só depois de subir para produção — commit publicado não é implantação.")) return;
        iniciar(() => mudarEtapaAcao(guilda, id, etapa));
      }}
    >
      {children}
    </div>
  );
}

/** Card de desenvolvimento que pode ser arrastado para outra etapa. */
export function CardDevArrastavel({ id, children }: { id: number; children: React.ReactNode }) {
  const { pode } = useAcesso();
  const editavel = pode("missoes.editar");
  return (
    <div
      draggable={editavel}
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO_ARRASTE_DEV, String(id));
        e.dataTransfer.effectAllowed = "move";
      }}
      style={{ cursor: editavel ? "grab" : undefined }}
    >
      {children}
    </div>
  );
}
