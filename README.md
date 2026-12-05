# Beholder

Quadro de avisos de guilda para o dia de trabalho: uma missão em foco, as próximas pregadas
no quadro, convocações, corvos e chamados — e um escriba que conhece o contexto de cada guilda.

Funciona localmente com banco: Salão, Quadro, Ficha da missão, Em jornada, Corvos, Crônica,
Grimório (vault do Obsidian, só leitura), agenda pelo endereço secreto iCal, chat com o escriba
no próprio painel (Claude Code da máquina), avisos por Web Push e área de trabalho com quadros.
Integração **opcional** com o GLPI (API v1, só leitura): painel de chamados, evidências e linha do
tempo na ficha. Os arquivos de Docker estão escritos, mas o deploy ainda não foi exercitado.

## Guildas

As guildas padrão são `trabalho` e `pessoal` (`web/src/lib/guildas-dados.ts` e a semente em
`web/src/db/index.ts`). O GLPI aparece só na guilda `GUILDA_GLPI` (padrão `trabalho`) e só se
`GLPI_URL` e `GLPI_USER_TOKEN` estiverem preenchidos. O recorte do painel de chamados vem do
ambiente: `GLPI_CATEGORIA_ID`, `GLPI_GRUPO_TECNICO_ID`, `GLPI_GRUPOS_EXCLUIDOS` e
`GLPI_TERMOS_TRIAGEM` (ver `web/.env.example`).

## Rodar localmente

Precisa de Node 24. Sem Docker: o banco local é PGlite, em `web/data/`.

```bash
cd web
npm install
cp .env.example .env.local   # preencha MCP_TOKEN
npm run dev                  # http://localhost:3000
```

Para o Claude Code daqui usar o Beholder como escriba:

```bash
claude mcp add --transport http guildboard http://localhost:3000/api/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

## Primeiro acesso

Na primeira vez, `/entrar` pede o código de instalação, que está em `web/data/codigo-instalacao.txt`.
Crie o seu usuário e senha; as outras pessoas, em *Pessoas e acessos* (menu da conta, no topo).

## Abrir como programa (Windows)

Uma vez, para criar os atalhos (área de trabalho e menu Iniciar):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\instalar-atalho.ps1
```

O atalho **Beholder** sobe o servidor local escondido (se não estiver no ar; log em
`web/data/servidor.log`) e abre o painel em tela cheia no navegador padrão do Windows (Chrome e Edge em modo aplicativo, sem barra; Firefox em modo quiosque; `-Navegador chrome|edge|firefox` força um). F11 alterna a
tela cheia no Chrome e no Edge; Alt+F4 fecha a janela (o servidor continua). No menu Iniciar ficam também
*Beholder (janela)* e *Parar Beholder*. O instalador também põe *Beholder (servidor)* na pasta Inicializar do Windows: o
servidor liga escondido ao entrar no Windows, e o painel fica no ar também pelo navegador comum
(`instalar-atalho.ps1 -SemInicializacao` desfaz). A janela usa um perfil próprio do navegador: os
avisos precisam ser ligados uma vez nela (Corvos → Ligar avisos).

## Estrutura

| Pasta | O que tem |
|---|---|
| `web/` | o app (Next.js 16, TypeScript, Drizzle, Postgres/PGlite) |
| `web/src/estilo/` | design system do Beholder (tokens e componentes) |
| `escriba/` | container do Claude Code com terminal web |
| `infra/` | Docker Compose e variáveis de produção |
| `docs/` | [como colocar no ar](docs/DEPLOY.md) |
| `scripts/` | atalhos do Windows e o gerador de ícones |

Regras para agentes: [AGENTS.md](AGENTS.md).


## Área de trabalho

No computador, a **Área de trabalho** (`/<guilda>/mesa`, link no topo da barra lateral) junta as telas em quadros
que se arrastam, dividem e agrupam em abas, em vários escritórios; a organização fica salva na sua conta.

O console do escriba pode ser recolhido pelo botão **Minimizar (−)**. Para voltar à mesma sessão,
clique em **Escriba** no canto inferior direito. O terminal continua rodando enquanto está minimizado.

## Licença

[MIT](LICENSE).
