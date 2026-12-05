#!/usr/bin/env bash
# Prepara as pastas das guildas, liga o MCP do Guildboard e sobe o terminal web.
set -euo pipefail

CONF=/opt/escriba/guildas.conf
RAIZ=/guildas

# 1. Clona o que faltar (chaves somente leitura montadas em ~/.ssh).
grep -v '^\s*#' "$CONF" | while read -r guilda pasta repo; do
  [ -z "${guilda:-}" ] && continue
  destino="$RAIZ/$guilda/$pasta"
  if [ ! -d "$destino/.git" ]; then
    mkdir -p "$RAIZ/$guilda"
    git clone --quiet "$repo" "$destino" || echo "aviso: não consegui clonar $repo"
  fi
done

# 2. Atualiza os clones a cada 5 minutos, em segundo plano.
(
  while true; do
    sleep 300
    for d in "$RAIZ"/*/*/; do
      git -C "$d" pull --quiet --ff-only 2>/dev/null || true
    done
  done
) &

# 3. Liga o MCP do Guildboard para o usuário (uma vez).
if ! claude mcp list 2>/dev/null | grep -q '^guildboard'; then
  claude mcp add --scope user --transport http guildboard http://guildboard:3000/api/mcp \
    --header "Authorization: Bearer ${MCP_TOKEN:?MCP_TOKEN ausente}"
fi

# 4. Terminal web em /escriba. Sem autenticação própria: só é alcançável pelo
#    túnel da Cloudflare, atrás do Access. --url-arg passa a guilda (?arg=pessoal).
exec ttyd --port 7681 --base-path /escriba --writable --url-arg \
  --client-option titleFixed=Escriba --client-option fontSize=15 \
  /opt/escriba/escriba.sh
