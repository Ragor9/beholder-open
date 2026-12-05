"use client";

import { useActionState, useState, useTransition } from "react";
import { criarArtefatoAcao, removerArtefatoAcao, type EstadoForm } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { Botao, Campo, Emblema, Entrada } from "@/componentes/ui/basicos";
import { Dialogo } from "@/componentes/ui/interativos";

// HTMLs de trabalho do chamado/task/desenvolvimento (D-43). O preview é um iframe com sandbox
// vazio (sem scripts, sem formulários, sem acesso ao painel). Criar um HTML não muda o status do
// chamado nem escreve no GLPI.

export type ArtefatoVista = { id: number; titulo: string; finalidade: string; provedor: string; versao: number; criadoEm: string };

const FINALIDADE: Record<string, string> = {
  diagnostico: "Diagnóstico",
  evidencias: "Evidências",
  resposta: "Proposta de resposta",
  solucao: "Documentação da solução",
  fechamento: "Texto de fechamento",
  outro: "Outro",
};
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

export function Artefatos({ guilda, lig, itens }: { guilda: string; lig: { missaoId?: number; desenvolvimentoId?: number }; itens: ArtefatoVista[] }) {
  const { pode } = useAcesso();
  const editar = pode("missoes.editar");
  const [ver, setVer] = useState<ArtefatoVista | null>(null);
  const [novo, setNovo] = useState(false);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="ui-grupo" aria-label="HTMLs de trabalho">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          HTMLs de trabalho <span className="ui-contador">{itens.length}</span>
        </h2>
        {editar && (
          <Botao variante="sutil" icone="mais" onClick={() => setNovo(true)}>
            Adicionar HTML
          </Botao>
        )}
      </div>
      {itens.length === 0 ? (
        <p className="ui-vazio ui-lista--caixa">Nenhum HTML ainda: diagnóstico, evidências, resposta ou fechamento preparados aqui ficam guardados com o item.</p>
      ) : (
        <div className="ui-lista ui-lista--caixa">
          {itens.map((a) => (
            <div key={a.id} className="ui-linha" style={{ gridTemplateColumns: "1fr auto" }}>
              <span className="flex flex-col min-w-0">
                <button type="button" className="ui-linha__titulo" style={{ textAlign: "left", background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => setVer(a)}>
                  {a.titulo}
                </button>
                <span className="ui-linha__meta flex flex-wrap items-center gap-1">
                  <Emblema>{FINALIDADE[a.finalidade] ?? a.finalidade}</Emblema>
                  <span>
                    v{a.versao} · {a.provedor} · {dia(a.criadoEm)}
                  </span>
                </span>
              </span>
              <span className="flex items-center gap-2">
                <a href={`/api/artefato/${guilda}/${a.id}?baixar=1`}>Baixar</a>
                {editar && (
                  <Botao
                    variante="sutil"
                    compacto
                    carregando={pendente}
                    onClick={() => window.confirm(`Apagar "${a.titulo}" (v${a.versao})?`) && iniciar(() => removerArtefatoAcao(guilda, a.id))}
                  >
                    Apagar
                  </Botao>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      <Dialogo aberto={ver !== null} aoFechar={() => setVer(null)} titulo={ver ? `${ver.titulo} · v${ver.versao}` : ""} acoes={<Botao onClick={() => setVer(null)}>Fechar</Botao>}>
        {ver && (
          <>
            <p className="ui-legenda m-0">Preview isolado: sem scripts. O que o HTML descreve ainda precisa ser feito no GLPI.</p>
            <iframe title={ver.titulo} src={`/api/artefato/${guilda}/${ver.id}`} sandbox="" style={{ width: "100%", height: "65vh", border: "1px solid var(--gb-borda, #333)", background: "#fff" }} />
          </>
        )}
      </Dialogo>
      <NovoArtefato guilda={guilda} lig={lig} aberto={novo} aoFechar={() => setNovo(false)} />
    </section>
  );
}

function NovoArtefato({ guilda, lig, aberto, aoFechar }: { guilda: string; lig: { missaoId?: number; desenvolvimentoId?: number }; aberto: boolean; aoFechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(async (s, f) => {
    const r = await criarArtefatoAcao(guilda, lig, s, f);
    if (r.ok) aoFechar();
    return r;
  }, {});
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Adicionar HTML de trabalho"
      acoes={
        <>
          <Botao variante="primario" type="submit" form="novo-artefato" carregando={pendente}>
            Guardar
          </Botao>
          <Botao onClick={aoFechar}>Cancelar</Botao>
        </>
      }
    >
      <form id="novo-artefato" action={enviar} className="ui-form">
        <div className="ui-form__largo">
          <Campo id="ar-titulo" rotulo="Título" dica="Mesmo título de novo vira a versão seguinte.">
            <Entrada id="ar-titulo" name="titulo" maxLength={160} placeholder="Diagnóstico do chamado" autoFocus />
          </Campo>
        </div>
        <Campo id="ar-fin" rotulo="Para que serve">
          <select id="ar-fin" name="finalidade" className="ui-entrada" defaultValue="diagnostico">
            {Object.entries(FINALIDADE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="ar-prov" rotulo="Quem produziu">
          <select id="ar-prov" name="provedor" className="ui-entrada" defaultValue="claude">
            <option value="claude">Claude</option>
            <option value="codex">Codex</option>
            <option value="manual">Eu mesmo</option>
          </select>
        </Campo>
        <div className="ui-form__largo">
          <Campo id="ar-arq" rotulo="Arquivo .html (até 2 MB)" erro={estado.erro}>
            <input id="ar-arq" name="arquivo" type="file" accept=".html,.htm,text/html" className="ui-entrada" />
          </Campo>
        </div>
        <div className="ui-form__largo">
          <Campo id="ar-html" rotulo="…ou cole o HTML aqui">
            <textarea id="ar-html" name="html" rows={5} className="ui-entrada" style={{ fontFamily: "var(--gb-mono, monospace)", fontSize: 12 }} />
          </Campo>
        </div>
      </form>
    </Dialogo>
  );
}
