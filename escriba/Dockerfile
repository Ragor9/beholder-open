# Escriba: o Claude Code oficial, sem modificação, num terminal web (ttyd).
# O login é feito pelo dono, no próprio terminal, pelo fluxo da Anthropic.
# Este container NÃO recebe credenciais das integrações: só o MCP_TOKEN do Guildboard.
FROM node:24-bookworm-slim

ARG CLAUDE_CODE_VERSION=latest
RUN apt-get update \
 && apt-get install -y --no-install-recommends ttyd tmux git openssh-client ca-certificates ripgrep \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}"

RUN useradd --create-home --uid 1001 escriba
COPY --chown=escriba escriba.sh entrypoint.sh guildas.conf /opt/escriba/
RUN chmod +x /opt/escriba/*.sh

USER escriba
WORKDIR /home/escriba
EXPOSE 7681
ENTRYPOINT ["/opt/escriba/entrypoint.sh"]
