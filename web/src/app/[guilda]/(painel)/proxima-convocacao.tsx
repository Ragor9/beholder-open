import { Icone } from "@/componentes/ui/basicos";
import { agendaDaGuilda, agendaDisponivel, convocacoes, type Convocacao } from "@/lib/agenda";
import { usuarioAtual } from "@/lib/acesso";
import { pode } from "@/lib/permissoes";
import { hora, inicioDoDiaSP } from "@/lib/tempo";

/** A próxima reunião de hoje, numa linha. Sem conta, sem reunião ou com falha: nada aparece. */
export async function ProximaConvocacao({ guilda }: { guilda: string }) {
  // vem da agenda: só quem pode ver o Calendário
  if (!pode((await usuarioAtual())?.papel, "calendario.ver")) return null;
  const proxima = await buscar(guilda);
  if (!proxima) return null;
  const faltaMin = minutosAte(proxima.inicio);
  const falta = faltaMin <= 0 ? "agora" : faltaMin < 60 ? `em ${faltaMin} min` : `em ${Math.floor(faltaMin / 60)}h${String(faltaMin % 60).padStart(2, "0")}`;
  return (
    <div className="ui-lista ui-lista--caixa">
      <div className="ui-linha">
        <Icone nome="calendario" className="ui-texto-3" />
        <span className="flex flex-col min-w-0">
          <span className="ui-linha__titulo">{proxima.titulo}</span>
          <span className="ui-linha__meta">
            {hora(proxima.inicio)} · {falta}
          </span>
        </span>
        {proxima.meet ? (
          <a className="ui-botao ui-botao--compacto" href={proxima.meet} target="_blank" rel="noreferrer">
            Entrar
          </a>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}

async function buscar(guilda: string, agora = new Date()): Promise<Convocacao | null> {
  if (!agendaDisponivel()) return null;
  try {
    const conta = await agendaDaGuilda(guilda);
    if (!conta) return null;
    const de = inicioDoDiaSP(agora);
    const lista = await convocacoes(conta, de, new Date(de.getTime() + 86_400_000));
    return lista.find((e) => !e.diaInteiro && e.fim.getTime() > agora.getTime()) ?? null;
  } catch {
    return null;
  }
}

function minutosAte(d: Date, agora = new Date()) {
  return Math.round((d.getTime() - agora.getTime()) / 60_000);
}
