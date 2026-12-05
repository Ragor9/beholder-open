import { Suspense } from "react";
import { connection } from "next/server";
import { agendaDaGuilda, agendaDisponivel } from "@/lib/agenda";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda, guildaPorSlug } from "@/lib/guildas";
import { dataHora } from "@/lib/tempo";
import { emailDeTrabalho } from "@/lib/conta-trabalho";
import { ConectarAgenda, EmailTrabalho, RemoverAgenda } from "./partes";

export default function PaginaContas({ params }: PageProps<"/[guilda]/contas">) {
  return (
    <Suspense fallback={<p className="apoio" style={{ color: "var(--tinta-2)" }}>Abrindo as contas…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/[guilda]/contas">["params"] }) {
  const guilda = await exigirGuilda(params);
  const usuario = await exigirNaPagina("contas.gerir");
  await connection();
  const agenda = agendaDisponivel() ? await agendaDaGuilda(guilda) : null;
  const nome = guildaPorSlug(guilda)?.nome ?? guilda;
  const trabalho = await emailDeTrabalho(usuario.id, guilda);

  return (
    <>
      <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>Contas de trabalho · {nome}</h1>

      <section className="gb-cartao flex flex-col gap-3">
        <h2 className="gb-rotulo m-0">E-mail de trabalho</h2>
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
          A conta que você usa para trabalhar neste espaço de trabalho (o corporativo, no {nome}): a agenda abaixo é dela, e a aba de
          e-mail vai usá-la. Não é o e-mail da sua conta no Beholder, que só serve para recuperar a senha (em Minha conta).
        </p>
        <EmailTrabalho guilda={guilda} atual={trabalho ?? ""} />
      </section>

      <section className="gb-cartao flex flex-col gap-3">
        <h2 className="gb-rotulo m-0">Agenda{trabalho ? ` de ${trabalho}` : ""}</h2>
        {!agendaDisponivel() ? (
          <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
            O servidor ainda não tem a chave do cofre (GUILDBOARD_CHAVE), que protege o endereço da agenda.
          </p>
        ) : agenda ? (
          <>
            <p className="corpo m-0">
              <span style={{ fontWeight: 500 }}>{agenda.rotulo}</span>
              <span className="apoio" style={{ color: "var(--tinta-2)" }}> · ligada em {dataHora(agenda.conectadaEm)}</span>
            </p>
            <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
              Só leitura, pelo endereço secreto iCal. Ao trocar de empresa, remova aqui e redefina o endereço secreto nas
              configurações da agenda antiga.
            </p>
            <div>
              <RemoverAgenda guilda={guilda} rotulo={agenda.rotulo} />
            </div>
          </>
        ) : (
          <>
            <ol className="apoio m-0 pl-5 flex flex-col gap-1" style={{ color: "var(--tinta-2)" }}>
              <li>Abra a Google Agenda da conta de trabalho{trabalho ? ` (${trabalho})` : ""}, no computador.</li>
              <li>Engrenagem › Configurações › na lateral, clique na sua agenda (o seu nome).</li>
              <li>Em <b style={{ fontWeight: 500 }}>Integrar agenda</b>, copie o <b style={{ fontWeight: 500 }}>Endereço secreto em formato iCal</b>.</li>
              <li>Cole abaixo. Quem tem esse link vê a agenda: não mande para ninguém.</li>
            </ol>
            <ConectarAgenda guilda={guilda} />
          </>
        )}
      </section>

      <p className="mini m-0" style={{ color: "var(--tinta-3)" }}>
        O Gmail ficou de fora de propósito: a caixa reúne mensagens de outras pessoas.
      </p>

    </>
  );
}

