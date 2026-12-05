#!/usr/bin/env bash
# Abre (ou retoma) a sessão do escriba da guilda pedida. Cada guilda tem a sua
# pasta e a sua sessão tmux: o escriba de uma não enxerga os arquivos da outra.
set -euo pipefail

guilda="${1:-trabalho}"
case "$guilda" in
  trabalho|pessoal) ;;
  *) echo "Guilda desconhecida: $guilda"; exit 1 ;;
esac

pasta="/guildas/$guilda"
mkdir -p "$pasta"
cd "$pasta"

instrucao="Você é o escriba do Guildboard, na guilda $guilda. Use as ferramentas MCP do guildboard sempre com guilda=\"$guilda\" e nunca com outra. Organize missões, resuma chamados e crie corvos quando pedirem. Os repositórios desta pasta são só para leitura."

exec tmux new-session -A -s "$guilda" "claude --append-system-prompt '$instrucao'"
