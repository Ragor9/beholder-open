# Beholder — orientação para agentes

Fonte da verdade para qualquer agente (Claude, Codex) que trabalhe neste repositório.

## O que é

Painel pessoal no tema de quadro de avisos de guilda: missões, convocações, corvos e chamados
num lugar só, com o Claude Code como escriba. Cada **guilda** é um espaço isolado (por padrão,
`trabalho` e `pessoal`, em `web/src/lib/guildas-dados.ts` e `web/src/db/index.ts`).

## Regras

- Responder e escrever em **português do Brasil**.
- **Credenciais nunca** aparecem em código, commit, log, chat, fixture ou documentação.
  Segredos vivem em `.env` (ignorado pelo Git); o versionado é só `.env.example` com valores vazios.
- **Nenhum dado real** de cliente, chamado, e-mail ou contrato no repositório — nem em teste,
  nem em print. Exemplos são fictícios.
- As guildas ficam **isoladas**: conteúdo de uma não aparece na outra, nem em exemplo.
- Integrações externas (GLPI e afins) são **somente leitura**; a trava é no servidor.
  Única exceção: o quadro **GLPI** abre o GLPI real por um proxy local, com a sessão da
  própria pessoa; a integração do Beholder continua só leitura.
- O escriba é o **Claude Code oficial, sem modificação**, logado pelo fluxo da Anthropic.
  Nunca ler, copiar ou guardar a credencial do Claude. Não usar o Agent SDK com assinatura.
- Interface: um ponto focal por tela, pouco visível de uma vez, cor só com significado.
  Na dúvida, menos.
- Os comentários `D-NN` no código referem decisões de arquitetura do projeto original.
