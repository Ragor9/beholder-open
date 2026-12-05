"use client";

import { useActionState, useState, useTransition } from "react";
import {
  conversaSessaoAcao,
  desvincularSessaoAcao,
  estadoSessaoAcao,
  indexarSessoesAcao,
  salvarResumoSessaoAcao,
  sessaoAoDiarioAcao,
  sugerirResumoSessaoAcao,
  vincularSessaoAcao,
  type EstadoForm,
} from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Botao, BotaoIcone, Campo, Icone } from "@/componentes/ui/basicos";
import type { ResumoSessao } from "@/db/schema";

export function ProcurarSessoes() {
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <Botao
        variante="sutil"
        icone="atualizar"
        carregando={pendente}
        title="Procura sessões novas nas pastas dos projetos"
        onClick={() =>
          iniciar(async () => {
            const n = await indexarSessoesAcao();
            setAviso(n ? `${n} nova(s) ou atualizada(s)` : "Nada novo");
          })
        }
      >
        Procurar sessões
      </Botao>
      {aviso && (
        <span className="ui-legenda" role="status">
          {aviso}
        </span>
      )}
    </span>
  );
}

export function Vinculos({
  guilda,
  id,
  atuais,
  opcoes,
}: {
  guilda: string;
  id: number;
  atuais: { tipo: "missao" | "desenvolvimento"; id: number; titulo: string; rotulo: string; href: string }[];
  opcoes: { valor: string; rotulo: string }[];
}) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>((_, f) => vincularSessaoAcao(guilda, id, String(f.get("alvo") ?? "")), {});
  const [removendo, iniciar] = useTransition();
  const ja = new Set(atuais.map((a) => `${a.tipo}:${a.id}`));
  const livres = opcoes.filter((o) => !ja.has(o.valor));
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          Atividades relacionadas <span className="ui-contador">{atuais.length}</span>
        </h2>
      </div>
      {atuais.length > 0 ? (
        <div className="ui-lista ui-lista--caixa">
          {atuais.map((a) => (
            <div key={`${a.tipo}:${a.id}`} className="ui-linha ui-linha--com-acoes">
              <Icone nome={a.tipo === "desenvolvimento" ? "codigo" : "quadro"} tamanho={16} />
              <span className="flex flex-col min-w-0">
                <LinkQuadro className="ui-linha__titulo" href={a.href}>
                  {a.titulo}
                </LinkQuadro>
                <span className="ui-linha__meta">{a.rotulo}</span>
              </span>
              <span className="ui-linha__acoes">
                <BotaoIcone icone="fechar" rotulo="Tirar o vínculo" compacto disabled={removendo} onClick={() => iniciar(() => desvincularSessaoAcao(guilda, id, a.tipo, a.id))} />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="ui-nota m-0">Sem vínculo: ligue a um chamado, task ou desenvolvimento para organizar.</p>
      )}
      {livres.length > 0 && (
        <form action={enviar} className="flex flex-wrap items-center gap-2">
          <select name="alvo" aria-label="Atividade" className="ui-entrada" style={{ width: "auto", maxWidth: "100%", minWidth: 240 }} defaultValue="">
            <option value="" disabled>
              Escolha a atividade…
            </option>
            {livres.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </select>
          <Botao type="submit" icone="link" carregando={pendente}>
            Vincular
          </Botao>
          {estado.erro && (
            <span className="apoio" role="alert">
              {estado.erro}
            </span>
          )}
        </form>
      )}
    </section>
  );
}

const CAMPOS: { chave: keyof ResumoSessao; rotulo: string; dica: string }[] = [
  { chave: "tentativa", rotulo: "Tentativas", dica: "O que foi tentado, mesmo sem dar certo" },
  { chave: "hipotese", rotulo: "Hipóteses", dica: "Suposições ainda não confirmadas" },
  { chave: "descoberta", rotulo: "Descobertas", dica: "O que se descobriu de fato" },
  { chave: "decisao", rotulo: "Decisões", dica: "O que foi decidido" },
  { chave: "resultado", rotulo: "Resultado confirmado", dica: "O que funcionou ou foi entregue" },
];

/** Resumo: sugerido pelo escriba sob pedido, revisado pela pessoa, e só então vai ao diário. */
export function Resumo({
  guilda,
  id,
  inicial,
  origem,
  noDiario,
}: {
  guilda: string;
  id: number;
  inicial: ResumoSessao | null;
  origem: "escriba" | "revisado" | null;
  noDiario: boolean;
}) {
  const { pode } = useAcesso();
  const [valores, setValores] = useState<ResumoSessao | null>(inicial);
  const [versao, setVersao] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [sugerindo, iniciarSugestao] = useTransition();
  const [enviando, iniciarEnvio] = useTransition();
  const [estado, salvar, salvando] = useActionState<EstadoForm, FormData>((s, f) => salvarResumoSessaoAcao(guilda, id, s, f), {});
  const revisado = origem === "revisado" || Boolean(estado.ok);

  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          <Icone nome="brilho" tamanho={14} /> Resumo
        </h2>
        <span className="ui-grupo__nota">
          {noDiario ? "já está no diário" : !valores ? "ainda sem resumo" : revisado ? "revisado" : "sugerido pelo escriba, falta revisar"}
        </span>
        {!noDiario && (
          <Botao
            compacto
            variante="sutil"
            icone="brilho"
            carregando={sugerindo}
            title="O escriba lê esta conversa (sem ferramentas) e separa tentativas, hipóteses, descobertas, decisões e resultado"
            onClick={() =>
              iniciarSugestao(async () => {
                setAviso("O escriba está lendo a conversa…");
                const r = await sugerirResumoSessaoAcao(guilda, id);
                if ("erro" in r) setAviso(r.erro ?? "Falhou");
                else {
                  setValores(r.resumo);
                  setVersao((v) => v + 1);
                  setAviso("Sugestão pronta. Revise e salve.");
                }
              })
            }
          >
            {valores ? "Sugerir de novo" : "Sugerir resumo"}
          </Botao>
        )}
      </div>
      {aviso && (
        <p className="apoio m-0" role="status">
          {aviso}
        </p>
      )}
      <form key={versao} action={salvar} className="ui-form">
        {CAMPOS.map((c) => (
          <div key={c.chave} className="ui-form__largo">
            <Campo id={`rs-${c.chave}`} rotulo={c.rotulo}>
              <textarea id={`rs-${c.chave}`} name={c.chave} className="ui-entrada" rows={2} defaultValue={valores?.[c.chave] ?? ""} placeholder={c.dica} readOnly={noDiario} />
            </Campo>
          </div>
        ))}
        {!noDiario && (
          <div className="ui-acoes ui-form__largo">
            <Botao type="submit" variante={revisado ? "padrao" : "primario"} icone="salvar" carregando={salvando}>
              Salvar revisão
            </Botao>
            {pode("cronica.editar") && (
              <Botao
                variante={revisado ? "primario" : "padrao"}
                icone="enviar"
                disabled={!revisado}
                carregando={enviando}
                title={revisado ? "Registra resultado, decisões e descobertas no diário" : "Salve a revisão antes"}
                onClick={() =>
                  iniciarEnvio(async () => {
                    const r = await sessaoAoDiarioAcao(guilda, id);
                    setAviso(r.erro ?? "Enviado ao diário.");
                  })
                }
              >
                Enviar ao diário
              </Botao>
            )}
            {estado.erro && (
              <span className="apoio" role="alert">
                {estado.erro}
              </span>
            )}
          </div>
        )}
      </form>
    </section>
  );
}

export function EstadoSessao({ guilda, id, estado }: { guilda: string; id: number; estado: "nova" | "organizada" | "arquivada" }) {
  const [pendente, iniciar] = useTransition();
  return estado === "arquivada" ? (
    <Botao variante="sutil" icone="voltar" carregando={pendente} onClick={() => iniciar(() => estadoSessaoAcao(guilda, id, "organizada"))}>
      Desarquivar
    </Botao>
  ) : (
    <Botao variante="sutil" icone="fechar" carregando={pendente} title="Some da lista de organizar; continua consultável" onClick={() => iniciar(() => estadoSessaoAcao(guilda, id, "arquivada"))}>
      Arquivar
    </Botao>
  );
}

/** A conversa, lida do arquivo do CLI só quando a pessoa pede. Texto puro, nunca HTML. */
export function Conversa({ guilda, id }: { guilda: string; id: number }) {
  const [dados, setDados] = useState<{ falas: { quem: "pessoa" | "ia"; texto: string; quando: string | null }[]; cortada: boolean } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">Conversa</h2>
        {!dados && (
          <Botao
            compacto
            variante="sutil"
            icone="abaixo"
            carregando={pendente}
            onClick={() =>
              iniciar(async () => {
                const r = await conversaSessaoAcao(guilda, id);
                if ("erro" in r) setErro(r.erro ?? "Falhou");
                else setDados(r);
              })
            }
          >
            Ler a conversa
          </Botao>
        )}
      </div>
      {erro && (
        <p className="apoio m-0" role="alert">
          {erro}
        </p>
      )}
      {dados && (
        <>
          {dados.cortada && <p className="ui-legenda m-0">Mostrando só as últimas {dados.falas.length} falas.</p>}
          <div className="flex flex-col gap-2">
            {dados.falas.map((f, i) => (
              <div
                key={i}
                className="ui-cartao"
                style={{ padding: 10, whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 13, background: f.quem === "pessoa" ? "var(--pergaminho)" : undefined }}
              >
                <span className="ui-legenda" style={{ display: "block", marginBottom: 4 }}>
                  {f.quem === "pessoa" ? "Você" : "IA"}
                  {f.quando ? ` · ${new Date(f.quando).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}
                </span>
                {f.texto}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
